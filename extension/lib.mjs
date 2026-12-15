export const fields = { givenName:'First name', familyName:'Last name', name:'Full name', email:'Email', tel:'Phone', city:'City', country:'Country', linkedin:'LinkedIn URL', portfolio:'Portfolio URL', github:'GitHub URL' };

export function applicationUrl(value) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || (local && url.protocol === 'http:')) && !url.username && !url.password) {
      url.hash = '';
      return url.href;
    }
  } catch {}
  return '';
}

export function validateProfile(input) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype) throw new Error('Invalid profile.');
  const result = {};
  for (const field of Object.keys(fields)) {
    if (input[field] === undefined) continue;
    if (typeof input[field] !== 'string' || input[field].length > 240 || /[\u0000-\u001f]/.test(input[field])) throw new Error('Invalid profile field.');
    result[field] = input[field].trim();
    if (result[field] && ['linkedin', 'portfolio', 'github'].includes(field) && !applicationUrl(result[field])?.startsWith('https://')) {
      throw new Error(fields[field] + ' must be an HTTPS URL.');
    }
  }
  return result;
}

// Source listings can be queued for manual review, but never receive autofill.
export function permitsScan(url, origins) {
  if (!url) return false;
  const { hostname, origin } = new URL(url);
  return origins.includes(origin) && !/(?:^|\.)(?:remotive\.com|remoteok\.com|jobicy\.com|weworkremotely\.com|linkedin\.com|glassdoor\.[a-z.]+|indeed\.[a-z.]+)\.?$/i.test(hostname);
}

// Injected into the active tab in Chrome's isolated world. Re-evaluate each
// mapping at fill time. Return no page field values to the extension.
export function fieldPlan(values, expectedUrl) {
  // Both injected entry points are serialized independently by Chrome.
  const blocked = () => window !== window.top || location.href !== expectedUrl || document.designMode === 'on' ||
    !!document.querySelector('input[type=password],input[autocomplete~="one-time-code" i],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile');
  if (blocked()) return { blocked: true, matches: [], manual: [] };
  const labels = {
    givenName: /^(?:first|given) name$/,
    familyName: /^(?:last|family) name$|^surname$/,
    name: /^(?:full|legal) name$/,
    email: /^(?:email|e-mail)(?: address)?$/,
    tel: /^(?:phone|telephone|mobile)(?: number)?$/,
    city: /^(?:current )?city$/,
    country: /^(?:current )?country(?: of residence)?$/,
    linkedin: /^linkedin(?: profile)?(?: url| link)?$/,
    portfolio: /^portfolio(?: website)?(?: url| link)?$/,
    github: /^github(?: profile)?(?: url| link)?$/,
    resume: /^(?:(?:attach|upload) (?:your )?)?(?:résumé|resume|cv|resume\s*\/\s*cv|curriculum vitae)$/,
    letter: /^(?:(?:attach|upload|paste) (?:your )?)?cover letter$/,
  };
  const autocomplete = {
    'given-name':'givenName', 'family-name':'familyName', name:'name', email:'email', tel:'tel', 'address-level2':'city', 'country-name':'country',
  };
  const matches = [], manual = [], filled = [];
  const assigned = new Set();
  const inputs = [...document.querySelectorAll('form input, form textarea, form select')].slice(0, 250);
  const forms = new Set(inputs.map(input => input.form).filter(Boolean));
  const candidates = [...forms].filter(form =>
    /apply|application/i.test([form.id, form.className, form.getAttribute('aria-label')].join(' ')) ||
    form.querySelector('input[type=file]'));
  const target = forms.size === 1 ? forms.values().next().value : candidates.length === 1 ? candidates[0] : null;
  if (!target) return { blocked:false, matches:[], manual:['Choose a page with one identifiable application form'], filled:[] };
  const action = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'action').get;
  const safeForm = owner => {
    try {
      return owner === target && new URL(action.call(owner), location.href).origin === location.origin &&
        ![...document.querySelectorAll('[formaction]')].some(button =>
          button.form === owner && new URL(button.formAction, location.href).origin !== location.origin);
    } catch { return false; }
  };
  for (const [index, input] of inputs.entries()) {
    if (values && blocked()) return { blocked:true, matches:[], manual:[] };
    if (input.form !== target || !input.isConnected || input.matches(':disabled') || input.readOnly || !input.getClientRects().length ||
        input.closest('[inert], [aria-hidden="true"]') || !input.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true })) continue;
    const choice = input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type);
    if (choice ? input.checked : input.value) continue;
    const label = ([...(input.labels ?? [])].map(item => {
      const copy = item.cloneNode(true);
      for (const control of copy.querySelectorAll('input, select, textarea, button')) control.remove();
      return copy.textContent;
    }).join(' ').trim() || input.getAttribute('aria-label') || '').replace(/\s*\*\s*$/, '').trim();
    const risky = /gender|disability|veteran|race|ethnicity|nationality|citizenship|passport|authorization|sponsor|declaration|consent|password|security|birth|signature|religion|marital|work.?permit|lawful|visa|ssn|tax.?id|salary/i;
    const invalid = [label, input.name, input.id, input.getAttribute('aria-label')].some(value => value && risky.test(value));
    const ac = input.getAttribute('autocomplete')?.trim().split(/\s+/).at(-1);
    const key = Object.keys(labels).find(key => labels[key].test(label.toLowerCase()));
    const text = input instanceof HTMLInputElement && (input.type === 'text' || ['email','tel'].includes(key) && input.type === key ||
      input.type === 'url' && ['linkedin','portfolio','github'].includes(key));
    const kind = input instanceof HTMLSelectElement && !input.multiple && key === 'country' ? 'select'
      : input instanceof HTMLInputElement && input.type === 'file' && !input.webkitdirectory && ['resume','letter'].includes(key) ? 'file'
      : input instanceof HTMLTextAreaElement && key === 'letter' ? 'letterText'
      : text && !['resume','letter'].includes(key) ? 'text' : '';
    const slot = kind === 'letterText' ? kind : key;
    if (!kind || !key || invalid || (autocomplete[ac] && autocomplete[ac] !== key) || assigned.has(slot) || !safeForm(input.form)) {
      if (input.required || input.getAttribute('aria-required') === 'true') manual.push((label || 'Unidentified required field').slice(0, 100));
      continue;
    }
    const mapping = { index, key, kind, label:label.slice(0, 100), required:input.required || input.getAttribute('aria-required') === 'true' };
    assigned.add(slot);
    matches.push(mapping);
    if (!values) continue;
    const approved = values.find(value => value.index === index && value.key === key && value.kind === kind && value.label === mapping.label);
    if (!approved) {
      if (input.required || input.getAttribute('aria-required') === 'true') manual.push(mapping.label);
      continue;
    }
    try {
      const value = approved.value;
      if (kind === 'file') {
        const types = { pdf:'application/pdf', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt:'text/plain' };
        const mime = types[value.type];
        if (!Object.hasOwn(types, value.type) || value.bytes.length > 1_333_336) throw new Error();
        const accepts = input.accept.toLowerCase().split(',').map(token => token.trim()).filter(Boolean);
        if (accepts.length && !accepts.some(token => [mime, '.' + value.type, '*/*'].includes(token))) throw new Error();
        const bytes = Uint8Array.from(atob(value.bytes), ch => ch.charCodeAt(0));
        if (!bytes.length || bytes.length > 1_000_000) throw new Error();
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], value.name, { type:mime }));
        input.files = transfer.files;
        if (input.files.length !== 1 || input.files[0].size !== bytes.length) throw new Error();
      } else {
        if (typeof value !== 'string' || !value || value.length > (kind === 'letterText' ? 12_000 : 240) ||
            (input.maxLength >= 0 && value.length > input.maxLength)) throw new Error();
        const normalize = value => value.normalize('NFKC').trim().toLowerCase();
        const choices = kind === 'select' ? [...input.options].filter(option => !option.disabled && option.value && !option.closest('optgroup[disabled]') &&
          [option.value, option.label].some(optionValue => normalize(optionValue) === normalize(value))) : [];
        if (kind === 'select' && choices.length !== 1) throw new Error();
        const prototype = kind === 'select' ? HTMLSelectElement.prototype : kind === 'letterText' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, kind === 'select' ? choices[0].value : value);
      }
      input.style.outline = '2px solid #17774d';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      filled.push(index);
    } catch { manual.push(mapping.label); }
  }
  return { blocked:false, matches, manual, filled };
}

// Isolated, user-initiated selection read. Never collect page text as a fallback.
export function selectedJobText(expectedUrl) {
  if (window !== window.top || location.href !== expectedUrl || document.designMode === 'on' ||
      document.querySelector('input[type=password],input[autocomplete~="one-time-code" i],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile')) {
    return { blocked:true };
  }
  const selection = window.getSelection();
  const excluded = 'input,textarea,select,form,[contenteditable],[role="textbox"],iframe';
  if (!selection || selection.rangeCount !== 1 || selection.isCollapsed || document.activeElement?.closest(excluded)) return {};
  const range = selection.getRangeAt(0);
  if (range.commonAncestorContainer.getRootNode() !== document) return {};
  for (const node of document.querySelectorAll(excluded)) {
    if (range.intersectsNode(node)) return {};
  }
  const description = selection.toString().trim();
  return description && description.length <= 100_000 ? { description } : {};
}

// One-way read from the explicitly paired CareerKit tab. No extension data,
// profile details, commands or callbacks pass into the website.
export function readSharedApplication(expectedUrl, siteOrigin) {
  if (!siteOrigin || window !== window.top || location.origin !== siteOrigin || location.href !== expectedUrl) return null;
  const controls = document.querySelectorAll('#careerkit-approved-application');
  const control = controls[0];
  // Author styles can override the browser's default [hidden] display rule.
  // Only read a control that is both marked hidden and actually out of layout.
  if (controls.length !== 1 || !(control instanceof HTMLTextAreaElement) ||
      control.hidden !== true || control.getClientRects().length || !control.readOnly ||
      !control.value || control.value.length > 700_000) return null;
  const now = Date.now();
  const expires = Number(control.dataset.expires);
  if (!Number.isSafeInteger(expires) || expires <= now || expires > now + 60_000) return null;
  return { json:control.value, expires };
}
