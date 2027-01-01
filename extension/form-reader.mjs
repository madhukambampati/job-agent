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
  // Greenhouse replaces the input with the file name once a file is chosen.
  const forms = [...document.forms].filter(form => form.querySelector('input[type=file],.file-upload__filename'));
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
  // A second reading numbers the form again. A field that is now hidden must not keep an old number.
  for (const el of root.querySelectorAll('[data-afy],[data-afy-option]')) { el.removeAttribute('data-afy'); el.removeAttribute('data-afy-option'); }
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
      ...(kind === 'number' && {minimum:el.min,maximum:el.max}),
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
    ['givenName',/^(?:first|given) name$|^prénom(?: préféré)?$/],['familyName',/^(?:last|family) name$|^surname$|^nom de famille$/],
    ['givenName',/^(?:what is your )?preferred (?:first )?name$/],['familyName',/^(?:what is your )?preferred last name$/],
    ['name',/^(?:(?:preferred )?full name|name|your full name|first (?:and )?last name|name first (?:and )?last|nom complet)$/],
    ['email',/^(?:(?:personal )?(?:email|e mail)(?: address)?|(?:adresse )?courriel|adresse e mail)$/],['tel',/^(?:phone|telephone|(?:mobile|cell)(?: phone)?|téléphone)(?: number)?$/],
    ['linkedin',/^(?:(?:link|url) to (?:your )?)?(?:your )?linkedin(?: profile)?(?: url| link)?(?: n a if not available)?$/],
    ['github',/^(?:your )?github(?: profile)?(?: url| link)?$/],
    ['portfolio',/^(?:portfolio(?: website)?|(?:personal |other )?website)(?: url| link)?$/],
    ['street',/^(?:(?:home|mailing|current|street) )?address(?: line)?(?: 1| one)?$/],['postalCode',/^(?:postal|zip)(?: (?:postal|zip))?(?: code)?$/],
    ['location',/^(?:current )?location(?: city)?$/],['city',/^(?:current |place of residence )?city$|^ville$/],
    ['province',/^(?:(?:place of residence )?(?:state|province|state province|province state)|which (?:u\.? ?s\.? )?state or canadian province do you (?:currently )?(?:reside|live) in)$/],
    ['country',/^(?:(?:what is your )?(?:current )?country(?: of residence)?|(?:what|which) country (?:do|are) you (?:currently )?(?:live|living|reside|residing|based|located)(?: in)?)$/],
  ];
  // A bilingual contact label, such as "First name | Prénom", counts only when
  // both halves name the same detail.
  const french = phrase => /^résidez vous au canada(?: ou aux états unis)?$/.test(phrase) ? 'livesCanada'
    : /^comment avez vous entendu parler de (?:nous|cette offre|ce poste)$/.test(phrase) ? 'source'
    : /^quelles sont vos attentes salariales$/.test(phrase) ? 'salary'
    : /^êtes vous (?:légalement )?autorisé(?: e|e)? à travailler au canada$/.test(phrase) ? 'workCanada'
    : data.canada !== true ? ''
    : /^avez vous l'autorisation de travailler dans le pays où (?:le poste annoncé|ce poste|cet emploi) est offert$/.test(phrase) ? 'workCanada'
    : /^(?:avez vous besoin d'un parrainage pour travailler (?:au canada|dans votre pays d'embauche)|dans l'avenir aurez vous besoin d'un parrainage de l'employeur pour travailler là où cet emploi est offert)$/.test(phrase) ? 'sponsorship' : '';
  const contact = label => {
    const keys = (label ?? '').split('|').map(part => labels.find(([,test]) => test.test(plain(part)))?.[0]);
    return keys.length <= 2 && keys.every(key => key === keys[0]) ? keys[0] : undefined;
  };
  // Another country in the wording means a saved answer about Canada is not an answer.
  const elsewhere = /\b(?:u\.?s\.?a?|united states|america|u\.?k|united kingdom|europe|european union|e\.?u|india|ireland|australia|germany|france|mexico|singapore)\b/i;
  // A composite declaration is never covered by a standalone fact or
  // blanket consent, even when a different clause looks familiar.
  const declaration = /\b(?:non ?(?:compete|competition|solicit\w*|concurrence)|restrictive covenants?|relatives?|related|family|spouses?|relationship|parents?|siblings?|brothers?|sisters?|mother|father|child(?:ren)?|licen[cs]\w*|criminal|crimes?|charge[sd]?|convict\w*|offen[sc]es?|felon(?:y|ies)|background|bilingual|fluency|fluent|languages?|french|english|speak|judiciaires?|casier|criminel\w*|infractions?|condamn\w*|permis|famille|proches?|conjoint\w*|freres?|s(?:oe|œ)urs?|enfants?|bilingues?|langues?|anglais|francais)\b/i;
  // The same permit questions come in many wordings. Each pattern covers the
  // whole question, so an extra clause still goes to the applicant. "The country
  // where this job is based" means Canada only for a posting in Canada alone.
  const permitFact = label => {
    if (label.length > 400) return '';
    let text = label, strict = false;
    text = text.replace(/\(([^()]*)\)/g,(whole,note) => {
      const words = plain(note);
      if (/^(?:e g|i e|such as) (?:(?:work permits?|pr|lmia|based|sponsorship|visas?|etc) ?)+$/.test(words)) return ' ';
      // "Sponsorship is not available" makes the question one about both facts.
      if (/^(?:please )?note (?:at this time )?[^.]{0,60}\b(?:sponsorship[^.]{0,30} not available|unable to offer (?:support )?sponsorship[^.]{0,40})$/.test(words)) { strict = true; return ' '; }
      return whole;
    });
    if (elsewhere.test(text) || /\bH-?1-?B\b/i.test(text)) return '';
    let phrase = plain(text);
    if (declaration.test(phrase.normalize('NFD').replace(/\p{M}/gu,''))) return '';
    const job = '(?:this |the )?(?:job|role|position)(?: you are applying (?:for|to))?';
    if (data.canada === true) phrase = phrase.replace(new RegExp('\\b(?:the|this) (?:country|region) (?:(?:in |for |to |where |in which |for which |to which |that )*you are applying(?: in| for| to)?|(?:where |in which |that )' + job + ' is (?:located|based)(?: in)?)(?= |$)'),'canada')
      .replace(/\byour country of hire\b/,'canada')
      .replace(/\b(?:in the country (?:of application|you are apply to)|at the job's location|where (?:this|the) (?:job|role|position) is (?:located|based))(?= |$)/,'in canada');
    if (facts.livesCanada === 'Yes') phrase = phrase.replace(/\bthe country (?:where |in which |that )?you (?:are )?(?:currently )?(?:live|reside|based|located)(?: in)?(?= |$)/,'canada');
    const time = '(?:(?:now|at any point(?: in the future)?|ever|currently|or|and|will you|do you|in the future|at any (?:time|point)(?: in the future)?|at a future date) )*';
    if (new RegExp('^(?:do|will) you ' + time + '(?:require|need) (?:(?:any|an|company|employer|employment|immigration|visa|work permit|work authorization) )*sponsorship(?: now or in the future)?(?: for (?:employment(?: visa status)?|work authorization)| to (?:(?:be able to )?(?:legally )?work|maintain lawful employment))?( in canada)?$').test(phrase))
      return / in canada$/.test(phrase) || data.canada === true ? 'sponsorship' : '';
    const may = '(?:are you (?:currently )?(?:legally |lawfully )?(?:authori[sz]ed|eligible|entitled|permitted) to work(?: lawfully)?|do you (?:currently )?have (?:the (?:legal )?right|authori[sz]ation) to work) in canada';
    if (new RegExp('^' + may + ' for any employer$').test(phrase)) return 'anyEmployer';
    const both = facts.workCanada === 'Yes' && facts.sponsorship === 'No';
    if (new RegExp('^' + may + '$').test(phrase)) return !strict || both ? 'workCanada' : '';
    if (both && new RegExp('^' + may + ' without (?:the need for |requiring |needing )?(?:employer sponsored work authori[sz]ation|(?:any |employer |visa |current or future )*sponsorship)$').test(phrase)) return 'workCanada';
    return '';
  };
  // An English and French pair counts only when both halves ask for the same fact.
  const factFor = label => {
    const [first,second,...more] = (label ?? '').split('|');
    if (second === undefined) return factOf(label ?? '') || french(plain(label));
    const fact = more.length ? '' : factOf(first.trim());
    return fact && fact === french(plain(second)) ? fact : '';
  };
  const factOf = label => {
    const permit = permitFact(label);
    if (permit) return permit;
    const phrase = plain(label);
    if (label.length > 400 || declaration.test(phrase.normalize('NFD').replace(/\p{M}/gu,''))) return '';
    // A Canadian posting that says "the country you are applying in" means Canada.
    const here = (data.canada === true ? phrase.replace(/\bthe country (?:(?:in|of|for|to) which you (?:are applying|applied)(?: to| for| in)?|you (?:are applying|applied) (?:in|to|for)|(?:where |in which )?(?:this|the) (?:job|role|position)(?: you are applying (?:for|to))? is (?:primarily )?(?:located|based)(?: in)?)(?= |$)/,'canada') : phrase)
      .replace(/\bin the canada\b/,'in canada');
    const mayWork = '^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled|permitted) to work ';
    // Only the owner's separate "any employer" statement covers an unrestricted right.
    if (new RegExp(mayWork + '(?:for any employer in canada|in canada for any employer|in canada i e citizen pr or open work permit)$').test(here) ||
      /^do you have (?:the|an) unrestricted (?:legal )?right to work in canada$/.test(here)) return 'anyEmployer';
    if (new RegExp(mayWork + 'in canada$').test(here) || (facts.livesCanada === 'Yes' && new RegExp(mayWork + 'in the country (?:in which |where )?you (?:currently )?(?:reside|live)(?: in)?$').test(phrase))) return 'workCanada';
    if (facts.workCanada === 'Yes' && facts.sponsorship === 'No' &&
      new RegExp(mayWork + 'in canada without (?:requiring |needing |the need for )(?:any )?sponsorship(?: or employment authorization(?: from)?)?$').test(here)) return 'workCanada';
    if (data.canada === true && /^(?:do|will) you (?:now (?:or )?|will you |at any time |in the future |or |currently )*(?:require|need) (?:sponsorship|(?:[a-z\d]+ ){1,4}to sponsor you for (?:work )?authorization to work in canada|(?:immigration |visa |employment )?sponsorship to work (?:at|for) [a-z\d]+(?: [a-z\d]+)? in canada)$/.test(here)) return 'sponsorship';
    if (/^(?:(?:are|were) you|have you been) referred (?:to this (?:job|role|position) )?by (?:an? )?(?:(?:existing |current )?(?:[a-z\d]+ )?employee|(?:[a-z\d]+ )?team member|someone)(?: (?:of|at) [a-z\d ]{1,60})?$/.test(phrase)) return 'referred';
    if (/^(?:who is your current (?:or )?most recent employer|where have you most recently worked|(?:please provide the )?(?:name of your )?current or most recent (?:employer|company))(?: name)?$/.test(phrase)) return 'employer';
    // The right to work in Canada answers "in Canada or the US". Sponsorship in either country does not follow.
    if (/^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled) to work in (?:canada or (?:the )?(?:u\.?s\.?a?|united states)|(?:the )?(?:u\.?s\.?a?|united states) or canada)\s*\??\s*\*?$/i.test(label)) return 'workCanada';
    // A restricted Canadian permit is not evidence of the right to work
    // full time, for a named employer, or for every employer.
    if (/^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled|permitted) to work in canada$/.test(plain(label))) return 'workCanada';
    if (/^(?:do|will) you (?:currently |now or in the future )?(?:require|need) (?:immigration |visa |work permit |employment )?sponsorship (?:for (?:an )?employment visa(?: status)? )?(?:to work )?in canada$/.test(plain(label))) return 'sponsorship';
    if (data.canada===true && /^(?:do|will) you (?:require|need) sponsorship to work in the country you are applying in$/.test(plain(label))) return 'sponsorship';
    // "Authorized to work in Canada without sponsorship" is true only when the owner saved both facts.
    if (facts.workCanada === 'Yes' && facts.sponsorship === 'No' && !elsewhere.test(label) && !/\b(?:citizen|permanent resident)\b/i.test(label) &&
      /^are you (?:currently )?(?:legally )?(?:authori[sz]ed|eligible|entitled) to work in canada(?: now(?: and| or)? in the future| now and in the future)? without (?:requiring |needing |the need for )?(?:any |employer |visa |company )*sponsorship(?:,? (?:either )?now (?:or|and) in the future)?\s*\?*\s*\*?$/i.test(label)) return 'workCanada';
    // Sponsorship for a Canadian posting that names no country means sponsorship in Canada.
    if (data.canada === true && !elsewhere.test(label) && !/\bH-?1B\b|\bcountry\b/i.test(label) &&
      /^(?:do|will) you (?:now (?:or )?|will you |in the future |or |currently )*(?:require|need) (?:immigration |visa |work |employment )?sponsorship(?: to work (?:at|for) (?!.*\b(?:and|or)\b)[a-z\d]+(?: [a-z\d]+){0,2})?$/.test(plain(label))) return 'sponsorship';
    // The remaining facts are not permission to answer a second question.
    if (/\b(?:and|permit\w*|visa\w*|authori[sz]\w*|eligib\w*|entitled|sponsor\w*|citizen\w*|immigration|legal\w*|right to work)\b/.test(phrase)) return '';
    const employment = phrase.replace(/^do you currently or have (?:you )?previously /,'have you previously ').replace(/ or any of our companies$/,'');
    if (/^(?:have you (?:previously|ever|formerly) (?:worked|been employed)|were you (?:previously|ever|formerly) employed|did you (?:previously|ever|formerly) work) (?:here|(?:at|for|by|with) .+)$/.test(employment) &&
      !/\b(?:or|competitor|government|public|agency|industry|remote|do|are|have|can|will|you)\b/.test(employment.slice(employment.indexOf('you ')+4))) return 'workedBefore';
    if (/^(?:do you (?:currently )?(?:reside|live)|are you (?:currently )?(?:based|located|living|residing)) in (?:(?:either )?(?:the )?canada(?: or (?:the )?(?:u\.?s\.?a?|united states))?|(?:the )?united states ?(?:or|\/) ?canada)\s*\?*$/i.test(label)) return 'livesCanada';
    if (/^how did you (?:first |initially |originally )?(?:hear|learn|find)\b|^where did you (?:first |initially |originally )?(?:hear|learn) about (?:this|the|our) (?:job|role|position|opportunity|opening)$/.test(phrase)) return 'source';
    if (/^are you (?:at least (?:18|eighteen)(?: years (?:old|of age))?|(?:18|eighteen)(?: years(?: old| of age)?)? or (?:older|over))$/.test(plain(label))) return 'adult';
    // No implicit currency, hourly/annual conversion or weeks-to-days conversion.
    // Explicit units must appear in the approved text before we can reuse it.
    const unit = text => text.replace(/^(?:annual|annually|yearly)$/,'year').replace(/^(hour|month)ly$/,'$1');
    const units = plain(facts.salary).split(' ').map(unit);
    const pay = phrase.replace(/^please share (?=your )/,'').replace(/^what's /,'what is ').replace(/ for (?:(?:this|the|your next) (?:role|position)|the role you are applying for)$/,'').replace(/\b(?:in |per )?(?:cad|usd|eur|gbp|hourly|annually|annual|yearly|monthly|hour|month|year)\b/g,
      text => units.includes(unit(text.split(' ').at(-1))) ? '' : text).replace(/\s+/g,' ').trim();
    if (!/[$€£]/.test(label) && /^(?:(?:what (?:is|are) )?(?:your )?(?:(?:expected|desired|target) (?:base )?(?:salary|pay|compensation)(?: range)?|(?:base )?(?:salary|pay|compensation) (?:(?:range )?expectations?|requirements?|target))|what (?:salary|pay|compensation) do you expect|what are you looking for as a (?:base )?salary|what would you expect to be paid in this role)$/.test(pay)) return 'salary';
    const notice = phrase.replace(/ (?:in )?(days?|weeks?|months?)$/, (text,unit) => plain(facts.start).split(' ').includes(unit) ? '' : text);
    if (/^(?:(?:what is )?(?:your )?(?:current )?notice period|when (?:can you|could you|are you available to|would you be available to) start(?: work)?|(?:if selected for (?:this|the) (?:job|role|position) )when would you be available to start|(?:(?:what|when) is )?(?:your )?earliest (?:available )?start date|available to start|(?:what is )?your availability to start(?: work)?|how much notice (?:would|do) you need to give(?: your current employer)?(?: before starting(?: in this role)?)?)$/.test(notice)) return 'start';
    return '';
  };
  const consent = label => /^(?:i (?:agree to|acknowledge|accept) (?:the )?(?:candidate |applicant )?privacy (?:policy|notice)|i (?:certify|confirm) (?:that )?(?:my answers|the information i provided) (?:are|is) (?:true and )?accurate)$/.test(plain(label));
  // Only this application. Keeping data for other jobs, sharing it or marketing is a different question.
  const dataConsent = label => /^by checking this box i (?:agree|consent) to allow (?!.*\b(?:partners?|affiliates?|third|share|sell|marketing|retain|future)\b)[^.]{1,120}? to store and process my data for the purpose of considering my eligibility regarding my current application for employment$/.test(plain(label));
  const choose = (options,answer) => {
    const wanted = plain(answer);
    const same = options.map((o,i) => [plain(o),i]);
    const exact = same.filter(([o]) => o === wanted);
    return exact.length === 1 ? exact[0][1] : -1;
  };
  // A French list says Oui and Non. A bilingual list can pair both names of a province.
  const same = (options,answer,key) => {
    const index = choose(options,answer);
    if (index >= 0) return index;
    const word = {yes:'Oui',no:'Non'}[plain(answer)];
    if (word && options.length === 2 && options.every(option => ['oui','non'].includes(plain(option)))) return choose(options,word);
    if (key !== 'province') return -1;
    const pairs = options.flatMap((option,i) => option.split(' / ').length === 2 && option.split(' / ').some(half => plain(half) === plain(answer)) ? [i] : []);
    return pairs.length === 1 ? pairs[0] : -1;
  };
  const actions = [], missing = [], used = new Set();
  let unread = false;
  const ask = field => missing.push({question:field.label || 'Unlabelled question',
    type:field.kind === 'file' ? 'file' : field.kind === 'checkbox' && field.options.length > 1 ? 'many' : field.options ? 'one' : field.kind === 'textarea' ? 'long' : 'text',
    ...(field.options && {options:field.options.slice(0,80)})});
  for (const field of fields) {
    const label = plain(field.label), exact = saved.get(label);
    const key = contact(field.label) ?? (label === 'nom' && fields.some(other => plain(other.label) === 'prénom') ? 'familyName' : undefined) ??
      (Object.hasOwn(named,field.name) && !label ? named[field.name] : '');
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
      /^(?:where are you (?:currently )?(?:located|based|living)|city country in which you are (?:currently )?(?:located|based|living)|(?:what|which|in what|in which) city(?: (?:and )?(?:country|province|state))? (?:are you|do you) (?:currently )?(?:located|based|living|live|reside)(?: in)?)$/.test(label);
    const wherePlace = where || (!key && exact === undefined && ['text','textarea','combo'].includes(field.kind) &&
      /^city (?:and )?(?:province|state|province state|state province) (?:and )?country$/.test(label) && person.city && person.province && person.country);
    let value = wherePlace ? person.location : typed ? person[key] : exact ?? (key ? person[key] : fact ? facts[fact] : undefined);
    if (fact==='salary' && value && (
      field.kind==='number' && ((field.minimum && Number(value)<Number(field.minimum)) || (field.maximum && Number(value)>Number(field.maximum))) ||
      field.options && !field.options.includes(value) ||
      /\d{2,}/.test(field.label)
    )) {
      // No nearest bracket, clipping or changing the saved expectation.
      // The owner must choose the exception for this posting.
      ask(field); if(field.kind==='combo') missing.at(-1).n=field.n;
      continue;
    }
    if (field.kind === 'checkbox' || field.kind === 'radio' || field.kind === 'buttons') {
      if (field.kind === 'checkbox' && field.options.length === 1 && value === undefined) {
        const option = plain(field.options[0]);
        if (field.required && ((facts.consent === true && consent(field.label)) || (facts.dataConsent === true && dataConsent(field.label))) &&
            (option===label || ['yes','i agree','i consent','i acknowledge','i accept'].includes(option))) value = field.options[0];
      }
      const list = (Array.isArray(value) ? value : value === undefined || value === '' ? [] : [value]).map(item => same(field.options,item,key));
      if (list.length && !list.includes(-1) && (field.kind === 'checkbox' || list.length === 1))
        actions.push({n:field.n,kind:field.kind === 'buttons' ? 'button' : 'choice',picks:[...new Set(list)]});
      // An employer's preselected answer is not the applicant's consent.
      else if (field.required || field.checked) ask(field);
      continue;
    }
    if (Array.isArray(value)) value = value.join(', ');
    if (typeof value !== 'string' || !value.trim() || (field.max && value.length > field.max) || (field.kind === 'number' && !/^\d+(?:\.\d+)?$/.test(value.trim()))) {
      if (field.required) ask(field.kind === 'combo' ? {...field,combo:true} : field);
      if (field.required && field.kind === 'combo') missing.at(-1).n = field.n;
      continue;
    }
    if (field.kind === 'select') {
      const index = same(field.options,value,key);
      if (index >= 0) actions.push({n:field.n,kind:'select',value:field.options[index]});
      else if (field.required) ask(field);
      continue;
    }
    actions.push({n:field.n,kind:field.kind === 'combo' ? wherePlace || ['location','city'].includes(key) ? 'place' : 'combo' : 'text',value:value.trim(),...(key === 'province' && {pair:true}),
      label:field.label,required:field.required,...(/\b(?:salary|compensation|pay|wages?|salaire)\b/i.test(label)&&{checkPay:true})});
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
