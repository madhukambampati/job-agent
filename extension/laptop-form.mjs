// Runs inside an employer page in the owner's own Chrome. Each function is
// injected on its own, so it must stay self-contained. None of them presses
// Submit except pressSubmit, and none of them touches a human check.

// Fills the answers decideAnswers chose. Returns questions it could not settle.
export async function fillForm(actions, file, provider) {
  const plain = value => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
  const wait = ms => new Promise(done => setTimeout(done,ms));
  const control = n => document.querySelector('[data-afy="' + n + '"]');
  const tell = (el,...names) => { for (const name of names) el.dispatchEvent(new Event(name,{bubbles:true})); };
  const write = (el,value) => {
    const type = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(type.prototype,'value').set.call(el,value);
  };
  const shown = el => Boolean(el?.getClientRects().length && el.checkVisibility({checkVisibilityCSS:true}));
  const late = [];
  let filled = 0;
  for (const action of actions) {
    if (action.kind === 'file') {
      const el = control(action.n);
      if (!el || !file) return {state:'attachment'};
      const bytes = Uint8Array.from(atob(file.bytes),letter => letter.charCodeAt(0)), transfer = new DataTransfer();
      transfer.items.add(new File([bytes],file.name,{type:file.type}));
      el.files = transfer.files;
      if (el.files[0]?.size !== bytes.length) return {state:'attachment'};
      tell(el,'input','change');
      if (provider === 'lever') {
        // Lever reads the resume and rewrites other fields, so wait for it to end.
        const until = Date.now() + 20000, seen = name => shown(document.querySelector(name));
        await wait(600);
        while (Date.now() < until && seen('.resume-upload-working')) await wait(300);
        if (seen('.resume-upload-working') || seen('.resume-upload-oversize')) return {state:'attachment'};
        await wait(800);
      }
      filled++;
      continue;
    }
    if (action.kind === 'choice' || action.kind === 'button') {
      for (const pick of action.picks) {
        const box = document.querySelector('[data-afy-option="' + action.n + '-' + pick + '"]');
        if (!box) return {state:'changed'};
        if (action.kind === 'button' || !box.checked) box.click();
        if (action.kind === 'choice' && !box.checked) return {state:'changed'};
      }
      filled++;
      continue;
    }
    const el = control(action.n);
    if (!el) return {state:'changed'};
    if (action.kind === 'select') {
      const option = [...el.options].find(item => !item.disabled && plain(item.label) === plain(action.value));
      if (!option) return {state:'changed'};
      write(el,option.value); tell(el,'input','change'); filled++;
      continue;
    }
    if (action.kind === 'text') {
      el.focus({preventScroll:true}); write(el,action.value); tell(el,'input','change','blur');
      if (action.checkPay && el.value.trim()!==action.value) return {state:'invalid'};
      if (!plain(el.value)) late.push({question:action.label,type:'text'}); else filled++;
      continue;
    }
    if (action.kind === 'place' && provider === 'lever') {
      // The employer's own list decides. A typed place without a pick is not saved.
      const words = plain(action.value).split(' ').filter(word => word.length > 1), city = action.value.split(',')[0].trim();
      const list = el.closest('.application-field')?.querySelector('.dropdown-results');
      el.focus({preventScroll:true}); write(el,city); tell(el,'input','keyup');
      let pick = null;
      for (let i = 0; i < 20 && !pick; i++) {
        await wait(300);
        const rows = [...list?.children ?? []].filter(shown);
        pick = rows.find(row => plain(row.textContent).startsWith(plain(city)) && words.every(word => plain(row.textContent).split(' ').includes(word)));
      }
      if (pick) {
        pick.dispatchEvent(new MouseEvent('mousedown',{bubbles:true})); pick.click(); await wait(200);
      } else write(el,'');
      if (el.value) filled++; else if (action.required) late.push({question:action.label,type:'text'});
      continue;
    }
    if (action.required && !action.optional) late.push({question:action.label || 'Unlabelled question',type:'text'});
  }
  return late.length ? {state:'questions',questions:late,filled} : {state:'ready',filled};
}

// Lever only, once per job, after the attempt is recorded.
export function pressSubmit() {
  const buttons = document.querySelectorAll('#application-form #btn-submit'), form = document.querySelector('#application-form');
  if (buttons.length !== 1 || !form || buttons[0].disabled || !buttons[0].getClientRects().length) return 'changed';
  if (!form.checkValidity()) return 'invalid';
  buttons[0].click();
  return 'pressed';
}

// The visible step of a Workday application. Sign-in, disclosures and the
// final review have no fillable step.
export function workdayStep() {
  if ([...document.querySelectorAll('input[type=password]')].some(el => el.getClientRects().length)) return '';
  if (document.querySelector('[data-automation-id="applicationSubmitted"]')) return 'submitted';
  const active = document.querySelectorAll('[data-automation-id="progressBarActiveStep"],[data-automation-id="progressBar"] [aria-current="step"]');
  const step = active.length === 1 ? active[0].textContent.toLowerCase().replace(/current step\s*\d*\s*(?:of\s*\d+)?/,'').replace(/\s+/g,' ').trim() : '';
  return /^(?:my information|my experience|application questions(?: \d+ of \d+)?)$/.test(step) ? step : '';
}

// Tells the extension when a Workday step appears. It sends no page content.
export function watchWorkday() {
  const key = Symbol.for('afy.workday');
  if (globalThis[key]) return;
  let timer = 0;
  const say = () => { clearTimeout(timer); timer = setTimeout(() => { try { chrome.runtime.sendMessage({kind:'laptop-step'}).catch(() => {}); } catch { observer.disconnect(); } },900); };
  const observer = new MutationObserver(say);
  observer.observe(document.documentElement,{childList:true,subtree:true});
  globalThis[key] = true;
  say();
}
