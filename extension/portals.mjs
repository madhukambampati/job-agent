import { pinpointHost } from './pinpoint.mjs';

// This is a form vocabulary, not permission. Every destination must still pass
// exact-origin consent, activeTab, document and field-level review checks.
const providers = [
  {
    name:'greenhouse', hosts:['boards.greenhouse.io','boards.eu.greenhouse.io','job-boards.greenhouse.io','job-boards.eu.greenhouse.io'],
    path:/^\/[\w-]+\/jobs\/(\d+)\/?$/, marker:'#confirmation',
    aliases:{ first_name:'givenName',last_name:'familyName',email:'email',phone:'tel',resume:'resume',cover_letter:'letter' },
  },
  {
    name:'lever', hosts:['jobs.lever.co','jobs.eu.lever.co'], path:/^\/[\w-]+\/([\w-]+)\/apply\/?$/, marker:'.application-success',
    aliases:{ name:'name',email:'email',phone:'tel',location:'city',resume:'resume','urls[linkedin]':'linkedin','urls[github]':'github','urls[portfolio]':'portfolio' },
  },
  {
    name:'ashby', hosts:['jobs.ashbyhq.com'], path:/^\/[\w-]+(?:[.][\w-]+)*\/([\w-]+)\/application\/?$/, marker:'[data-testid="application-success"]',
    aliases:{ _systemfield_name:'name',_systemfield_email:'email',_systemfield_phone:'tel',_systemfield_location:'city',_systemfield_resume:'resume',_systemfield_coverletter:'letter' },
  },
  // These three are offline adapter contracts only. No live tenant is
  // registered. Accounts, credentials and multi-step portals stay manual.
  {
    name:'workday', hosts:[], path:/^\/fixture\/job\/[\w-]+\/[\w-]+_(\d+)\/apply$/, marker:'[data-automation-id="applicationSubmitted"]',
    aliases:{ legalnamesection_firstname:'givenName',legalnamesection_lastname:'familyName',emailaddress:'email',phone_number:'tel',addresssection_city:'city',addresssection_country:'country',resumeupload:'resume',coverletterupload:'letter' },
  },
  {
    name:'smartrecruiters', hosts:[], path:/^\/fixture\/(\d+)-[\w-]+\/apply$/, marker:'[data-test="application-received"]',
    aliases:{ firstname:'givenName',lastname:'familyName',phonenumber:'tel',email:'email',resumefile:'resume',coverletterfile:'letter',linkedinurl:'linkedin' },
  },
  {
    name:'icims', hosts:[], path:/^\/fixture\/jobs\/(\d+)\/[\w-]+\/apply$/, marker:'#icims-application-received',
    aliases:{ person_firstname:'givenName',person_lastname:'familyName',person_email:'email',person_phone:'tel',person_city:'city',person_country:'country',person_resume:'resume',person_coverletter:'letter' },
  },
];
// Do not fall back to generic origin consent on a shared or manual-only ATS.
export const knownAtsHost = hostname => pinpointHost(hostname) ||
  /(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|myworkdaysite\.com|smartrecruiters\.com|icims\.com)\.?$/i.test(hostname);

export function portalFor(url) {
  if (typeof url!=='string' || !URL.canParse(url)) return {unsupported:true};
  const location = new URL(url);
  const entry = providers.find(({name,hosts}) => hosts.includes(location.hostname) || location.hostname === name + '.careerkit.test');
  if (!entry) {
    if (knownAtsHost(location.hostname)) return {unsupported:true};
    return null;
  }
  const { name,path,marker,aliases } = entry;
  const job = location.pathname.match(path)?.[1];
  if (!job || url.split(/[?#]/,1)[0]!==location.origin+location.pathname ||
      /^\/(?:apply|application)\//i.test(location.pathname) ||
      /\/(?:account|candidate|login|log-in|signin|sign-in|register|signup|profile|password|user|verify|auth|oauth|sso)(?:\/|$)/i.test(location.pathname) ||
      [...location.searchParams.keys()].some(key=>!/^(?:utm_(?:source|medium|campaign|content|term)|ref|source|gh_src|gh_jid|t)$/i.test(key)) ||
      location.searchParams.getAll('gh_jid').some(id=>name!=='greenhouse' || id!==job) ||
      location.protocol !== 'https:' || location.port || location.username || location.password) return { unsupported:true };
  return { name,job,marker,aliases,fixture:location.hostname === name + '.careerkit.test' };
}

// Runs only in the same isolated world and document as the approved fill.
// A receipt must be new, visible, job-bound, and follow a native form submit.
// Ordinary navigation loses this state and must be verified by the applicant.
export function receiptProbe(mode, url, id, portal) {
  if (window !== window.top || location.href !== url || !portal?.job || !id) return false;
  const { marker } = portal;
  // A passive anti-abuse badge is present on ordinary ATS pages before any
  // challenge appears. Leave it alone. Stop for a rendered challenge, and for
  // a widget whose state cannot be established.
  const challenged = () => {
    const shown = el => {
      const box=el.getBoundingClientRect();
      return box.width>1 && box.height>1 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
    };
    return [...document.querySelectorAll('input[name*="captcha" i]')].some(el => {
      if (el.closest('.grecaptcha-badge')) return false;
      if (el instanceof HTMLInputElement) return el.type!=='hidden';
      if (el instanceof HTMLIFrameElement) return shown(el);
      const frames=[...el.querySelectorAll('iframe')];
      return frames.length ? frames.some(shown) : el.dataset.size!=='invisible';
    });
  };
  const blocked = () => location.href !== url || challenged() ||
    document.querySelector('input[type=password],input[autocomplete~="one-time-code" i],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="signin" i],form[action*="sign-in" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile,[role=alert]:not([hidden]),[aria-invalid=true]');
  const sameJob = value => {
    try {
      const target=new URL(value,location.href);
      return !target.username && !target.password && target.origin===location.origin &&
        target.pathname.replace(/\/$/,'')===location.pathname.replace(/\/$/,'') &&
        (!target.search || target.search===location.search);
    } catch { return false; }
  };
  if (!marker || blocked()) return false;
  const key = Symbol.for('careerkit.review');
  if (mode === 'arm') {
    const form = globalThis[Symbol.for('careerkit.filledForm')];
    if (!(form instanceof HTMLFormElement) || !form.isConnected || document.querySelector(marker)) return false;
    const state = { id, url, form, expires:Date.now()+30*60_000, submitted:false };
    globalThis[key] = state;
    // requestSubmit() can produce a trusted submit event without a user
    // gesture. Require a recent trusted activation of this exact submitter.
    const activation = event => {
      const button = event.target.closest('button,input[type=submit]');
      if (event.isTrusted && button?.form === form && button.type === 'submit') {
        state.button = button;
        state.activated = Date.now();
      }
    };
    form.addEventListener('click', activation, true);
    window.addEventListener('submit', event => {
      form.removeEventListener('click', activation, true);
      if (!state.simulating && (!event.submitter || event.submitter !== state.button || Date.now() - state.activated > 2000)) return;
      if (event.target !== form || !event.isTrusted || globalThis[key] !== state || blocked() || document.querySelector(marker) ||
          state.expires <= Date.now() || !sameJob(Object.getOwnPropertyDescriptor(HTMLFormElement.prototype,'action').get.call(form)) ||
          (event.submitter?.hasAttribute('formaction') && !sameJob(event.submitter.formAction))) return;
      state.submitted = true;
    }, { capture:true, once:true });
    return true;
  }
  const state = globalThis[key];
  if (!state || state.id !== id || state.url !== url || state.expires <= Date.now()) return false;
  // A trusted submit event by itself warrants a warning against replay,
  // never a success receipt. Keep checking in this same document only.
  if (mode === 'attempted') return state.submitted === true;
  if (mode === 'check') {
    if (!state.submitted || state.form.isConnected || document.querySelectorAll(marker).length !== 1) return false;
    const receipt = document.querySelector(marker);
    return receipt.dataset.jobId === portal.job && !receipt.closest('[aria-hidden="true"],[hidden],[inert]') &&
      receipt.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && receipt.getClientRects().length > 0 &&
      /^(?:thank you for applying|application (?:submitted|received)|we (?:have )?received your application)[.!]?$/i.test(receipt.innerText.trim());
  }
  // Offline fixture simulation only. The caller requires explicit local opt-in,
  // a loopback QA build, a recorded attempt and a fully approved form. Never
  // send a request: cancel the synthetic fixture's native navigation as well.
  if (mode !== 'simulate' || state.submitted || !portal.fixture || location.origin !== 'https://' + portal.name + '.careerkit.test' ||
      !/^\/fixture\//.test(location.pathname) || location.search || location.hash) return false;
  const form = state.form;
  const buttons = form.querySelectorAll('button[type=submit]');
  if (!form.isConnected || form.dataset.fixture !== portal.job || document.forms.length !== 1 ||
      buttons.length !== 1 || buttons[0].disabled || !buttons[0].checkVisibility() || !form.checkValidity() ||
      form.hasAttribute('action') || document.querySelector('[formaction],iframe,[contenteditable]') ||
      !globalThis[Symbol.for('careerkit.unchanged')]?.()) return false;
  window.addEventListener('submit', event => event.preventDefault(), { once:true, capture:true });
  state.simulating = true;
  try { HTMLFormElement.prototype.requestSubmit.call(form, buttons[0]); }
  finally { state.simulating = false; }
  return state.submitted;
}
