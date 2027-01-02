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
  const progress='[data-automation-id="progressBarActiveStep"],[data-automation-id="progressBar"] [aria-current="step"]';
  let reviewedStep;
  // A passive anti-abuse badge is present on ordinary ATS pages before any
  // challenge appears. Leave it alone. Stop for a rendered challenge, and for
  // a widget whose state cannot be established.
  const challenged = () => {
    const shown = el => {
      const box=el.getBoundingClientRect();
      return box.width>1 && box.height>1 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
    };
    return [...document.querySelectorAll('input[name*="captcha" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile')].some(el => {
      if (el.closest('.grecaptcha-badge')) return false;
      if (el instanceof HTMLInputElement) return el.type!=='hidden';
      if (el instanceof HTMLIFrameElement) return shown(el);
      const frames=[...el.querySelectorAll('iframe')];
      return frames.length ? frames.some(shown) : el.dataset.size!=='invisible';
    });
  };
  // Ashby renders its public application without a <form>. Recognize only the
  // one panel that holds its system fields.
  function formless() {
    if (document.forms.length) return null;
    const panels=new Set([...document.querySelectorAll('[name="_systemfield_name"],[name="_systemfield_email"]')]
      .map(el=>el.closest('[role=tabpanel],.ashby-application-form-container')));
    return panels.size===1 ? panels.values().next().value : null;
  }
  const controlList = () => (formless() ?? document).querySelectorAll(formless() ? 'input,textarea,select' : 'form input, form textarea, form select');
  const codeLabel = /\b(?:otp|totp|(?:verification|authentication|security|login|one[ -]time|mfa|2fa) (?:code|passcode|token))\b/i;
  // Check the accessible label before reading *any* field, including when
  // verification appears between writes. Skip controls and editable text.
  function labelCheck() {
    const controls = controlList();
    if (controls.length>250) return 'changed';
    let remaining = 8000;
    function caption(el) {
      if (!el || el.closest('input,textarea,select,button,output,script,style,[contenteditable]')) return '';
      const walker = document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let text = '';
      for (let node=walker.nextNode(); node && remaining>0; node=walker.nextNode()) {
        remaining--;
        if (!node.parentElement.closest('input,textarea,select,button,output,script,style,[contenteditable]')) text+=' '+node.data.slice(0,512);
      }
      return text;
    }
    for (const control of controls) {
      const refs = control.getAttribute('aria-labelledby') || '';
      if (refs.length>2048) return 'changed';
      const labels = [...(control.labels ?? []),...refs.trim().split(/\s+/).filter(Boolean).map(id=>document.getElementById(id))];
      const text = [control.getAttribute('aria-label'),...labels.map(caption)].join(' ').replace(/\s+/g,' ');
      if (codeLabel.test(text)) return 'mfa';
      if (!remaining) return 'changed';
    }
    return '';
  }
  function blocked() {
    if (window !== window.top || location.href !== expectedUrl || document.designMode === 'on') return 'changed';
    if (challenged()) return 'captcha';
    if (document.querySelector('input[autocomplete~="one-time-code" i],input[data-automation-id*="verificationCode" i],input[data-automation-id*="oneTimeCode" i],input[name="verificationCode" i],input[id="verificationCode" i],input[name="otp" i],input[name="totp" i],input[name="mfa_code" i],input[name="2fa_code" i],input[name="verification_code" i],input[aria-label*="verification code" i],form[action*="/mfa" i],form[action*="/two-factor" i]')) return 'mfa';
    if (document.querySelector('input[type=password],input[autocomplete~="username" i],form[data-automation-id="signInForm"],form[data-automation-id="createAccountForm"],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i]')) return 'login';
    if (reviewedStep!==undefined) {
      const active=document.querySelectorAll(progress);
      if (active.length>1 || (active[0]?.textContent ?? '')!==reviewedStep) return 'changed';
    }
    return labelCheck();
  }
  const reason = blocked();
  if (reason || checkOnly) return { blocked:Boolean(reason), reason, matches:[], manual:[] };
  const stop = (message,retryable=false,step='') => ({
    blocked:false, matches:[], manual:[message], filled:[], retryable, step, cause:retryable ? 'changed' : 'unsupported',
    failures:[{label:'Application',reason:message}],
  });
  if (portal?.unsupported) return stop('This portal supports preparation only.');
  // Return an allowlisted step label, never arbitrary progress text or form
  // content. Authentication, disclosures and final review remain manual.
  let step='';
  if (portal?.name==='workday') {
    const active=document.querySelectorAll(progress);
    if (active.length>1) return stop('Check the active Workday step manually.');
    reviewedStep=active[0]?.textContent ?? '';
    if (active.length) {
      const normalized=reviewedStep.trim().toLowerCase().replace(/\s+/g,' ');
      const stages=new Map([
        ['my information','My information'],['my experience','My experience'],
        ['application questions','Application questions'],['voluntary disclosures','Voluntary disclosures'],
        ['self identify','Self-identification'],['self-identify','Self-identification'],['review','Review'],
      ]);
      const label=stages.get(normalized);
      if (!label) return stop('Check this Workday step manually.');
      step='Workday · '+label;
      if (['Voluntary disclosures','Self-identification','Review'].includes(label))
        return stop('Complete this Workday step yourself.',false,step);
    }
  }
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
    labels.givenName = /^(?:first|given) name(?: ?\/ ?(?:first|given) name)?$/;
    labels.familyName = /^(?:(?:last|family) name|surname)(?: ?\/ ?(?:(?:last|family) name|surname))?$/;
    labels.linkedin = /^(?:(?:link|url) to (?:your )?)?linkedin(?: profile)?(?: url| link)?$/;
    labels.portfolio = /^(?:portfolio(?: website)?|(?:personal |other )?website)(?: url| link)?$/;
    labels.name = /^(?:full name|name|first and last name|your full name)$/;
    labels.city = /^(?:(?:current )?city|(?:current )?location(?: \(city\))?)$/;
    labels.tel = /^(?:phone|telephone|(?:mobile|cell)(?: phone)?)(?: number)?(?: \(optional\))?$/;
    labels.notice = /^(?:notice period|what is your notice period\?)$/;
    labels.salary = /^(?:salary expectations?|expected salary|desired salary|what are your salary expectations\?)$/;
    labels.letter = /^(?:(?:attach|upload|paste) (?:your )?)?cover letter(?: \(optional\))?$/;
    labels.resume = /^(?:(?:attach|upload) (?:your )?)?(?:résumé|resume|cv|resume\s*\/\s*cv|curriculum vitae)(?: file)?$/;
  }
  // Canadian employers also publish French forms. "Nom" alone is a full name on
  // some forms and a family name on others, so the field's own name decides.
  const french = {
    givenName: /^prénom$/, familyName: /^nom de famille$/, name: /^(?:nom complet|prénom et nom|nom et prénom)$/,
    email: /^(?:(?:adresse )?(?:e-mail|courriel)|adresse électronique)$/,
    tel: /^(?:(?:numéro de )?téléphone|(?:téléphone )?(?:cellulaire|mobile))$/,
    linkedin: /^(?:lien (?:vers|de) (?:ton |votre )?)?profil linkedin$/,
    resume: /^curriculum vitæ$/, letter: /^lettre de (?:motivation|présentation)$/,
    salary: /^(?:salaire (?:recherché|souhaité)|(?:attentes|prétentions) salariales)$/,
  };
  const frenchKey = (label,alias) => !aliases ? '' : label==='nom' ? (['name','familyName'].includes(alias) ? alias : '')
    : Object.keys(french).find(key => french[key].test(label)) ?? '';
  const matches = [], manual = [], filled = [], written = [], failures = [];
  let attempted=false;
  const normalize = value => value.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
  const clean = value => value.replace(/\s*[*\u2731]\s*$/, '').trim();
  const uncertain = (input, label, why='Check this field manually.') => {
    const name=(label || 'Unidentified field').slice(0,240);
    manual.push(name);
    failures.push({label:name,reason:why});
    if (values) input.style.outline = '2px dashed #a36000';
  };
  // Some portals keep the question outside the control's own label, or put
  // upload progress messages inside it. Read their dedicated question text.
  const questionFor = input => {
    const holder = portal?.name==='lever' ? input.closest('.application-question')?.querySelector('.application-label')
      : portal?.name==='ashby' ? input.closest('.ashby-application-form-field-entry,fieldset')?.querySelector(':scope > label')
      : portal?.name==='greenhouse' && input.type==='file' ? document.getElementById(input.closest('[role=group][aria-labelledby]')?.getAttribute('aria-labelledby') ?? '')
      : null;
    return clean(holder?.textContent ?? '');
  };
  const labelFor = input => (!['radio','checkbox'].includes(input.type) && questionFor(input)) || clean([...(input.labels ?? [])].map(item => {
    const copy = item.cloneNode(true);
    for (const control of copy.querySelectorAll('input, select, textarea, button')) control.remove();
    return copy.textContent;
  }).join(' ').trim() || input.getAttribute('aria-label') || (input.getAttribute('aria-labelledby') || '')
    .split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ')) || questionFor(input);
  const formLabels = input => {
    const direct = labelFor(input);
    const legend = input.closest('fieldset')?.querySelector(':scope > legend')?.textContent;
    return input.type === 'radio' ? {label:clean(legend || '') || questionFor(input), option:direct} : {label:direct};
  };
  const assigned = new Set();
  const controls = controlList();
  if (controls.length > 250) return stop('Large form. Fill it manually.',false,step);
  const inputs = [...controls];
  const panel = portal?.name==='ashby' ? formless() : null;
  const owner = input => panel ?? input.form;
  const forms = new Set(inputs.map(owner).filter(Boolean));
  const candidates = [...forms].filter(form =>
    /apply|application/i.test([form.id, form.className, form.getAttribute('aria-label')].join(' ')) ||
    form.querySelector('input[type=file]'));
  const target = forms.size === 1 ? forms.values().next().value : candidates.length === 1 ? candidates[0] : null;
  if (!target) return stop('Choose a page with one identifiable application form',false,step);
  const action = Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, 'action').get;
  // Tenants frequently share one origin. A same-host action pointing at a
  // different employer or requisition must not receive this approved packet.
  const formAction = () => panel ? location.href : action.call(target);
  const safeAction = value => {
    const url=new URL(value,location.href);
    return !url.username && !url.password && url.origin===location.origin &&
      (!portal?.job || (url.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,'') &&
        (!url.search || url.search===location.search)));
  };
  const safeForm = owner => {
    try {
      // With no form there is no declared target. The page address was checked.
      if (panel) return owner === target && !document.querySelector('form,[formaction]');
      return owner === target && safeAction(action.call(owner)) &&
        ![...document.querySelectorAll('[formaction]')].some(button =>
          button.form === owner && !safeAction(button.formAction));
    } catch { return false; }
  };
  const sensitive = [
    codeLabel, /captcha|two[ -]factor|multi[ -]factor|\bmfa\b|\b2fa\b/i,
    /gender|disab|veteran|\brace\b|racial|ethnic|nationality|religio|marital|demograph|sexual|\bsex\b|politic|protected|military|indigenous|pronoun|identity|\bage\b|birth|\bdei\b|\beeo\b|affirmative action/i,
    /citizen|passport|authori[sz]|sponsor|work.?permit|lawful|visa|eligible|eligibility|right to work|immigration|residency|lmia|permitted to work|entitled to work|allowed to work/i,
    /declar|consent|password|securit|signature|ssn|tax.?id|legal|certify|agree|terms|privacy|criminal|clearance|background check|\bsin\b|attest|convict|passcode|driv(?:ing|er).?licen|social insurance|data protection/i,
    /autoris(?:é|ation|er)|permis de (?:travail|conduire)|parrain|citoyen|immigra|droit de travailler|légalement|résident|genre|sexe|handicap|autochtone|minorité|ethni|combattant|condamn|judiciaire|antécédents|consen|j.accepte|confidentialité|naissance|certifi|attest|accommodement|santé/i,
    /\b(?:non ?(?:compete|competition|solicitation)|restrictive covenants?|relatives?|family members?|spouses?|bilingual|licen[cs]es?)\b/i,
    /bank|credit card|insurance number|current salary|salary history|previous salary|pay history|compensation history|vaccine|health|medical|accommodation/i,
  ];
  const risky = value => sensitive.some(pattern => pattern.test(value.replace(/[_-]+/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2')));
  // Keep DOM identity inside this document's isolated world. A different
  // control with a copied label must not receive an approved value.
  const keyForPlan = Symbol.for('careerkit.fieldPlan');
  const identity = control => JSON.stringify([control.name,control.id,control.type,control.getAttribute('autocomplete'),control.dataset.automationId]);
  if (!values) {
    globalThis[keyForPlan] = {
      form:target,action:formAction(),step,expires:Date.now()+10*60_000,
      controls:new WeakMap(inputs.map(input => [input,identity(input)])),
    };
  }
  const plan = globalThis[keyForPlan];
  const types = { pdf:'application/pdf', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt:'text/plain' };
  const accepts = (input,type) => {
    const list = input.accept.toLowerCase().split(',').map(token => token.trim()).filter(Boolean);
    return !list.length || list.some(token => [types[type], '.' + type, '*/*'].includes(token));
  };
  if (values && (!plan || plan.form !== target || plan.step !== step || plan.expires <= Date.now() || plan.action !== formAction())) {
    return stop('Form changed. Scan again.',true,step);
  }
  for (const [index, input] of inputs.entries()) {
    const interruption = values && blocked();
    if (interruption) return { blocked:true, reason:interruption, matches:[], manual:[] };
    // Portals hide the native file input behind their own upload button.
    const surface = (aliases && input.type==='file' &&
      input.closest('[role=group],.application-question,.ashby-application-form-field-entry')) || input;
    if (owner(input) !== target || !input.isConnected || input.matches(':disabled') || input.readOnly || !surface.getClientRects().length ||
        input.closest('[inert], [aria-hidden="true"]') || !surface.checkVisibility({ checkOpacity:true, checkVisibilityCSS:true })) continue;
    if (input.type==='search') continue;
    const choice = input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type);
    if (choice ? input.checked : input.value) continue;
    const { label:original, option } = formLabels(input);
    const hints = [input.name,input.id,input.dataset.automationId || ''].map(value => value.toLowerCase());
    const aliasKeys = hints.filter(hint => aliases && Object.hasOwn(aliases,hint)).map(hint => aliases[hint]);
    const alias = aliasKeys[0];
    const label = original || (alias && {givenName:'First name',familyName:'Last name',name:'Full name',tel:'Phone',
      email:'Email',city:'City',country:'Country',linkedin:'LinkedIn URL',github:'GitHub URL',portfolio:'Portfolio URL',resume:'Resume',letter:'Cover letter'}[alias]) || '';
    const required = input.required || input.getAttribute('aria-required') === 'true';
    const ac = input.getAttribute('autocomplete')?.trim().split(/\s+/).at(-1);
    const key = Object.keys(labels).find(key => labels[key].test(normalize(label))) || frenchKey(normalize(label),alias) ||
      (aliases && original && original.length <= 240 && /[\p{L}]/u.test(original) ? 'answer' : '');
    const names = [label, option, questionFor(input), input.name, input.id, input.getAttribute('aria-label'),input.placeholder,
      !aliases || !Object.hasOwn(aliases,hints[2]) ? input.dataset.automationId : '',
      input.closest('fieldset')?.querySelector(':scope > legend')?.textContent];
    const sensitiveLabel=names.some(value => value && (risky(value) || (key !== 'salary' && /salary/i.test(value))));
    const changed=plan.controls.get(input) !== identity(input) || plan.action !== formAction();
    const invalid = changed || sensitiveLabel ||
      aliasKeys.some(hint => hint !== key) || (original && input.hasAttribute('aria-label') && normalize(clean(input.getAttribute('aria-label'))) !== normalize(option ?? label));
    // Typing into a searchable list does not select an entry.
    const list = input instanceof HTMLInputElement && (input.getAttribute('role')==='combobox' ||
      ['list','both'].includes(input.getAttribute('aria-autocomplete')) || (portal?.name==='lever' && input.matches('.location-input')));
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
    const group = kind === 'radio' ? inputs.filter(el => owner(el) === target && el.type === 'radio' && el.name === input.name) : [];
    if (kind === 'radio' && (group.some(el => el.checked) || (assigned.has(slot) && group[0] !== input))) continue;
    if (!kind || !key || invalid || list || (autocomplete[ac] && autocomplete[ac] !== key) || assigned.has(slot) || !safeForm(owner(input))) {
      if (required || aliases) uncertain(input,label,
        changed ? 'Field changed since review. Scan the form again.'
        : sensitiveLabel ? 'Sensitive information or a declaration needs your decision.'
        : list ? 'Choose this from the employer’s list.'
        : !safeForm(owner(input)) ? 'This form targets a different job or website.'
        : assigned.has(slot) ? 'Another field already uses this answer.'
        : !key || !kind ? 'Unsupported field or control type.'
        : 'Field name and label disagree.');
      continue;
    }
    const mapping = { index, key, kind, label:label.slice(0,240), required };
    // Share a compatibility flag, never a file, local path, or raw value.
    if (!values && aliases && kind === 'file' && !accepts(input,'docx')) mapping.rejectsDocx = true;
    assigned.add(slot);
    matches.push(mapping);
    if (!values) continue;
    const approved = values.find(value => value.index === index && value.key === key && value.kind === kind && value.label === mapping.label);
    if (!approved) {
      if (required || aliases) uncertain(input,mapping.label,'No approved value for this field.');
      continue;
    }
    let control = input;
    let failure = 'The value does not meet the field requirements.';
    try {
      const value = approved.value;
      if (kind === 'file') {
        failure='The attachment type or size is unsupported.';
        const mime = types[value.type];
        if (!Object.hasOwn(types, value.type) || value.bytes.length > 1_333_336) throw new Error();
        failure='The file input does not accept this document type.';
        if (!accepts(input,value.type)) throw new Error();
        failure='The attachment could not be read or exceeds 1 MB.';
        const bytes = Uint8Array.from(atob(value.bytes), ch => ch.charCodeAt(0));
        if (!bytes.length || bytes.length > 1_000_000) throw new Error();
        failure='The browser or form rejected the attachment.';
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], value.name, { type:mime }));
        attempted=true;
        input.files = transfer.files;
        if (input.files.length !== 1 || input.files[0].size !== bytes.length) throw new Error();
      } else if (kind === 'radio') {
        failure='No single available radio option matches the approved answer.';
        const radios = group.filter(el => normalize(labelFor(el)) === normalize(value));
        if (radios.length !== 1 || group.some(el => formLabels(el).label !== original || risky(el.id + ' ' + labelFor(el)) || plan.controls.get(el) !== identity(el))) throw new Error();
        control = radios[0];
        if (!control.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) || control.matches(':disabled') ||
            !control.getClientRects().length || control.closest('[inert], [aria-hidden="true"]')) throw new Error();
        attempted=true;
        // Page frameworks observe a radio through its click event.
        control.click();
        if (!control.checked) throw new Error();
      } else {
        if (typeof value !== 'string' || !value || value.length > (kind === 'letterText' ? 12_000 : key === 'answer' ? 2000 : 240) ||
            (input.maxLength >= 0 && value.length > input.maxLength)) throw new Error();
        if (kind === 'text' && /[\r\n]/.test(value)) throw new Error();
        const choices = kind === 'select' ? [...input.options].filter(option => !option.disabled && option.value && !option.closest('optgroup[disabled]') &&
          (key === 'answer' ? [option.label] : [option.value, option.label]).some(optionValue => normalize(optionValue) === normalize(value))) : [];
        if (kind === 'select' && choices.length !== 1) {
          failure='No single available dropdown option matches the approved answer.';
          throw new Error();
        }
        const prototype = kind === 'select' ? HTMLSelectElement.prototype : input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const expected = kind === 'select' ? choices[0].value : value.replace(/\r\n?/g,'\n');
        attempted=true;
        Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, expected);
        if (input.value !== expected || !input.validity.valid) {
          Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, '');
          throw new Error();
        }
      }
      const read = () => kind === 'file' ? control.files[0] : kind === 'radio' ? control.checked : control.value;
      const expected = read();
      const unchanged = () => read() === expected;
      failure=kind==='file' ? 'The page replaced this file field. Check that your file name appears before continuing.' : 'The employer changed or removed this field during fill.';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
      if (!control.isConnected || !unchanged()) throw new Error();
      control.style.outline = '2px solid #17774d';
      written.push({ control, unchanged });
      filled.push(index);
    } catch { uncertain(control,mapping.label,failure); }
  }
  const interrupted = values && blocked();
  if (interrupted) return { blocked:true, reason:interrupted, matches:[], manual:[] };
  if (values && aliases && filled.length && !panel) {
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
  // Merely observing no successful fields is insufficient to allow retry.
  // A rejected setter or a portal event may already have disclosed a value.
  return {blocked:false, formReady:true, matches, manual, filled, failures, step,
    retryable:Boolean(values?.length && !attempted && !filled.length && failures.length)};
}

// Isolated, user-initiated selection read. Never collect page text as a fallback.
export function selectedJobText(expectedUrl) {
  // A passive anti-abuse badge is present on ordinary ATS pages before any
  // challenge appears. Leave it alone. Stop for a rendered challenge, and for
  // a widget whose state cannot be established.
  const challenged = () => {
    const shown = el => {
      const box=el.getBoundingClientRect();
      return box.width>1 && box.height>1 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
    };
    return [...document.querySelectorAll('input[name*="captcha" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile')].some(el => {
      if (el.closest('.grecaptcha-badge')) return false;
      if (el instanceof HTMLInputElement) return el.type!=='hidden';
      if (el instanceof HTMLIFrameElement) return shown(el);
      const frames=[...el.querySelectorAll('iframe')];
      return frames.length ? frames.some(shown) : el.dataset.size!=='invisible';
    });
  };
  if (window !== window.top || location.href !== expectedUrl || document.designMode === 'on' ||
      document.querySelector('input[type=password],input[autocomplete~="one-time-code" i],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i]') || challenged()) {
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

// One-way read from the explicitly paired AspirantsForYou tab. No extension data,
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
