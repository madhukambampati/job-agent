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
      // A list drawn by the site: a button or box that opens its own options.
      if (el.matches('input,textarea,select,button[aria-haspopup=listbox]') || (el.matches('[role=combobox]') && !el.querySelector('input'))) controls.push(el);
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
  const byId = (el,ids) => (ids ?? '').split(/\s+/).filter(name => name && name !== el.id).map(id => text(el.getRootNode().getElementById?.(id))).join(' ');
  const hostLabel = el => { for (let node = host(el), i = 0; node && i < 4; node = host(node), i++) {
    const label = node.getAttribute('label') || node.getAttribute('aria-label') || text(node.querySelector(':scope > [slot=label]'));
    if (label) return label;
  } return ''; };
  const own = el => text(el.labels?.[0]) || byId(el,el.getAttribute('aria-labelledby')) || el.getAttribute('aria-label') || hostLabel(el);
  const group = el => outer(el,'fieldset,[role=radiogroup],[role=group]');
  const heading = el => { const box = group(el); return box ? text(box.querySelector(':scope > legend')) || byId(box,box.getAttribute('aria-labelledby')) || box.getAttribute('aria-label') || '' : ''; };
  const native = el => el.matches('input,textarea,select');
  const listed = el => !native(el) || (el instanceof HTMLInputElement && (el.getAttribute('role') === 'combobox' || ['list','both'].includes(el.getAttribute('aria-autocomplete')) || el.getAttribute('aria-haspopup') === 'listbox'));
  // What a drawn list shows now. "Select one" and similar words mean it is empty.
  const picked = el => {
    if (native(el) && el.value) return true;
    let box = el;
    for (let i = 0; native(el) && box && i < 4; i++) { box = box.parentElement; if (box?.querySelector('[class*=singleValue],[class*=single-value],[class*=multiValue],[class*=multi-value]')) return true; }
    const now = native(el) ? '' : clean(el.textContent);
    return /[\p{L}\p{N}]/u.test(now) && !/^(?:[-\s]*)(?:please )?(?:select|choose|pick|search|none selected|sélectionne|choisi)/iu.test(now);
  };
  // A framework can reuse an input for a different question without
  // replacing the node. Recheck the question, group and input kind at fill.
  const signatures=new WeakMap();
  const signature=el=>JSON.stringify([el.name,el.type,el.accept,el.placeholder,own(el),heading(el),el.getAttribute('role'),el.form?.action]);
  const unchanged=el=>el.isConnected && !el.disabled && el.getAttribute('aria-disabled')!=='true' &&
    (!el.readOnly || listed(el)) && shown(el) && signatures.get(el)===signature(el);
  const fields = [], kept = [], groups = new Map();
  for (const el of controls) {
    if ((native(el) && ['hidden','submit','button','reset','image','search','password'].includes(el.type)) || el.disabled || el.getAttribute('aria-disabled') === 'true' || (el.readOnly && !listed(el)) || !shown(el)) continue;
    if (el.tabIndex < 0 && el.getAttribute('aria-hidden') === 'true') continue;
    if (outer(el,'[role=search],header,nav,footer')) continue;
    if (/\b(?:legal name|declaration|demographic|self.identification|work authorization|consent)\b/i.test(heading(el))) continue;
    signatures.set(el,signature(el));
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
    const list = listed(el), kind = el.type === 'file' ? 'file' : el instanceof HTMLSelectElement ? 'select' : list ? 'combo'
      : el instanceof HTMLTextAreaElement ? 'textarea' : ['number','date'].includes(el.type) ? el.type : 'text';
    fields.push({label:clean(raw).slice(0,1000),name:'',required,n:kept.length,kind,
      has:Boolean(list ? picked(el) : el.type === 'file' ? el.files.length : el.value),
      ...(kind === 'select' && {options:[...el.options].filter(o => o.value && !o.disabled).map(o => clean(o.label))}),
      ...(kind === 'number' && {minimum:el.min,maximum:el.max}),
      ...(kind === 'file' && {accept:el.accept.slice(0,300)}),...(el.maxLength > 0 && {max:el.maxLength})});
    kept.push([el]);
  }
  globalThis[Symbol.for('afy.any')] = {url:location.href,kept,unchanged,until:Date.now() + 10 * 60_000};
  return fields.length ? {fields} : {error:'form'};
}

// Fills only the values the applicant left selected. It opens a list only to
// choose one of them, and never presses Next, Continue or Submit.
export async function fillAny(actions, file) {
  const plain = value => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
  const plan = globalThis[Symbol.for('afy.any')];
  if (!plan || plan.url !== location.href || plan.until < Date.now()) return {changed:true,filled:[]};
  const filled = [];
  const tell = (el,...names) => { for (const name of names) el.dispatchEvent(new Event(name,{bubbles:true,composed:true})); };
  const pause = ms => new Promise(done => setTimeout(done,ms));
  const visible = el => Boolean(el.getClientRects().length && el.checkVisibility({checkVisibilityCSS:true}));
  const safeTarget = el => {
    for(let node=el;node;node=node.getRootNode().host) {
      if(node.closest('a[href],input[type=submit],input[type=image],input[type=reset],[formaction],[role=link]')) return false;
      const button=node.closest('button');
      if(button && button.type!=='button') return false;
    }
    return el.isConnected;
  };
  const press = el => {
    if (!safeTarget(el)) return;
    for (const [Kind,name] of [[PointerEvent,'pointerdown'],[MouseEvent,'mousedown'],[PointerEvent,'pointerup'],[MouseEvent,'mouseup']])
      el.dispatchEvent(new Kind(name,{bubbles:true,cancelable:true,composed:true,button:0,view:window}));
    if (safeTarget(el)) el.click();
  };
  const choose = async (el,action) => {
    // A button without type="button" could send its form.
    if (el instanceof HTMLButtonElement && el.type !== 'button' && el.form) return false;
    const typed = el instanceof HTMLInputElement && !el.readOnly && el.getAttribute('aria-readonly') !== 'true' && el.inputMode !== 'none', root = el.getRootNode();
    const type = value => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value); el.dispatchEvent(new InputEvent('input',{bubbles:true,composed:true,data:value,inputType:'insertText'})); };
    const all = () => [...new Set([...document.querySelectorAll('[role=option]'),...root.querySelectorAll('[role=option]')])].filter(visible);
    const before = new Set(all());
    const options = () => {
      const ids = ((el.getAttribute('aria-controls') ?? '') + ' ' + (el.getAttribute('aria-owns') ?? '')).split(/\s+/).filter(Boolean);
      const lists = ids.map(id => root.getElementById?.(id) ?? document.getElementById(id)).filter(Boolean), list = all();
      const own = list.filter(item => lists.some(box => box.contains(item)));
      return (own.length ? own : list.filter(item => !before.has(item))).filter(item => item.getAttribute('aria-disabled') !== 'true');
    };
    const wanted = [action.value,...action.also ?? []].map(plain);
    const match = () => {
      const found = options(), exact = wanted.map(value => found.filter(item => plain(item.textContent) === value)).find(items => items.length);
      if (exact) return exact.length === 1 ? exact[0] : null;
      if (!action.place) return null;
      // "Toronto, Ontario, Canada": the saved city first, then a saved region.
      const near = found.filter(item => { const text = plain(item.textContent); return text.startsWith(wanted[0] + ' ') && action.place.some(part => (' ' + text + ' ').includes(' ' + plain(part) + ' ')); });
      return near.length === 1 ? near[0] : null;
    };
    // A list that has settled without the saved value is not waited for.
    const wait = async ms => {
      for (let end = Date.now() + ms, last = '', since = 0; Date.now() < end;) {
        await pause(100);
        if (match()) { await pause(150); return match(); }
        const now = options().map(item => item.textContent).join('\n');
        if (now !== last) { last = now; since = Date.now(); }
        else if (now && Date.now() - since > 800) return null;
      }
      return null;
    };
    const open = () => el.getAttribute('aria-expanded') === 'true' || options().length > 0;
    el.focus({preventScroll:true}); press(el);
    await pause(200);
    if (!open() && !typed) press(el);
    let option = await wait(typed ? 600 : 2000);
    if (!option && typed) { type(action.value.slice(0,60)); option = await wait(2500); }
    const close = async () => {
      if (typed && el.value) type('');
      if (el.getAttribute('aria-expanded') === 'true') press(el);
      el.blur(); await pause(50);
      // Some menus close only on Escape. A form inside a dialog could close with it.
      const rest = options()[0];
      if (rest && !el.closest('[role=dialog],dialog')) (rest.closest('[role=listbox]') ?? rest).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true,cancelable:true}));
    };
    if (!option || !safeTarget(option) || !plan.unchanged(el)) { await close(); return false; }
    const label = plain(option.textContent);
    press(option);
    for (const end = Date.now() + 1000; Date.now() < end;) {
      await pause(100);
      if (!el.isConnected) return false;
      const shown = el instanceof HTMLInputElement ? [el.value,el.parentElement?.textContent,el.parentElement?.parentElement?.textContent] : [el.textContent];
      if (!options().length && shown.some(text => (' ' + plain(text) + ' ').includes(' ' + label + ' '))) { el.blur(); return true; }
    }
    await close(); return false;
  };
  for (const action of actions) {
    try {
      const els = plan.kept[action.n] ?? [], el = els[0];
      if (!el || location.href!==plan.url || !els.every(plan.unchanged)) continue;
      if (action.kind === 'file') {
        if (!file || el.files.length) continue;
        const bytes = Uint8Array.from(atob(file.bytes),letter => letter.charCodeAt(0)), transfer = new DataTransfer();
        transfer.items.add(new File([bytes],file.name,{type:file.type}));
        el.files = transfer.files;
        if (el.files[0]?.size !== bytes.length) continue;
        tell(el,'input','change');
      } else if (action.kind === 'combo') {
        if (el.value && el instanceof HTMLInputElement) continue;
        if (!await choose(el,action)) continue;
      } else if (action.kind === 'choice') {
        if (els.some(box => box.checked)) continue;
        for (const pick of action.picks) if (els[pick] && plan.unchanged(els[pick]) && !els[pick].checked) els[pick].click();
        if (!action.picks.every(pick => els[pick]?.checked)) continue;
      } else {
        const select = el instanceof HTMLSelectElement, type = select ? HTMLSelectElement : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        if (el.value) continue;
        const option = select && [...el.options].find(item => !item.disabled && plain(item.label) === plain(action.value));
        if (select && !option) continue;
        const value = select ? option.value : action.value, set = Object.getOwnPropertyDescriptor(type.prototype,'value').set;
        el.focus({preventScroll:true}); if (!plan.unchanged(el) || el.value) continue; set.call(el,value); tell(el,'input','change','blur');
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
const provinceNames = saved => Object.entries(provinces).find(pair => pair.some(name => simple(name) === simple(saved))) ?? [];
const isProvince = label => /^(?:(?:home |current )?(?:province|state)(?: (?:or |and )?(?:territory|state|province|region))*)(?: (?:abbreviat\w*|code|2 letter|two letter))*$/.test(simple(label));

export function planAny(fields, {profile = {}, extras = {}, answers = [], resume = null}) {
  const person = {...profile,...extras,name:profile.name || [profile.givenName,profile.familyName].filter(Boolean).join(' '),
    location:[profile.city,profile.country].filter(Boolean).join(', ')};
  const facts = {...(profile.salary && {salary:profile.salary}),...(profile.notice && {start:profile.notice})};
  // Some portals put the button's words in the name: "Resume Choose file".
  const named = field => {
    let label=field.label.replace(/^\*\s*/,'');
    const original=label;
    if (field.kind==='file') label=label.replace(/(\S)\s+(?:choose|select|upload|browse|attach|drag|drop)\b.*$/i,'$1');
    else if (['text','combo','select'].includes(field.kind)) {
      label=label.replace(/^((?:(?:first|last|full) name|(?:confirm |re-enter )?e-?mail(?: address)?|phone|(?:mobile|cell) phone(?: number)?|country\s*\/\s*region|city\s*\/\s*town))\s*\((?:required|optional)\)$/i,'$1')
        .replace(/^(?:confirm|re-enter) e-?mail(?: address)?$/i,'Email')
        .replace(/^country\s*\/\s*region$/i,'Country').replace(/^city\s*\/\s*town$/i,'City');
    }
    return {...field,label,reviewLabel:field.kind==='file'?label:original};
  };
  const open = fields.filter(field => !field.has && !(field.checked && field.kind !== 'checkbox')).map(named);
  // Province lists differ, so each field gets the saved province in its own wording.
  const local = open.filter(field => extras.province && isProvince(field.label) && ['text','select','combo'].includes(field.kind) &&
    (!field.options || field.options.includes(provinceFor(field,extras.province))));
  const {actions,missing} = decideAnswers(open.filter(field => !local.includes(field)),{person,facts,hasResume:Boolean(resume),
    answers:answers.filter(item => !own(item.question)).map(item => ({question:item.question,answer:item.value}))});
  const of = n => open.find(field => field.n === n), choices = [], left = new Set(missing.map(item => item.question));
  actions.push(...local.map(field => ({n:field.n,kind:field.kind,value:provinceFor(field,extras.province),...(field.kind === 'combo' && {also:provinceNames(extras.province)})})));
  for (const action of actions.sort((a,b) => a.n - b.n)) {
    // A place list shows more than the city, so the region has to match too.
    if (action.kind === 'place') Object.assign(action,{kind:'combo',value:profile.city ?? '',place:[profile.country,...provinceNames(extras.province)].filter(name => name?.length > 2)});
    const field = of(action.n), label = field.reviewLabel || field.label || (action.kind === 'file' ? 'Resume' : '');
    if (!['text','select','choice','file','combo'].includes(action.kind) || (action.kind === 'combo' && !action.value) || !label || own(label) || (action.kind === 'file' && !accepts(field.accept,resume.type))) {
      if (field.required || action.kind === 'file') left.add(label || 'Unlabelled question');
      continue;
    }
    choices.push({n:action.n,kind:action.kind,label,...(action.picks && {picks:action.picks}),...(action.value && {value:action.value}),...(action.also && {also:action.also}),...(action.place && {place:action.place}),
      text:action.kind === 'file' ? resume.name : action.picks ? action.picks.map(pick => field.options[pick]).join(', ') : action.value});
  }
  // A required box without a usable name still has to be checked by the applicant.
  for (const field of open) if (field.required && !field.label && !choices.some(item => item.n === field.n)) left.add('Unlabelled question');
  return {choices,left:[...left]};
}
