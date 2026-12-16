// Employer-hosted only. Install on an approved, active, dedicated HTML form
// with no autosave, analytics or automatic submission. Serve a strict CSP
// including frame-ancestors for the exact site and form-action 'self'.
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const exact = (value, keys) => value && Object.getPrototypeOf(value) === Object.prototype &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 240 &&
  value.trim() === value && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value);
const fields = {name:'text',email:'email',tel:'tel',resume:'file',letter:'file'};
const installed = new WeakSet();

async function attachment(file, name) {
  if (!(file instanceof File) || file.name !== name || file.type !== mime ||
      file.size < 4 || file.size > 1_000_000) return false;
  // A ZIP signature check only. The employer must validate uploads at intake.
  return new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0) === 0x504b0304;
}

async function validPacket(data) {
  if (!exact(data,['kind','attempt','profile','resume','letter']) || data.kind !== 'careerkit:fill-v1' ||
      typeof data.attempt !== 'string' ||
      !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(data.attempt)) return false;
  const p = data.profile;
  return (exact(p,['name','email']) || (exact(p,['name','email','tel']) && label(p.tel) &&
    /^[+0-9(). -]{5,40}$/.test(p.tel) && p.tel.replace(/\D/g,'').length >= 5)) &&
    label(p.name) && label(p.email) && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(p.email) &&
    await attachment(data.resume,'Resume.docx') && await attachment(data.letter,'Cover-Letter.docx');
}

function emptyInputs(view, form) {
  const doc = view.document;
  const action = new URL(form.action);
  if (doc.forms.length !== 1 || doc.forms[0] !== form || form.method !== 'post' ||
      form.enctype !== 'multipart/form-data' || action.origin !== view.origin ||
      action.href !== view.origin+action.pathname ||
      doc.querySelector('iframe,object,embed,dialog[open],input[type=password],[autocomplete=one-time-code],[data-sitekey],[id*="captcha" i],[class*="captcha" i],[class*="turnstile" i],[formaction],[formmethod],[formenctype]') ||
      /\b(?:captcha|sign[ -]?in|log[ -]?in|otp|mfa|one.time (?:password|code)|verify (?:your|you)|verification code|human verification)\b/i.test(doc.body.innerText)) return;
  const inputs = new Map();
  for (const el of form.elements) {
    if (!el.name && (el.tagName === 'BUTTON' || el.type === 'submit')) continue;
    if (!(el instanceof view.HTMLInputElement) || !Object.hasOwn(fields,el.name) ||
        inputs.has(el.name) || el.type !== fields[el.name] || el.value || el.readOnly || el.multiple ||
        el.matches(':disabled') || el.closest('[hidden],[inert],[aria-hidden=true]') ||
        !el.getClientRects().length || !el.checkVisibility({opacityProperty:true, visibilityProperty:true})) return;
    if (el.type === 'file' && (el.files.length || (el.accept &&
        !el.accept.split(',').some(s => ['.docx',mime].includes(s.trim().toLowerCase()))))) return;
    inputs.set(el.name,el);
  }
  if (inputs.size === Object.keys(fields).length && !inputs.get('tel').required) return inputs;
}

function fill(view, inputs, data) {
  // Only plain native controls. Never trigger a change event or submit.
  try {
    for (const [key,el] of inputs) {
      if (el.type === 'file') {
        const transfer = new view.DataTransfer();
        transfer.items.add(data[key]);
        el.files = transfer.files;
      } else el.value = data.profile[key] ?? '';
    }
    if ([...inputs].every(([key,el]) => el.validity.valid && (el.type === 'file'
      ? el.files.length === 1 && el.files[0] === data[key]
      : el.value === (data.profile[key] ?? '')))) return true;
  } catch { /* Unsupported file assignment. Undo this synchronous fill. */ }
  for (const el of inputs.values()) el.value = '';
  return false;
}

// All arguments come from employer configuration, never the embedding page.
export function installEmployerPrefill({site,company,title,job,approval,form}) {
  const view = form.ownerDocument.defaultView;
  const loc = view.location;
  const permitted = () => view.parent !== view && view.parent === view.top &&
    view.origin === loc.origin && loc.protocol === 'https:' &&
    loc.href === loc.origin+'/jobs/'+job+'/careerkit/review';
  if (installed.has(form) || !(form instanceof view.HTMLFormElement) || !permitted() ||
      typeof site !== 'string' || !URL.canParse(site) || new URL(site).origin !== site || site === loc.origin ||
      !(site.startsWith('https://') || (site === 'http://127.0.0.1:4173' && loc.hostname.endsWith('.test'))) ||
      !label(company) || !label(title) || !label(job) || !/^[a-z\d][a-z\d_-]{0,99}$/i.test(job) ||
      !label(approval) || !/^[a-z\d][a-z\d._:-]{0,95}$/i.test(approval)) throw new Error('Invalid employer form configuration.');
  installed.add(form);
  let port, timer, closed = false;
  function finish(reply = {kind:'careerkit:blocked-v1'}) {
    if (closed) return;
    closed = true;
    view.clearTimeout(timer);
    view.removeEventListener('message',connect);
    view.removeEventListener('pagehide',stop);
    port?.postMessage(reply);
    port?.close();
  }
  function stop() { finish(); }
  function connect(event) {
    const {data,ports} = event;
    if (!event.isTrusted || event.origin !== site || event.source !== view.parent ||
        ports.length !== 1 || !exact(data,['kind','company','title','job','approval']) ||
        data.kind !== 'careerkit:connect-v1' || data.company !== company || data.title !== title ||
        data.job !== job || data.approval !== approval) return;
    view.removeEventListener('message',connect);
    port = ports[0];
    try {
      const initial = permitted() && emptyInputs(view,form);
      if (!initial) return stop();
      const expires = Date.now()+60_000;
      timer = view.setTimeout(stop,60_000);
      port.onmessageerror = stop;
      port.onmessage = async message => {
        port.onmessage = null;
        try {
          if (!message.isTrusted || message.ports.length || !await validPacket(message.data) ||
              closed || Date.now() >= expires || !permitted()) return stop();
          const inputs = emptyInputs(view,form);
          if (!inputs || [...initial].some(([key,input]) => inputs.get(key) !== input) ||
              !fill(view,inputs,message.data)) return stop();
          finish({kind:'careerkit:filled-v1',attempt:message.data.attempt});
        } catch { stop(); }
      };
      port.postMessage({kind:'careerkit:ready-v1',company,title,job,approval});
    } catch { stop(); }
  }
  view.addEventListener('message',connect);
  view.addEventListener('pagehide',stop);
  return stop;
}
