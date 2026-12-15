import { portalFor } from './portals.mjs';

export const fields = { givenName:'First name', familyName:'Last name', name:'Full name', email:'Email', tel:'Phone', city:'City', country:'Country', linkedin:'LinkedIn URL', portfolio:'Portfolio URL', github:'GitHub URL', notice:'Notice period', salary:'Expected salary' };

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
  return origins.includes(origin) && !portalFor(url)?.unsupported && !/(?:^|\.)(?:himalayas\.app|remotefirstjobs\.com|remotive\.com|remoteok\.com|jobicy\.com|weworkremotely\.com|linkedin\.com|glassdoor\.[a-z.]+|indeed\.[a-z.]+)\.?$/i.test(hostname);
}

// Injected into the active tab in Chrome's isolated world. Re-evaluate each
// mapping at fill time. Return no page field values to the extension.
export function fieldPlan(values, expectedUrl, portal = null, checkOnly = false) {
  // This function is serialized independently into the isolated world. Only
  // report the kind of interruption. Never inspect a code or credential.
  function blocked() {
    if (window !== window.top || location.href !== expectedUrl || document.designMode === 'on') return 'changed';
    if (document.querySelector('input[name*="captcha" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile')) return 'captcha';
    if (document.querySelector('input[autocomplete~="one-time-code" i],input[name="otp" i],input[name="totp" i],input[name="mfa_code" i],input[name="2fa_code" i],input[name="verification_code" i],input[aria-label*="verification code" i],form[action*="/mfa" i],form[action*="/two-factor" i]')) return 'mfa';
    if (document.querySelector('input[type=password],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i]')) return 'login';
    return '';
  }
  // Some portals label a plain text input without an autocomplete hint.
  // Inspect only the label's direct text nodes, never a field's value.
  let reason = blocked();
  const codeLabel = /\b(?:otp|totp|(?:verification|authentication|security|login|one[ -]time|mfa|2fa) (?:code|passcode|token))\b/i;
  if (!reason) {
    const labels = document.querySelectorAll('form label');
    if (labels.length <= 250 && [...labels].some(label => [...label.childNodes].some(node =>
      node.nodeType === Node.TEXT_NODE && codeLabel.test(node.data.slice(0,240))))) reason = 'mfa';
  }
  if (reason || checkOnly) return { blocked:Boolean(reason), reason, matches:[], manual:[] };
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
  // Providers use different accessible labels and field names. A conflicting
  // label is never overridden by a name, ID or input autocomplete hint.
  const aliases = portal?.aliases;
  if (aliases) {
    labels.name = /^(?:full name|name|first and last name|your full name)$/;
    labels.city = /^(?:(?:current )?city|(?:current )?location(?: \(city\))?)$/;
    labels.tel = /^(?:phone|telephone|mobile|cell)(?: number)?(?: \(optional\))?$/;
    labels.notice = /^(?:notice period|what is your notice period\?)$/;
    labels.salary = /^(?:salary expectations?|expected salary|desired salary|what are your salary expectations\?)$/;
    labels.letter = /^(?:(?:attach|upload|paste) (?:your )?)?cover letter(?: \(optional\))?$/;
    labels.resume = /^(?:(?:attach|upload) (?:your )?)?(?:résumé|resume|cv|resume\s*\/\s*cv|curriculum vitae)(?: file)?$/;
  }
  const matches = [], manual = [], filled = [], written = [];
  const normalize = value => value.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
  const clean = value => value.replace(/\s*\*\s*$/, '').trim();
  const uncertain = (input, label) => {
    manual.push((label || 'Unidentified field').slice(0,240));
    if (values) input.style.outline = '2px dashed #a36000';
  };
  const labelFor = input => clean([...(input.labels ?? [])].map(item => {
    const copy = item.cloneNode(true);
    for (const control of copy.querySelectorAll('input, select, textarea, button')) control.remove();
    return copy.textContent;
  }).join(' ').trim() || input.getAttribute('aria-label') || (input.getAttribute('aria-labelledby') || '')
    .split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' '));
  const formLabels = input => {
    const direct = labelFor(input);
    const legend = input.closest('fieldset')?.querySelector(':scope > legend')?.textContent;
    return input.type === 'radio' ? {label:clean(legend || ''), option:direct} : {label:direct};
  };
  const assigned = new Set();
  const controls = document.querySelectorAll('form input, form textarea, form select');
  if (controls.length > 250) return { blocked:false, matches:[], manual:['Large form. Fill it manually.'], filled:[] };
  const inputs = [...controls];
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
  const sensitive = [
    codeLabel, /captcha|two[ -]factor|multi[ -]factor|\bmfa\b|\b2fa\b/i,
    /gender|disab|veteran|\brace\b|racial|ethnic|nationality|religio|marital|demograph|sexual|\bsex\b|politic|protected|military|indigenous|pronoun|identity|\bage\b|birth|\bdei\b|\beeo\b|affirmative action/i,
    /citizen|passport|authori[sz]|sponsor|work.?permit|lawful|visa|eligible|eligibility|right to work|immigration|residency|lmia|permitted to work|allowed to work/i,
    /declar|consent|password|securit|signature|ssn|tax.?id|legal|certify|agree|terms|privacy|criminal|clearance|background check|\bsin\b|attest|convict|passcode|driv(?:ing|er).?licen|social insurance|data protection/i,
    /bank|credit card|insurance number|current salary|salary history|previous salary|pay history|compensation history|vaccine|health|medical|accommodation/i,
  ];
  const risky = value => sensitive.some(pattern => pattern.test(value.replace(/[_-]+/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2')));
  // Keep DOM identity inside this document's isolated world. A different
  // control with a copied label must not receive an approved value.
  const keyForPlan = Symbol.for('careerkit.fieldPlan');
  const identity = control => JSON.stringify([control.name,control.id,control.type,control.getAttribute('autocomplete')]);
  if (!values) {
    globalThis[keyForPlan] = {
      form:target,action:action.call(target),expires:Date.now()+10*60_000,
      controls:new WeakMap(inputs.map(input => [input,identity(input)])),
    };
  }
  const plan = globalThis[keyForPlan];
  if (values && (!plan || plan.form !== target || plan.expires <= Date.now() || plan.action !== action.call(target))) {
    return { blocked:false, matches:[], manual:['Form changed. Scan again.'], filled:[] };
  }
  for (const [index, input] of inputs.entries()) {
    const interruption = values && blocked();
    if (interruption) return { blocked:true, reason:interruption, matches:[], manual:[] };
    if (input.form !== target || !input.isConnected || input.matches(':disabled') || input.readOnly || !input.getClientRects().length ||
        input.closest('[inert], [aria-hidden="true"]') || !input.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true })) continue;
    const choice = input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type);
    if (choice ? input.checked : input.value) continue;
    const { label:original, option } = formLabels(input);
    const hints = [input.name,input.id,input.dataset.automationId || ''].map(value => value.toLowerCase());
    const aliasKeys = hints.filter(hint => aliases && Object.hasOwn(aliases,hint)).map(hint => aliases[hint]);
    const alias = aliasKeys[0];
    const label = original || (alias && {givenName:'First name',familyName:'Last name',name:'Full name',tel:'Phone',
      email:'Email',city:'City',linkedin:'LinkedIn URL',github:'GitHub URL',portfolio:'Portfolio URL',resume:'Resume',letter:'Cover letter'}[alias]) || '';
    const required = input.required || input.getAttribute('aria-required') === 'true';
    const ac = input.getAttribute('autocomplete')?.trim().split(/\s+/).at(-1);
    const key = Object.keys(labels).find(key => labels[key].test(normalize(label))) ||
      (aliases && original && original.length <= 240 && /[\p{L}]/u.test(original) ? 'answer' : '');
    const names = [label, option, input.name, input.id, input.getAttribute('aria-label'),input.placeholder,
      !aliases || !Object.hasOwn(aliases,hints[2]) ? input.dataset.automationId : '',
      input.closest('fieldset')?.querySelector(':scope > legend')?.textContent];
    const invalid = plan.controls.get(input) !== identity(input) || plan.action !== action.call(target) ||
      names.some(value => value && (risky(value) || (key !== 'salary' && /salary/i.test(value)))) ||
      aliasKeys.some(hint => hint !== key) || (original && input.hasAttribute('aria-label') && normalize(clean(input.getAttribute('aria-label'))) !== normalize(option ?? label));
    const text = input instanceof HTMLInputElement && (input.type === 'text' || ['email','tel'].includes(key) && input.type === key ||
      input.type === 'url' && ['linkedin','portfolio','github'].includes(key) ||
      input.type === 'number' && ['answer','salary'].includes(key));
    const kind = input instanceof HTMLSelectElement && !input.multiple && ['country','answer','notice','salary'].includes(key) ? 'select'
      : input instanceof HTMLInputElement && input.type === 'file' && !input.webkitdirectory && ['resume','letter'].includes(key) ? 'file'
      : input instanceof HTMLTextAreaElement && key === 'letter' ? 'letterText'
      : input instanceof HTMLTextAreaElement && key === 'answer' ? 'textarea'
      : input.type === 'radio' && input.name && option && key === 'answer' ? 'radio'
      : text && !['resume','letter'].includes(key) ? 'text' : '';
    const slot = key === 'answer' ? 'answer:' + normalize(label) : kind === 'letterText' ? kind : key;
    const group = kind === 'radio' ? inputs.filter(el => el.form === target && el.type === 'radio' && el.name === input.name) : [];
    if (kind === 'radio' && (group.some(el => el.checked) || (assigned.has(slot) && group[0] !== input))) continue;
    if (!kind || !key || invalid || (autocomplete[ac] && autocomplete[ac] !== key) || assigned.has(slot) || !safeForm(input.form)) {
      if (required || aliases) uncertain(input,label);
      continue;
    }
    const mapping = { index, key, kind, label:label.slice(0,240), required };
    assigned.add(slot);
    matches.push(mapping);
    if (!values) continue;
    const approved = values.find(value => value.index === index && value.key === key && value.kind === kind && value.label === mapping.label);
    if (!approved) {
      if (required || aliases) uncertain(input,mapping.label);
      continue;
    }
    let control = input;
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
      } else if (kind === 'radio') {
        const radios = group.filter(el => normalize(labelFor(el)) === normalize(value));
        if (radios.length !== 1 || group.some(el => formLabels(el).label !== original || risky(el.id + ' ' + labelFor(el)) || plan.controls.get(el) !== identity(el))) throw new Error();
        control = radios[0];
        if (!control.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) || control.matches(':disabled') ||
            !control.getClientRects().length || control.closest('[inert], [aria-hidden="true"]')) throw new Error();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'checked').set.call(control,true);
      } else {
        if (typeof value !== 'string' || !value || value.length > (kind === 'letterText' ? 12_000 : key === 'answer' ? 2000 : 240) ||
            (input.maxLength >= 0 && value.length > input.maxLength)) throw new Error();
        if (kind === 'text' && /[\r\n]/.test(value)) throw new Error();
        const choices = kind === 'select' ? [...input.options].filter(option => !option.disabled && option.value && !option.closest('optgroup[disabled]') &&
          (key === 'answer' ? [option.label] : [option.value, option.label]).some(optionValue => normalize(optionValue) === normalize(value))) : [];
        if (kind === 'select' && choices.length !== 1) throw new Error();
        const prototype = kind === 'select' ? HTMLSelectElement.prototype : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const expected = kind === 'select' ? choices[0].value : value.replace(/\r\n?/g,'\n');
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, expected);
        if (input.value !== expected || !input.validity.valid) {
          Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, '');
          throw new Error();
        }
      }
      const read = () => kind === 'file' ? control.files[0] : kind === 'radio' ? control.checked : control.value;
      const expected = read();
      const unchanged = () => read() === expected;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
      if (!control.isConnected || !unchanged()) throw new Error();
      control.style.outline = '2px solid #17774d';
      written.push({ control, unchanged });
      filled.push(index);
    } catch { uncertain(control,mapping.label); }
  }
  const interrupted = values && blocked();
  if (interrupted) return { blocked:true, reason:interrupted, matches:[], manual:[] };
  if (values && aliases && filled.length) {
    globalThis[Symbol.for('careerkit.filledForm')] = target;
    // An immutable, all-fields-mapped check used only by offline .test fixtures.
    if (portal.fixture) {
      const original = target.outerHTML;
      const expires = Date.now() + 10_000;
      globalThis[Symbol.for('careerkit.unchanged')] = () => Date.now() < expires && !blocked() && !manual.length && safeForm(target) &&
        written.length === values.length && target.outerHTML === original &&
        [...target.elements].filter(el => !(el instanceof HTMLButtonElement)).length === written.length &&
        written.every(({control,unchanged}) => control.isConnected && control.form === target && unchanged());
    }
  }
  return { blocked:false, formReady:true, matches, manual, filled };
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
