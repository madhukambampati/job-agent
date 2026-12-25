import { portalFor } from './portals.mjs';
import { directDestination } from './direct.mjs';
import { postingAllowsForm } from './posting.mjs';

// Transporting a packet is separate from permitting a generic contact scan.
// A shared ATS hostname does not identify the vacancy or the employer.
const offlineForm = (url,site) => site==='http://127.0.0.1:4173' && URL.canParse(url) &&
  /^(?:careers|hiring)\.example\.test$/.test(new URL(url).hostname);
export function queueAllowed(url,site) {
  return Boolean(directDestination(url) || offlineForm(url,site));
}
export function packAllowed(url,application,posting,site) {
  if (!application) return true;
  if (!url || !postingAllowsForm(url,application,posting)) return false;
  if (offlineForm(url,site)) return true;
  const portal = portalFor(url);
  if (!portal?.job) return false;
  if (portal.fixture) return application.source === new URL(url).origin &&
    (!posting || vacancy(posting)===vacancy(url));
  return Boolean(posting && directDestination(posting)?.form);
}

// A user can approve at most three retries after the initial attempt. Never
// automatically replay an interrupted write, even if no receipt was observed.
export const retryLimit = 3;
const messages = {
  failed:{
    changed:'The form changed before any field was written. Review the new form before retrying.',
    unsupported:'This form needs manual entry.',
    attachment:'A document could not be attached. Check the file on the employer page.',
    incomplete:'The form rejected one or more fields. Finish them on the employer page.',
    interrupted:'Fill interrupted. Check the employer page before taking another action.',
    stopped:'You stopped the review without submitting.',
  },
  verification:{
    login:'Sign in on the employer site.',
    mfa:'Enter the verification code on the employer site.',
    captcha:'Complete the human check on the employer site.',
  },
  filled:{
    review:'Fields filled. Check them before you submit on the employer site.',
    manual:'Fields filled. Finish the remaining questions on the employer site.',
  },
};
export function progressText(progress) {
  const {status,reason} = progress ?? {};
  return typeof status==='string' && typeof reason==='string' && Object.hasOwn(messages,status) && Object.hasOwn(messages[status],reason) ? messages[status][reason] : '';
}

// The portal, tenant and vacancy identify the same application across board
// aliases, tracking links and fresh AspirantsForYou packet IDs. No query or fragment.
export function vacancy(url) {
  if (!url || !URL.canParse(url)) return '';
  const current = portalFor(url);
  const form = current?.job ? url : directDestination(url)?.form;
  const portal = current?.job ? current : form && portalFor(form);
  if (!portal?.job) return '';
  const {pathname,hostname} = new URL(form);
  return [portal.name,portal.fixture ? hostname : 'live',pathname.split('/')[1].toLowerCase(),portal.job.toLowerCase()].join('|');
}

export function retryCount(history, url) {
  const key = vacancy(url);
  return key ? history.filter(entry => vacancy(entry.employerPath) === key).length : 0;
}

export function progressFor(url, status, reason) {
  const portal = url && portalFor(url)?.name;
  return portal && progressText({status,reason}) ? {portal,status,reason,at:new Date().toISOString()} : null;
}

// Archive only an interrupted/cancelled review, dropping its drafts and
// answers. A successful or unresolved review remains in the guarded queue.
export function archivedAttempt(record,reason) {
  const {id,title,company,jobId,url,employerPath} = record;
  return {id,title,company,jobId,url,employerPath,progress:progressFor(employerPath,'failed',reason)};
}

// A sparse, explicit transfer to the known Tracker page. Never pass through a
// raw object, free-form reason, document data or form labels supplied by a site.
export function progressReceipt(row) {
  if (!row?.jobId || !row.url || !progressText(row.progress)) return null;
  const {jobId,title,company,url} = row;
  const {portal,status,reason,at} = row.progress;
  const approved = directDestination(url);
  if (!approved || approved.provider.toLowerCase() !== portal ||
      ![jobId,title,company,at].every(value => typeof value==='string' && value.trim() && value.length<=240) ||
      !Number.isFinite(Date.parse(at)) || new Date(at).toISOString()!==at) return null;
  return JSON.stringify({kind:'careerkit-extension-progress',version:1,jobId,title,company,url,status,reason,at,portal});
}

// Isolated-world UI only. The page receives no identity, answer, resume text,
// extension capability or submission action. A page cannot approve a fill via
// this notice. It disappears when the user dismisses it or leaves this step.
export function reviewOverlay(expected,filled,total,remaining) {
  if (window !== window.top || location.href !== expected || !filled || !document.body) return false;
  const form = globalThis[Symbol.for('careerkit.filledForm')];
  if (!(form instanceof HTMLFormElement) || !form.isConnected) return false;
  const key = Symbol.for('careerkit.reviewOverlay');
  globalThis[key]?.();
  const host = document.createElement('aside');
  host.id = 'careerkit-review-summary';
  host.setAttribute('aria-label','AspirantsForYou application review');
  host.style.cssText = 'all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483646;width:min(300px,calc(100vw - 24px));pointer-events:auto';
  const shadow = host.attachShadow({mode:'closed'});
  const card = document.createElement('div');
  card.style.cssText = 'background:#103d33;color:#fff;border-radius:14px;padding:16px;box-shadow:0 4px 24px #1234;font:15px/1.45 system-ui,sans-serif';
  const title = document.createElement('strong');
  title.textContent = 'AspirantsForYou · Review before submitting';
  const text = document.createElement('p');
  text.setAttribute('role','status');
  text.style.cssText = 'margin:8px 0 12px';
  text.textContent = filled + ' of ' + total + ' selected fields filled. ' +
    (remaining ? remaining + ' to check manually. ' : '') +
    'Review your answers and files. Submit here only if you approve. Reopen AspirantsForYou to record the result.';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Dismiss';
  close.style.cssText = 'pointer-events:auto;background:#fff;color:#103d33;border:0;border-radius:7px;cursor:pointer;font:600 14px system-ui;padding:8px 14px';
  const remove = () => {
    host.remove();
    form.removeEventListener('submit',remove,true);
    window.removeEventListener('pagehide',remove);
    delete globalThis[key];
  };
  close.addEventListener('click',event => { if (event.isTrusted) remove(); });
  card.append(title,text,close);
  shadow.append(card);
  document.body.append(host);
  // Never cover an applicant's field or consent button. Try the opposite
  // corner, then fall back to an inline reminder on crowded viewports.
  const controls = [...form.querySelectorAll('input,select,textarea,button,a,label')].slice(0,500);
  const overlaps = () => {
    const panel = host.getBoundingClientRect();
    return controls.some(control => {
      const rect = control.getBoundingClientRect();
      return rect.width && rect.height && panel.left<rect.right && panel.right>rect.left &&
        panel.top<rect.bottom && panel.bottom>rect.top;
    });
  };
  if (overlaps()) {
    host.style.right = 'auto';
    host.style.left = '12px';
    if (overlaps()) {
      host.style.cssText = 'all:initial;display:block;max-width:500px;margin:12px auto';
      form.before(host);
    }
  }
  globalThis[key] = remove;
  form.addEventListener('submit',remove,true);
  window.addEventListener('pagehide',remove);
  return true;
}
