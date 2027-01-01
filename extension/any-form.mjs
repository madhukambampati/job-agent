// "Fill this form" for employer sites without their own adapter. The applicant
// opens the form, presses the button, checks each value and submits the form.
import {decideAnswers} from './form-reader.mjs';
import {manualQuestion} from './validation.mjs';

const sites = /(?:^|\.)(?:workable\.com|bamboohr\.com|smartrecruiters\.com|icims\.com|jobvite\.com|myworkdayjobs\.com|myworkdaysite\.com|oraclecloud\.com|taleo\.net|successfactors\.(?:com|eu)|breezy\.hr|teamtailor\.com|recruitee\.com|applytojob\.com|ultipro\.(?:com|ca)|dayforcehcm\.com|workforcenow\.adp\.com|paylocity\.com|paycomonline\.net|rippling\.com|personio\.(?:com|de)|careers-page\.com|zohorecruit\.(?:com|ca)|njoyn\.com|comeet\.com|fountain\.com|collage\.co|humi\.ca)$/i;
export function formSite(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return '';
  const url = new URL(value);
  return url.protocol === 'https:' && !url.port && !url.username && !url.password && sites.test(url.hostname) ? url.hostname : '';
}

// Runs in each frame of the open page. Remembers the controls in the extension's
// isolated world, so a later fill cannot reach a replaced control.
export function scanAny() {
  const clean = value => (value ?? '').normalize('NFKC').replace(/\s+/g,' ').replace(/[\s*\u2731\u273b:]+$/,'').trim();
  const starred = value => /[*\u2731\u273b]\s*:?\s*$|\(required\)\s*$/i.test((value ?? '').trim());
  // Some sites build fields from web components with an open shadow root.
  const controls = [];
  const walk = (root,depth) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.matches('input,textarea,select')) controls.push(el);
      if (el.shadowRoot && depth < 8) walk(el.shadowRoot,depth + 1);
      if (controls.length > 300) return;
    }
  };
  walk(document,0);
  if (controls.length > 300) return {error:'large'};
  const text = el => {
    if (!el) return '';
    const copy = el.cloneNode(true);
    for (const part of copy.querySelectorAll('input,select,textarea,button,ul,script,style,[role=listbox],[role=alert],svg')) part.remove();
    return copy.textContent;
  };
  const host = el => { const root = el.getRootNode(); return root instanceof ShadowRoot ? root.host : null; };
  const outer = (el,selector) => { for (let node = el; node; node = host(node)) { const found = node.closest(selector); if (found) return found; } return null; };
  const shown = el => {
    // Sites draw their own upload, radio and checkbox controls over native ones.
    const box = ['file','radio','checkbox'].includes(el.type) ? el.labels?.[0] ?? el.parentElement ?? host(el) : el;
    return Boolean(box?.getClientRects().length && box.checkVisibility({checkVisibilityCSS:true}) && !outer(el,'[hidden],[inert]'));
  };
  const byId = (el,ids) => (ids ?? '').split(/\s+/).filter(Boolean).map(id => text(el.getRootNode().getElementById?.(id))).join(' ');
  const hostLabel = el => { for (let node = host(el), i = 0; node && i < 4; node = host(node), i++) {
    const label = node.getAttribute('label') || node.getAttribute('aria-label') || text(node.querySelector(':scope > [slot=label]'));
    if (label) return label;
  } return ''; };
  const own = el => text(el.labels?.[0]) || byId(el,el.getAttribute('aria-labelledby')) || el.getAttribute('aria-label') || hostLabel(el);
  const group = el => outer(el,'fieldset,[role=radiogroup],[role=group]');
  const heading = el => { const box = group(el); return box ? text(box.querySelector(':scope > legend')) || byId(box,box.getAttribute('aria-labelledby')) || box.getAttribute('aria-label') || '' : ''; };
  const fields = [], kept = [], groups = new Map();
  for (const el of controls) {
    if (['hidden','submit','button','reset','image','search','password'].includes(el.type) || el.disabled || el.readOnly || !shown(el)) continue;
    if (el.tabIndex < 0 && el.getAttribute('aria-hidden') === 'true') continue;
    if (outer(el,'[role=search],header,nav,footer')) continue;
    const box = ['radio','checkbox'].includes(el.type);
    // A file button often says only "Browse", with the real name on its group.
    const label = own(el), raw = box ? heading(el) || (el.type === 'checkbox' ? label : '') : el.type === 'file' ? heading(el) || label : label || el.placeholder;
    const required = el.required || el.getAttribute('aria-required') === 'true' || starred(raw) || starred(label) || (box && group(el)?.getAttribute('aria-required') === 'true');
    if (box) {
      const key = group(el) ?? (el.type === 'radio' && el.name ? el.name : el);
      let item = groups.get(key);
      if (!item) {
        item = {label:clean(raw).slice(0,1000),name:'',required,n:kept.length,kind:el.type,options:[],checked:false};
        groups.set(key,item); fields.push(item); kept.push([]);
      }
      item.required ||= required; item.checked ||= el.checked;
      item.options.push(clean(label || el.value).slice(0,500));
      kept[item.n].push(el);
      continue;
    }
    const list = el.getAttribute('role') === 'combobox' || ['list','both'].includes(el.getAttribute('aria-autocomplete')) || el.getAttribute('aria-haspopup') === 'listbox';
    const kind = el.type === 'file' ? 'file' : el instanceof HTMLSelectElement ? 'select' : list ? 'combo'
      : el instanceof HTMLTextAreaElement ? 'textarea' : ['number','date'].includes(el.type) ? el.type : 'text';
    fields.push({label:clean(raw).slice(0,1000),name:'',required,n:kept.length,kind,
      has:Boolean(el.type === 'file' ? el.files.length : el instanceof HTMLSelectElement ? el.value && el.selectedIndex > 0 : el.value),
      ...(kind === 'select' && {options:[...el.options].filter(o => o.value && !o.disabled).map(o => clean(o.label))}),
      ...(kind === 'number' && {minimum:el.min,maximum:el.max}),
      ...(kind === 'file' && {accept:el.accept.slice(0,300)}),...(el.maxLength > 0 && {max:el.maxLength})});
    kept.push([el]);
  }
  globalThis[Symbol.for('afy.any')] = {url:location.href,kept,until:Date.now() + 10 * 60_000};
  return fields.length ? {fields} : {error:'form'};
}

// Fills only the values the applicant left selected. It never presses a button.
export function fillAny(actions, file) {
  const plain = value => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
  const plan = globalThis[Symbol.for('afy.any')];
  if (!plan || plan.url !== location.href || plan.until < Date.now()) return {changed:true,filled:[]};
  const filled = [];
  const tell = (el,...names) => { for (const name of names) el.dispatchEvent(new Event(name,{bubbles:true,composed:true})); };
  for (const action of actions) {
    try {
      const els = plan.kept[action.n] ?? [], el = els[0];
      if (!el?.isConnected || el.disabled) continue;
      if (action.kind === 'file') {
        if (!file || el.files.length) continue;
        const bytes = Uint8Array.from(atob(file.bytes),letter => letter.charCodeAt(0)), transfer = new DataTransfer();
        transfer.items.add(new File([bytes],file.name,{type:file.type}));
        el.files = transfer.files;
        if (el.files[0]?.size !== bytes.length) continue;
        tell(el,'input','change');
      } else if (action.kind === 'choice') {
        if (els.some(box => box.checked)) continue;
        for (const pick of action.picks) if (els[pick]?.isConnected && !els[pick].checked) els[pick].click();
        if (!action.picks.every(pick => els[pick]?.checked)) continue;
      } else {
        const select = el instanceof HTMLSelectElement, type = select ? HTMLSelectElement : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        if (select ? el.value && el.selectedIndex > 0 : el.value) continue;
        const option = select && [...el.options].find(item => !item.disabled && plain(item.label) === plain(action.value));
        if (select && !option) continue;
        const value = select ? option.value : action.value, set = Object.getOwnPropertyDescriptor(type.prototype,'value').set;
        el.focus({preventScroll:true}); set.call(el,value); tell(el,'input','change','blur');
        if (select || !plain(action.value) ? el.value !== value : !plain(el.value)) continue;
      }
      filled.push(action.n);
    } catch { /* This field stays for the applicant. */ }
  }
  return {filled};
}

const mimes = {pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'};
export const fileType = type => mimes[type] ?? '';
const accepts = (accept,type) => { const list = (accept ?? '').toLowerCase().split(',').map(item => item.trim()).filter(Boolean);
  return !list.length || list.some(item => [mimes[type],'.' + type,'*/*'].includes(item)); };
// Pay and notice come from the profile. Everything else that reads like a legal,
// identity or consent question stays with the applicant, even with a saved answer.
const personal = /\b(?:citizenship|work (?:status|eligibility)|gender|pronouns?|disab\w*|veteran|ethnic\w*|race|racial|religio\w*|sexual|birth|signature|sign here|background check|criminal|accommodation|health|indigenous|minority)\b/i;
export const ownAnswer = own;
function own(label) { return manualQuestion.test(label) || personal.test(label); }

const provinces = {AB:'Alberta',BC:'British Columbia',MB:'Manitoba',NB:'New Brunswick',NL:'Newfoundland and Labrador',NS:'Nova Scotia',NT:'Northwest Territories',
  NU:'Nunavut',ON:'Ontario',PE:'Prince Edward Island',QC:'Quebec',SK:'Saskatchewan',YT:'Yukon'};
const simple = value => String(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]+/g,' ').trim();
// The same province as the form writes it: a name, a code or one of its options.
function provinceFor(field, saved) {
  const code = Object.keys(provinces).find(key => [key,provinces[key]].some(name => simple(name) === simple(saved)));
  if (!code) return saved;
  if (field.options) return field.options.find(option => [code,provinces[code]].some(name => simple(name) === simple(option))) ?? saved;
  return /\babbrev|\bcode\b|2.letter|two.letter/i.test(field.label) || field.max < 4 ? code : provinces[code];
}
const isProvince = label => /^(?:(?:home |current )?(?:province|state)(?: (?:or |and )?(?:territory|state|province|region))*)(?: (?:abbreviat\w*|code|2 letter|two letter))*$/.test(simple(label));

export function planAny(fields, {profile = {}, extras = {}, answers = [], resume = null}) {
  const person = {...profile,...extras,name:profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' '),
    location:[profile.city,profile.country].filter(Boolean).join(', ')};
  const facts = {...(profile.salary && {salary:profile.salary}),...(profile.notice && {start:profile.notice})};
  // Some portals put the button's words in the name: "Resume Choose file".
  const named = field => ({...field,label:field.kind === 'file' ? field.label.replace(/^\*\s*/,'').replace(/(\S)\s+(?:choose|select|upload|browse|attach|drag|drop)\b.*$/i,'$1') : field.label.replace(/^\*\s*/,'')});
  const open = fields.filter(field => !field.has && !(field.checked && field.kind !== 'checkbox')).map(named);
  // Province lists differ, so each field gets the saved province in its own wording.
  const local = open.filter(field => extras.province && isProvince(field.label) && ['text','select'].includes(field.kind) &&
    (!field.options || field.options.includes(provinceFor(field,extras.province))));
  const {actions,missing} = decideAnswers(open.filter(field => !local.includes(field)),{person,facts,hasResume:Boolean(resume),
    answers:answers.filter(item => !own(item.question)).map(item => ({question:item.question,answer:item.value}))});
  const of = n => open.find(field => field.n === n), choices = [], left = new Set(missing.map(item => item.question));
  actions.push(...local.map(field => ({n:field.n,kind:field.kind,value:provinceFor(field,extras.province)})));
  for (const action of actions.sort((a,b) => a.n - b.n)) {
    const field = of(action.n), label = field.label || (action.kind === 'file' ? 'Resume' : '');
    if (!['text','select','choice','file'].includes(action.kind) || !label || own(label) || (action.kind === 'file' && !accepts(field.accept,resume.type))) {
      if (field.required || action.kind === 'file') left.add(label || 'Unlabelled question');
      continue;
    }
    choices.push({n:action.n,kind:action.kind,label,...(action.picks && {picks:action.picks}),...(action.value && {value:action.value}),
      text:action.kind === 'file' ? resume.name : action.picks ? action.picks.map(pick => field.options[pick]).join(', ') : action.value});
  }
  // A required box without a usable name still has to be checked by the applicant.
  for (const field of open) if (field.required && !field.label && !choices.some(item => item.n === field.n)) left.add('Unlabelled question');
  return {choices,left:[...left]};
}
