// Read by the cloud service and by the laptop queue. Each function runs inside an
// employer page or a serialized script, so it must stay self-contained.

// Runs in the employer page. Marks each control and describes its question.
export function scanForm(provider) {
  const holderFor = {
    greenhouse:'.field-wrapper,fieldset,[role=group][aria-labelledby],.input-wrapper,.select__container',
    // Radio groups have no field-entry class, only the data attribute around them.
    ashby:'.ashby-application-form-field-entry,[data-field-path]',
    lever:'.application-question',
    workday:'[data-automation-id^="formField"],fieldset,[role=group][aria-labelledby]',
  }[provider];
  const clean = value => (value ?? '').normalize('NFKC').replace(/\s+/g,' ').replace(/[\s*\u2731\u273b]+$/,'').trim();
  const starred = value => /[*\u2731\u273b]\s*$/.test((value ?? '').trim());
  const text = el => {
    if (!el) return '';
    const copy = el.cloneNode(true);
    for (const part of copy.querySelectorAll('input,select,textarea,button,ul,script,style,[role=listbox],svg')) part.remove();
    return copy.textContent;
  };
  const panel = document.querySelector('.ashby-application-form-container');
  const forms = [...document.forms].filter(form => form.querySelector('input[type=file]'));
  const root = provider === 'ashby' && panel ? panel
    : provider === 'workday' ? document.querySelector('[data-automation-id^="applyFlow"]') ?? document.querySelector('main,[role=main]')
    : forms.length === 1 ? forms[0] : null;
  if (!root) return {error:'form'};
  const controls = [...root.querySelectorAll('input,textarea,select')];
  if (controls.length > 300) return {error:'large'};
  const shown = el => {
    // Portals draw their own upload, radio and checkbox controls over native ones.
    const box = ['file','radio','checkbox'].includes(el.type) ? el.closest(holderFor + ',label') ?? el.parentElement : el;
    return box.getClientRects().length > 0 && box.checkVisibility({checkVisibilityCSS:true}) && !el.closest('[hidden],[inert]');
  };
  const byId = ids => (ids ?? '').split(/\s+/).filter(Boolean).map(id => text(document.getElementById(id))).join(' ');
  const ownLabel = el => text(el.labels?.[0]) || el.getAttribute('aria-label') || byId(el.getAttribute('aria-labelledby')) || '';
  const question = (el,holder) => {
    if (provider === 'lever') return text(holder?.querySelector('.application-label .text') ?? holder?.querySelector('.application-label'));
    if (provider === 'ashby') return text(holder?.querySelector('.ashby-application-form-question-title,:scope > label,legend'));
    if (['radio','checkbox','file'].includes(el.type)) {
      const group = el.closest('fieldset,[role=group][aria-labelledby]');
      return text(group?.querySelector(':scope > legend')) || byId(group?.getAttribute('aria-labelledby')) || '';
    }
    return ownLabel(el);
  };
  const fields = [], groups = new Map();
  let next = 0;
  for (const el of controls) {
    if (['hidden','submit','button','reset','image','search','password'].includes(el.type) || el.disabled || !shown(el)) continue;
    if (el.tabIndex < 0 && el.getAttribute('aria-hidden') === 'true') continue;
    const holder = el.closest(holderFor);
    const own = ownLabel(el), raw = question(el,holder) || (el.type === 'radio' ? '' : own);
    const required = el.required || el.getAttribute('aria-required') === 'true' || starred(raw) || starred(own) ||
      holder?.getAttribute('aria-required') === 'true' ||
      Boolean(holder?.querySelector('[class*="_required_"]'));
    // Workday can bring back values the applicant already entered.
    const base = {label:clean(raw).slice(0,1000), name:(el.name || el.id || '').slice(0,200), required,
      ...(provider === 'workday' && (el.type === 'file' ? el.files.length : !['radio','checkbox'].includes(el.type) && el.value) && {has:true})};
    if (['radio','checkbox'].includes(el.type)) {
      const yesNo = provider === 'ashby' && el.type === 'checkbox' &&
        [...holder?.querySelectorAll('button') ?? []].filter(button => /^(?:yes|no)$/i.test(button.textContent.trim()));
      if (yesNo && yesNo.length === 2) {
        const n = next++;
        yesNo.forEach((button,i) => button.setAttribute('data-afy-option',n + '-' + i));
        fields.push({...base,n,kind:'buttons',options:yesNo.map(button => clean(button.textContent))});
        continue;
      }
      const key = holder ?? el.closest('fieldset') ?? el.name;
      let group = groups.get(key);
      if (!group) {
        group = {...base,n:next++,kind:el.type,options:[],checked:false};
        groups.set(key,group); fields.push(group);
      }
      group.required ||= required;
      group.checked ||= el.checked;
      el.setAttribute('data-afy-option',group.n + '-' + group.options.length);
      group.options.push(clean(own || el.value).slice(0,500));
      continue;
    }
    const n = next++;
    el.setAttribute('data-afy',String(n));
    const list = el.getAttribute('role') === 'combobox' || ['list','both'].includes(el.getAttribute('aria-autocomplete')) ||
      (provider === 'lever' && el.matches('.location-input'));
    const kind = el.type === 'file' ? 'file' : el instanceof HTMLSelectElement ? 'select' : list ? 'combo'
      : el instanceof HTMLTextAreaElement ? 'textarea' : ['number','date'].includes(el.type) ? el.type : 'text';
    fields.push({...base,n,kind,...(kind === 'select' && {options:[...el.options].filter(o => o.value && !o.disabled).map(o => clean(o.label))}),
      ...(kind === 'file' && {accept:el.accept.slice(0,300)}),...(el.maxLength > 0 && {max:el.maxLength})});
  }
  return {fields};
}

// Decides each answer from what the applicant saved. An unknown required
// question is returned to the applicant. Nothing here guesses.
export function decideAnswers(fields, data) {
  const plain = value => (value ?? '').normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
  const {person = {}, answers = [], facts = {}} = data;
  const saved = new Map(answers.map(item => [plain(item.question),item.answer]));
  const named = {first_name:'givenName',last_name:'familyName',email:'email',phone:'tel',name:'name',
    _systemfield_name:'name',_systemfield_email:'email',_systemfield_phone:'tel',_systemfield_location:'location',
    'candidate-location':'location',location:'location'};
  const labels = [
    ['givenName',/^(?:first|given) name$|^prénom$/],['familyName',/^(?:last|family) name$|^surname$|^nom de famille$/],
    ['name',/^(?:full name|name|your full name|first and last name|nom complet)$/],
    ['email',/^(?:email|e mail|courriel)(?: address)?$/],['tel',/^(?:phone|telephone|mobile|cell|téléphone)(?: number)?$/],
    ['linkedin',/^(?:(?:link|url) to (?:your )?)?(?:your )?linkedin(?: profile)?(?: url| link)?$/],
    ['github',/^(?:your )?github(?: profile)?(?: url| link)?$/],
    ['portfolio',/^(?:portfolio(?: website)?|(?:personal |other )?website)(?: url| link)?$/],
    ['location',/^(?:current )?location(?: city)?$/],['city',/^(?:current )?city$/],
    ['province',/^(?:state|province|state province|province state)$/],
    ['country',/^(?:current )?country(?: of residence)?$/],
  ];
  // Another country in the wording means a saved answer about Canada is not an answer.
  const elsewhere = /\b(?:u\.?s\.?a?|united states|america|u\.?k|united kingdom|europe|european union|e\.?u|india|ireland|australia|germany|france|mexico|singapore)\b/i;
  // "The country you are applying in" means Canada only for a Canadian posting.
  const canadian = label => /\bcanad/i.test(label) || (data.canada === true && /\b(?:country|location)\b/i.test(label));
  const factFor = label => {
    if (label.length > 400) return '';
    // The right to work in Canada answers "in Canada or the US". Sponsorship in either country does not follow.
    if (/^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled) to work in (?:canada or (?:the )?(?:u\.?s\.?a?|united states)|(?:the )?(?:u\.?s\.?a?|united states) or canada)\s*\??\s*\*?$/i.test(label)) return 'workCanada';
    const sponsor = /sponsor/i.test(label), work = /\b(?:authori[sz]ed|eligible|entitled|legally|permitted|right)\b.{0,80}\bwork\b|\bwork\b.{0,40}\b(?:authori[sz]ation|eligib)/i.test(label);
    if (sponsor && canadian(label) && !elsewhere.test(label) && !/\beligib|\bcurrently authori/i.test(label) && /\b(?:requir|need)/i.test(label) && !/\bwithout\b|\bnot (?:requir|need)/i.test(label)) return 'sponsorship';
    // "Authorized to work in Canada without sponsorship" is true only when the owner saved both facts.
    if (facts.workCanada === 'Yes' && facts.sponsorship === 'No' && !elsewhere.test(label) && !/\b(?:citizen|permanent resident)\b/i.test(label) &&
      /^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled) to work in canada(?: now(?: and| or)? in the future| now and in the future)? without (?:requiring |needing |the need for )?(?:any |employer |visa |company )*sponsorship(?:,? (?:either )?now (?:or|and) in the future)?\s*\?*\s*\*?$/i.test(label)) return 'workCanada';
    // Sponsorship for a Canadian posting that names no country means sponsorship in Canada.
    if (data.canada === true && !elsewhere.test(label) && !/\bH-?1B\b|\bcountry\b/i.test(label) &&
      /^(?:do|will) you (?:now,? (?:or )?|will you |in the future,? |or |currently )*(?:require|need) (?:immigration |visa |work |employment )*sponsorship\b[^.;]{0,90}\?*$/i.test(label)) return 'sponsorship';
    if (work && !sponsor && canadian(label) && !elsewhere.test(label) && !/\b(?:citizen|permanent resident|permit|visa)\b|\bnot\b/i.test(label)) return 'workCanada';
    if (/^(?:have you|are you|did you|were you)\b.{0,40}\b(?:previously|ever|before|formerly|currently|past)?\b.{0,60}\b(?:work(?:ed)?|employed)\b.{0,20}\b(?:at|for|by|with|here)\b/i.test(label) &&
      /\b(?:previously|ever|before|formerly|in the past)\b/i.test(label) && !/\b(?:competitor|government|public|agency|industry|remote)/i.test(label)) return 'workedBefore';
    if (/^do you currently,? or have (?:you )?previously,? work(?:ed)? (?:for|at)\b/i.test(label) && !/\b(?:competitor|government|public|agency|industry)/i.test(label)) return 'workedBefore';
    if (/^(?:do you (?:currently )?(?:reside|live)|are you (?:currently )?(?:based|located|living|residing)) in (?:the )?canada(?: or (?:the )?(?:u\.?s\.?a?|united states))?\s*\?*$/i.test(label)) return 'livesCanada';
    if (/\bhow did you (?:first |initially |originally )?(?:hear|learn|find)\b/i.test(label)) return 'source';
    if (/\b(?:18|eighteen)\b.{0,30}\b(?:years|older|age)\b/i.test(label)) return 'adult';
    if (/\b(?:salary|compensation|pay)\b/i.test(label) && /\b(?:expect\w*|desired|requirements?|target)\b/i.test(label) && !/\b(?:current|previous|history)\b/i.test(label)) return 'salary';
    if (/\bnotice period\b|\b(?:earliest|when)\b.{0,50}\bstart\b|\bavailable to start\b/i.test(label)) return 'start';
    return '';
  };
  const consent = label => /\b(?:privacy|personal (?:data|information)|terms|certif|accura|true and|acknowledge|consent|agree)/i.test(label) &&
    !/\b(?:market|newsletter|talent (?:community|pool|network)|future|sms|text message|arbitrat|background|credit|drug|criminal|non.?compete|record)/i.test(label);
  const choose = (options,answer) => {
    const wanted = plain(answer);
    const same = options.map((o,i) => [plain(o),i]);
    const exact = same.filter(([o]) => o === wanted);
    if (exact.length === 1) return exact[0][1];
    if (!['yes','no'].includes(wanted)) return -1;
    const close = same.filter(([o]) => o.split(' ')[0] === wanted);
    return close.length === 1 ? close[0][1] : -1;
  };
  const actions = [], missing = [], used = new Set();
  let unread = false;
  const ask = field => missing.push({question:field.label || 'Unlabelled question',
    type:field.kind === 'file' ? 'file' : field.kind === 'checkbox' && field.options.length > 1 ? 'many' : field.options ? 'one' : field.kind === 'textarea' ? 'long' : 'text',
    ...(field.options && {options:field.options.slice(0,80)})});
  for (const field of fields) {
    const label = plain(field.label), exact = saved.get(label);
    const key = labels.find(([,test]) => test.test(label))?.[0] ??
      (Object.hasOwn(named,field.name) && (field.name.startsWith('_') || !label) ? named[field.name] : '');
    // An option such as "Yes" is not a question. Saving an answer to it would leak into other forms.
    if (field.kind === 'radio' && !label) { unread ||= field.required; continue; }
    if (field.kind === 'file') {
      const resume = /^(?:(?:attach|upload) )?(?:your )?(?:resume|résumé|cv|resume cv|curriculum vit(?:ae|æ))$/.test(label) || /^(?:resume|_systemfield_resume)$/.test(field.name);
      if (resume && data.hasResume && !used.has('resume')) { used.add('resume'); actions.push({n:field.n,kind:'file'}); }
      else if (field.required) ask(field);
      continue;
    }
    // The dialling list next to a phone number is not a question.
    if (field.kind === 'combo' && field.name === 'country' && label === 'country') {
      if (person.country) actions.push({n:field.n,kind:'dial',value:person.country,optional:true});
      else if (field.required) ask(field);
      continue;
    }
    const fact = exact === undefined && !key ? factFor(field.label) : '';
    // A texting choice can be titled "Phone Number". Its saved answer must not replace the phone.
    const typed = key && person[key] && ['text','textarea','number'].includes(field.kind);
    // A typed "where are you" question takes the saved place. A fixed list still goes to the applicant.
    const where = !key && exact === undefined && ['text','textarea'].includes(field.kind) &&
      /^(?:where are you (?:currently )?(?:located|based|living)|(?:what|which|in what|in which) city(?: (?:and )?(?:country|province|state))? (?:are you|do you) (?:currently )?(?:located|based|living|live|reside)(?: in)?)$/.test(label);
    let value = where ? person.location : typed ? person[key] : exact ?? (key ? person[key] : fact ? facts[fact] : undefined);
    if (field.kind === 'checkbox' || field.kind === 'radio' || field.kind === 'buttons') {
      if (field.kind === 'checkbox' && field.options.length === 1 && value === undefined) {
        const whole = field.label + ' ' + field.options[0];
        if (field.required && facts.consent === true && consent(whole)) value = field.options[0];
      }
      const list = (Array.isArray(value) ? value : value === undefined || value === '' ? [] : [value]).map(item => choose(field.options,item));
      if (list.length && !list.includes(-1) && (field.kind === 'checkbox' || list.length === 1))
        actions.push({n:field.n,kind:field.kind === 'buttons' ? 'button' : 'choice',picks:[...new Set(list)]});
      else if (field.required && !(field.kind === 'radio' && field.checked && field.options.length === 1)) ask(field);
      continue;
    }
    if (Array.isArray(value)) value = value.join(', ');
    if (typeof value !== 'string' || !value.trim() || (field.max && value.length > field.max) || (field.kind === 'number' && !/^\d+(?:\.\d+)?$/.test(value.trim()))) {
      if (field.required) ask(field.kind === 'combo' ? {...field,combo:true} : field);
      if (field.required && field.kind === 'combo') missing.at(-1).n = field.n;
      continue;
    }
    if (field.kind === 'select') {
      const index = choose(field.options,value);
      if (index >= 0) actions.push({n:field.n,kind:'select',value:field.options[index]});
      else if (field.required) ask(field);
      continue;
    }
    actions.push({n:field.n,kind:field.kind === 'combo' ? ['location','city'].includes(key) ? 'place' : 'combo' : 'text',value:value.trim(),
      label:field.label,required:field.required});
  }
  // An employer who asks about automated applications gets a person, not a script.
  const manual = unread || fields.some(({label}) => /\b(?:automated (?:script|tool|application|bot)|spoofing|bots?|robot)\b/i.test(label) && /\b(?:apply|applying|application|submit|are you)/i.test(label));
  return {actions,missing,manual};
}

// Runs in the page. A passive badge is fine. A rendered challenge belongs to the applicant.
export function interruption() {
  const shown = el => { const box = el.getBoundingClientRect();
    return box.width > 60 && box.height > 60 && box.bottom > 0 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}); };
  const frames = [...document.querySelectorAll('iframe')].filter(el => !el.closest('.grecaptcha-badge') &&
    /captcha|challenges\.cloudflare\.com/i.test(el.src) && shown(el));
  if (frames.length) return 'captcha';
  if ([...document.querySelectorAll('input[autocomplete="one-time-code"],input[id^="security-input"],input[name*="security_code" i]')].some(el => el.getClientRects().length)) return 'code';
  if ([...document.querySelectorAll('input[type=password]')].some(el => el.getClientRects().length)) return 'login';
  return '';
}
