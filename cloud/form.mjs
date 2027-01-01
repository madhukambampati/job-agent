import {scanForm,decideAnswers,interruption} from '../extension/form-reader.mjs';

export {scanForm,decideAnswers,interruption};
// These functions are serialized into a Browser Run script. Each one must stay
// self-contained: no imports and no references to other names in this module.

// Browser Run can resume on a different document. Only the validated posting
// can accept data, and only its own receipt can confirm a submission.
export function postingPage(value, {url,provider}) {
  const now = new URL(value), want = new URL(url);
  if (now.origin !== want.origin || now.username || now.password) return '';
  const path = now.pathname.replace(/\/$/,''), form = want.pathname.replace(/\/$/,'');
  if (provider === 'ashby') {
    const job = form.replace(/\/application$/,'');
    for(const key of ['jobId','job_id']) if(now.searchParams.getAll(key).some(value=>value!==job.split('/').at(-1))) return '';
    if (path === form) return 'form';
    return [job,job+'/success',form+'/success',form+'/confirmation'].includes(path) ? 'receipt' : '';
  }
  if (provider !== 'greenhouse') return '';
  const embed = form === '/embed/job_app';
  const board = embed ? want.searchParams.get('for') : form.split('/')[1];
  const id = embed ? want.searchParams.get('token') : form.split('/')[3];
  for (const [key,expected] of [['for',board],['token',id],['gh_jid',id]]) {
    const values = now.searchParams.getAll(key);
    if (values.length > 1 || (values.length && values[0] !== expected)) return '';
  }
  if (path === '/'+board+'/jobs/'+id+'/confirmation') return 'receipt';
  if (embed && (!now.searchParams.has('for') || !now.searchParams.has('token'))) return '';
  return path === form ? 'form' : path === form+'/confirmation' ? 'receipt' : '';
}

// The owner selected these exact documents for one job. An attachment, a
// writing sample and a cover letter are not interchangeable. Refuse ambiguous
// labels, two possible destinations, unavailable formats and silent truncation.
// "held" names the files a form already took and replaced with their file name.
export function reviewedPlan(fields, data, decideAnswers, held = {}) {
  const clean = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/ (?:optional|required)$/,'');
  const accepts = (field,file) => file && (!field.accept || field.accept.toLowerCase().split(',').some(value =>
    [file.type,'.' + file.name.split('.').at(-1).toLowerCase(),'*/*','application/*'].includes(value.trim())));
  const stop = {attachment:true};
  let resume, letter;
  for (const field of fields) {
    const label = clean(field.label);
    const namedResume = /^(?:_systemfield_)?resume$/i.test(field.name);
    const namedLetter = /^(?:_systemfield_)?cover[_-]?letter(?:[_-]?(?:file|text))?$/i.test(field.name);
    const resumeLabel = /^(?:(?:attach|upload) )?(?:your )?(?:resume|résumé|cv|resume cv|curriculum vit(?:ae|æ))$/.test(label);
    const letterLabel = /^(?:(?:attach|upload|paste) )?(?:your )?(?:cover letter|covering letter|lettre de motivation)(?: text| file)?$/.test(label);
    const generic = !label || ['attach','upload','choose file'].includes(label);
    if (field.kind === 'file' && (namedResume || resumeLabel)) {
      if (resume || namedLetter || (!generic && !resumeLabel) || !accepts(field,data.resume)) return stop;
      resume = field;
    } else if (namedLetter || letterLabel) {
      if (letter || namedResume || (!generic && !letterLabel)) return stop;
      letter = field;
    }
  }
  if (!!resume === !!held.resume || (letter && held.cover)) return stop;
  // Keep letter destinations out of the answer bank, including older saved
  // answers with the same label. A missing required letter needs another review.
  const plan = decideAnswers(fields.filter(field => field !== letter).map(field =>
    field === resume ? {...field,label:'Resume'} : field),data);
  if (!data.cover && !data.coverText) return letter?.required ? stop : plan;
  if (plan.actions.find(action => action.kind === 'file')?.n !== resume?.n) return stop;
  if (held.cover) return plan;
  if (!letter) return stop;
  if (letter.kind === 'file' && accepts(letter,data.cover)) plan.actions.push({kind:'file',n:letter.n,cover:true});
  else if (['text','textarea'].includes(letter.kind) && data.coverText &&
      !(letter.kind === 'text' && /[\r\n]/.test(data.coverText)) &&
      (!letter.max || data.coverText.length <= letter.max)) {
    plan.actions.push({kind:'text',n:letter.n,cover:true,value:data.coverText,label:letter.label});
  } else return stop;
  return plan;
}

// Compare the prepared form with the resumed session without copying personal
// values into the second script or persisting them in the job record.
export async function formStamp() {
  const root = document.querySelector('[data-afy]')?.closest('form,.ashby-application-form-container');
  if (!root) return '';
  const controls = [...root.querySelectorAll('input:not([type=hidden]),textarea,select,[data-afy-option]')];
  if (!controls.length || controls.length > 500) return '';
  const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',value))]
    .map(byte => byte.toString(16).padStart(2,'0')).join('');
  // Greenhouse shows a chosen file by name, without its input.
  const fields = [[...root.querySelectorAll('.file-upload__filename')].map(node => [node.closest('[role=group]')?.getAttribute('aria-labelledby'),node.innerText])];
  let uploads = 0;
  for (const el of controls) {
    const entry = [el.type,el.name,el.id,el.disabled,el.required];
    fields.push(entry);
    // Detect added fields but do not read unrelated controls or credentials.
    if (!el.matches('[data-afy],[data-afy-option]') || el.type === 'password' || el.autocomplete === 'one-time-code') continue;
    entry.push(el.checked,el.getAttribute('aria-checked'),el.getAttribute('aria-pressed'),
      el.getAttribute('aria-label'),[...el.labels ?? []].map(node => node.innerText),el.value);
    for (const file of el.files ?? []) {
      if (++uploads > 2 || file.size > 1_000_000) return '';
      entry.push(file.name,file.type,await digest(await file.arrayBuffer()));
    }
  }
  return digest(new TextEncoder().encode(JSON.stringify(fields)));
}

// First run. Opens the form and fills it. It never presses Submit.
export async function prepareForm(page, data, {scanForm,decideAnswers,interruption,postingPage,reviewedPlan,formStamp}) {
  const plain = value => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
  page.setDefaultTimeout(8000);
  const response = await page.goto(data.url,{waitUntil:'domcontentloaded',timeout:20000});
  if (!response || response.status() >= 400) return {state:response?.status() === 404 ? 'closed' : 'unavailable'};
  const samePage = () => postingPage(page.url(),data) === 'form';
  try { await page.locator('input[type=file]').first().waitFor({state:'attached',timeout:12000}); }
  catch { return {state:samePage() ? 'unavailable' : 'closed'}; }
  await page.waitForTimeout(1000);
  if (!samePage()) return {state:'closed'};
  const stopped = await page.evaluate(interruption);
  if (stopped) return {state:stopped};
  const control = n => page.locator('[data-afy="' + n + '"]');
  const read = async () => {
    const scan = await page.evaluate(scanForm,data.provider);
    if (scan.error) return null;
    if (data.reviewedDocuments) {
      // An input's form attribute and a button's formaction can override its
      // surrounding form. Check before uploading, including after a re-render.
      const actions = await page.evaluate(() => {
        const root = document.querySelector('[data-afy]')?.closest('form,.ashby-application-form-container');
        if (!root) return [];
        const targets = new Set();
        for (const el of root.querySelectorAll('[data-afy],[data-afy-option],button[type=submit],.ashby-application-form-submit-button')) {
          if (el.form !== el.closest('form')) return [];
          targets.add(el.form?.action || location.href);
          if (el.hasAttribute('formaction')) targets.add(el.formAction);
        }
        return [...targets];
      });
      if (!actions.length || actions.some(action => !action || postingPage(action,data) !== 'form')) return null;
    }
    return scan.fields;
  };
  let fields = await read();
  if (!fields) return {state:'unavailable'};
  const held = {};
  const makePlan = fields => data.reviewedDocuments ? reviewedPlan(fields,data,decideAnswers,held) : decideAnswers(fields,data);
  let plan = makePlan(fields);
  const menu = page.locator('[role=option]:visible');
  // Show the applicant the choices a closed menu offers.
  const describe = async items => {
    for (const item of items) {
      if (item.n === undefined) continue;
      try {
        await control(item.n).click({timeout:3000}); await menu.first().waitFor({timeout:2500});
        item.options = (await menu.allTextContents()).map(value => value.trim()).filter(Boolean).slice(0,80); item.type = 'one';
      } catch { /* A search box has no choices until text is typed. */ }
      await page.keyboard.press('Escape'); delete item.n;
    }
    return {state:'questions',questions:items.slice(0,40)};
  };
  const name = (await page.title()).replace(/^Job Application for\s+/i,'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().slice(0,200);
  if (plan.attachment) return {state:'attachment',name};
  if (plan.manual) return {state:'manual',name};
  if (plan.missing.length) return {...await describe(plan.missing),name};
  // Upload first. Some portals rewrite other fields from the parsed resume.
  if (!plan.actions.some(action => action.kind === 'file')) return {state:'unavailable'};
  let failed = false;
  const watch = request => { if (/ApiCreateFileUploadHandle|ApiSetFormValueToFile|amazonaws\.com/.test(request.url())) failed = true; };
  page.on('requestfailed',watch);
  page.on('response',reply => { if (reply.status() >= 400) watch(reply.request()); });
  const fileActions = plan => plan.actions.filter(action => action.kind === 'file');
  const kindOf = action => action.cover ? 'cover' : 'resume';
  const sent = [];
  // Greenhouse removes the input once a file is chosen and shows only its name.
  const shows = (group,name) => page.evaluate(({group,name}) => {
    const boxes = [...document.querySelectorAll('form [role=group]')].filter(el => el.getAttribute('aria-labelledby') === group);
    const names = boxes[0]?.querySelectorAll('.file-upload__filename p') ?? [];
    return boxes.length === 1 && names.length === 1 && names[0].getClientRects().length > 0 &&
      names[0].innerText.trim() === name && !boxes[0].querySelector('input[type=file]');
  },{group,name});
  for (let upload; (upload = fileActions(plan).find(action => !sent.includes(kindOf(action))));) {
    const kind = kindOf(upload), file = data[kind];
    if (!samePage()) return {state:'changed'};
    const before = JSON.stringify(fileActions(plan).filter(action => action !== upload).map(kindOf));
    const group = await control(upload.n).evaluate(el => el.closest('[role=group]')?.getAttribute('aria-labelledby') ?? '');
    await control(upload.n).setInputFiles({name:file.name,mimeType:file.type,buffer:Buffer.from(file.bytes,'base64')});
    try { await page.waitForFunction(name => document.body.innerText.includes(name),file.name,{timeout:20000}); }
    catch { return {state:'attachment'}; }
    await page.waitForTimeout(2500);
    if (failed) return {state:'attachment'};
    if (!samePage()) return {state:'changed'};
    const stopped = await page.evaluate(interruption);
    if (stopped) return {state:stopped};
    sent.push(kind);
    if (!await control(upload.n).count()) {
      if (!group || !await shows(group,file.name)) return {state:'attachment'};
      held[kind] = group;
    }
    fields = await read();
    if (!fields) return {state:'unavailable'};
    plan = makePlan(fields);
    if (plan.attachment) return {state:'attachment'};
    if (plan.manual) return {state:'manual',name};
    if (plan.missing.length) return describe(plan.missing);
    if (data.reviewedDocuments && JSON.stringify(fileActions(plan).map(kindOf).filter(other => other !== kind)) !== before) return {state:'changed'};
  }
  // What the page shows for each answer, kept under the field's own identity.
  const answered = new Map();
  const fill = async (actions,names) => {
    const late = [];
    for (const action of actions) {
      if (action.kind === 'file') continue;
      if (!samePage()) return {state:'changed'};
      const target = control(action.n);
      if (action.kind === 'text') {
        await target.fill(action.value);
        if (!plain(await target.inputValue()) ) late.push({question:action.label,type:'text'});
      } else if (action.kind === 'select') await target.selectOption({label:action.value}).catch(() => target.selectOption(action.value));
      else if (action.kind === 'button') await page.locator('[data-afy-option="' + action.n + '-' + action.picks[0] + '"]').click().then(() => answered.set(names.get(action.n),fields.find(field => field.n === action.n).options[action.picks[0]]));
      else if (action.kind === 'choice') {
        for (const pick of action.picks) {
          const box = page.locator('[data-afy-option="' + action.n + '-' + pick + '"]');
          if (!await box.isChecked()) await box.check({force:true});
          if (!await box.isChecked()) return {state:'changed'};
        }
      } else {
        const wanted = plain(action.value);
        await target.click();
        const search = action.kind === 'place' || action.kind === 'dial' ? action.value.split(',')[0].trim() : action.value.slice(0,60);
        await target.pressSequentially(search,{delay:20});
        const options = menu;
        let pick = -1, found = [];
        try {
          await options.first().waitFor({timeout:5000}); await page.waitForTimeout(700);
          found = (await options.allTextContents()).map(value => value.trim());
          const words = wanted.split(' ').filter(word => word.length > 1);
          const matching = found.map((value,i) => [plain(value),i]).filter(([value,i]) =>
            action.kind === 'place' ? value.startsWith(plain(search)) && words.every(word => value.split(' ').includes(word))
            : action.kind === 'dial' ? value.replace(/[\d+ ]+$/,'').trim() === wanted
            : value === wanted || (action.pair && found[i].split(' / ').length === 2 && found[i].split(' / ').some(half => plain(half) === wanted)));
          if (action.kind === 'place' ? matching.length : matching.length === 1) pick = matching[0][1];
        } catch { /* No menu opened. */ }
        if (pick < 0) {
          await page.keyboard.press('Escape');
          if (action.required && !action.optional) late.push({question:action.label,type:found.length ? 'one' : 'text',...(found.length && {options:found.slice(0,80)})});
          else await target.fill('').catch(() => {});
          continue;
        }
        await options.nth(pick).click();
        answered.set(names.get(action.n),found[pick]);
      }
    }
    if (late.length) return {state:'questions',questions:late};
    // A portal may coerce a numeric field on blur. Never proceed with an
    // employer-modified expectation, even if the field is non-empty.
    for (const action of actions) if (action.checkPay && action.kind==='text') {
      const input=control(action.n);
      await input.blur();
      if ((await input.inputValue()).trim()!==action.value) return {state:'invalid'};
    }
    return null;
  };
  // An answer can reveal another question. Read the form again after each pass
  // and fill only what is new, so a reply to a hidden question can be used.
  const identify = fields => {
    const seen = {};
    return new Map(fields.map(({n,kind,label,name}) => {
      const key = JSON.stringify([kind,label,name]);
      seen[key] = (seen[key] ?? 0) + 1;
      return [n,key + seen[key]];
    }));
  };
  const signature = (action,names) => JSON.stringify([names.get(action.n),action.kind,action.value,action.picks,action.cover]);
  const done = new Set();
  for (let pass = 0, todo = plan.actions;; pass++) {
    if (pass === 4) return {state:'manual',name};
    let names = identify(fields);
    const stopped = await fill(todo,names);
    if (stopped) return {...stopped,name};
    for (const action of todo) done.add(signature(action,names));
    const reason = await page.evaluate(interruption);
    if (reason) return {state:reason};
    // Some forms react only when the last field is left.
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.waitForTimeout(400);
    const current = samePage() && await read();
    if (!current) return {state:'changed'};
    const next = makePlan(current);
    if (next.attachment || failed) return {state:'attachment'};
    if (next.manual) return {state:'manual',name};
    if (next.missing.length) return {...await describe(next.missing),name};
    names = identify(current);
    const now = new Set(next.actions.map(action => signature(action,names)));
    // A reviewed form may gain a question. It may not lose or change an answer.
    if (data.reviewedDocuments && [...done].some(item => !now.has(item))) return {state:'changed'};
    todo = next.actions.filter(action => action.kind !== 'file' && !done.has(signature(action,names)));
    fields = current; plan = next;
    if (!todo.length) break;
  }
  const reason = await page.evaluate(interruption);
  if (reason) return {state:reason};
  let stamp;
  if (data.reviewedDocuments) {
    // Withdrawn uploads or an employer-modified letter invalidate this
    // prepared state. Never submit partial documents.
    if (sent.length !== (data.cover && !plan.actions.some(action => action.kind === 'text' && action.cover) ? 2 : 1)) return {state:'attachment'};
    for (const kind of sent) if (held[kind] && !await shows(held[kind],data[kind].name)) return {state:'attachment'};
    for (const action of fileActions(plan)) {
      const file = data[kindOf(action)];
      const selected = await control(action.n).evaluate(input => input.files?.length === 1 &&
        [input.files[0].name,input.files[0].type,input.files[0].size]);
      if (!selected || selected[0] !== file.name || selected[1] !== file.type || selected[2] !== Buffer.from(file.bytes,'base64').length)
        return {state:'attachment'};
    }
    const letter = plan.actions.find(action => action.kind === 'text' && action.cover);
    if (letter && await control(letter.n).inputValue() !== letter.value.replace(/\r\n?/g,'\n')) return {state:'attachment'};
    stamp = await page.evaluate(formStamp);
    if (!stamp) return {state:'changed'};
  }
  // The owner asked to see the completed form. Report what the page holds now,
  // including values the portal took from the resume and optional blanks.
  let answers;
  if (data.showForm) {
    const names = identify(fields);
    const held = await page.evaluate(fields => fields.map(({n,kind}) => {
      if (['radio','checkbox'].includes(kind)) return [...document.querySelectorAll('[data-afy-option^="' + n + '-"]')].flatMap((el,i) => el.checked ? [i] : []);
      const el = document.querySelector('[data-afy="' + n + '"]');
      return !el || kind === 'file' ? '' : kind === 'select' ? (el.value ? el.selectedOptions[0]?.label ?? '' : '') : el.value;
    }),fields);
    answers = sent.map(kind => ({question:kind === 'cover' ? 'Cover letter' : 'Resume',answer:data[kind].name}));
    const uploaded = new Set(fileActions(plan).map(action => action.n));
    fields.forEach((field,i) => {
      if (uploaded.has(field.n)) return;
      const value = answered.get(names.get(field.n)) ?? (Array.isArray(held[i]) ? held[i].map(pick => field.options[pick]).join(', ') : held[i]);
      answers.push({question:field.label || field.options?.[0] || 'Unlabelled question',answer:String(value ?? '').trim()});
    });
  }
  return samePage() ? {state:'ready',filled:plan.actions.length,name,...(stamp && {stamp}),...(answers && {answers})} : {state:'changed'};
}

// Second run, once per job. The caller records the attempt before it starts.
// What the employer's page says after Submit. Ashby replaces the form with its
// own success panel. Greenhouse opens the posting's confirmation page, whose
// wording belongs to the employer. A changed address alone proves nothing: one
// clear acknowledgement must be visible, and nothing may say that it failed.
export function receiptState({ashby,receipt,jobId}) {
  const seen = selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
  const page = document.body.innerText;
  if (seen('.ashby-application-form-failure-container') || /flagged as possible spam/i.test(page)) return 'refused';
  if (seen('[aria-invalid="true"],.helper-text--error,.error-message,.ashby-application-form-input-error-label')) return 'invalid';
  if (!ashby && !receipt) return '';
  const panels = ashby ? document.querySelectorAll('.ashby-application-form-success-container') : [document.querySelector('.confirmation__content') ?? document.body];
  if (!panels.length) return '';
  const panel = panels[0];
  const visible = el => el.getClientRects().length && !el.closest('[aria-hidden=true],[hidden],[inert],script,style') &&
    el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
  if (panels.length !== 1 || !visible(panel) || seen('[data-afy]') ||
      [...document.querySelectorAll('[data-job-id]')].some(el => el.dataset.jobId !== jobId)) return 'unconfirmed';
  // "If you are not selected" is ordinary wording. "Not received" is a failure.
  const failed = /\b(?:could(?: not|n.t)|can(?:not| not|.t)|unable to|did(?: not|n.t)|was(?: not|n.t)|has(?: not|n.t)|have(?: not|n.t)|not|never)(?: [\w']+){0,3}? (?:submit|submitted|receive|received|process|processed|complete|completed|save|saved|sent|accepted)\b|\b(?:errors?|failed|failure|unsuccessful(?:ly)?|rejected|pending|invalid|incomplete|already (?:applied|submitted)|try again)\b/i;
  if (failed.test(page.replace(/\s+/g,' '))) return 'unconfirmed';
  const lines = [], walker = document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (visible(walker.currentNode.parentElement)) lines.push(walker.currentNode.data);
  const said = lines.join(' ').replace(/\s+/g,' ').trim();
  // Ashby writes this heading itself, whatever message the employer chose.
  if (ashby && lines.some(line => line.trim() === 'Success')) return 'submitted';
  return [/\bthank(?:s| you)(?: so much| very much)? for (?:applying|(?:submitting )?your application)\b/i,
    /\bapplication (?:(?:has|was|have) )?(?:been )?(?:successfully |now )?(?:been )?(?:received|submitted)\b/i,
    /\b(?:we.ve|we have) (?:successfully )?(?:received|got) your (?:application|submission|information)\b/i,
    /\bmerci d.avoir postulé|\breçu votre candidature|\bcandidature a (?:bien )?été (?:bien )?(?:reçue|soumise|envoyée|transmise)/i]
    .some(pattern => pattern.test(said)) ? 'submitted' : 'unconfirmed';
}

export async function submitForm(page, data, {interruption,postingPage,formStamp,receiptState}) {
  page.setDefaultTimeout(5000);
  if (postingPage(page.url(),data) !== 'form') return {state:'changed'};
  const ashby = data.provider === 'ashby';
  if (ashby && await page.locator('.ashby-application-form-success-container').count()) return {state:'changed'};
  const button = page.locator({greenhouse:'form button[type=submit]',ashby:'.ashby-application-form-submit-button'}[data.provider]);
  if (await button.count() !== 1 || !await button.isEnabled()) return {state:'changed'};
  const stopped = await page.evaluate(interruption);
  if (stopped) return {state:stopped};
  // A reload at the same URL can replace the prepared form. Only the form
  // we scanned has marked controls. Ashby may use a panel instead of a form.
  const destination = await button.evaluate((el,ashby) => {
    // Ashby puts its button beside the one field panel, not inside it.
    const panels = ashby && el.parentElement.querySelectorAll(':scope > .ashby-application-form-container');
    const root = el.form || (ashby && (el.closest('.ashby-application-form-container') || (panels.length === 1 && panels[0])));
    if (!root || !root.querySelector('[data-afy]')) return '';
    const action = el.hasAttribute('formaction') ? el.formAction : el.form?.action;
    return action || location.href;
  },ashby);
  if (!destination || postingPage(destination,data) !== 'form' || postingPage(page.url(),data) !== 'form') return {state:'changed'};
  if (data.stamp && await page.evaluate(formStamp) !== data.stamp) return {state:'changed'};
  await button.click();
  const until = Date.now() + 35000;
  let rejected = 0, unclear = 0;
  while (Date.now() < until) {
    await page.waitForTimeout(700);
    let found = '';
    try {
      const url = page.url(), current = postingPage(url,data);
      if (!current) return {state:'unconfirmed'};
      const target = new URL(data.url);
      const jobId = target.searchParams.get('token') || target.pathname.split('/').at(ashby ? -2 : -1);
      found = await page.evaluate(interruption) || await page.evaluate(receiptState,{ashby,receipt:current==='receipt',jobId});
      if (page.url() !== url) continue;
      if (found==='submitted') return {state:found,confirmation:{provider:data.provider,url:data.url}};
    } catch { continue; /* The page is moving to its next address. */ }
    // A field can look invalid for a moment while the page sends the form.
    if (found === 'invalid') { if (++rejected < 5) continue; }
    else rejected = 0;
    // The address can change just before its message is drawn.
    if (found === 'unconfirmed' && ++unclear < 4) continue;
    if (found) return ['captcha','code','login','invalid'].includes(found) ? {state:found,clicked:true} : {state:found};
  }
  return {state:'unconfirmed'};
}

const library = {scanForm,decideAnswers,interruption,postingPage,reviewedPlan,formStamp,receiptState};
export function browserScript(step, data) {
  const parts = Object.entries(library).map(([name,fn]) => 'const ' + name + ' = ' + fn + ';').join('\n');
  return 'async ({page}) => {\nconst __name = value => value;\n' + parts + '\nconst run = ' + (step === 'submit' ? submitForm : prepareForm) +
    ';\nreturn run(page,' + JSON.stringify(data) + ',{' + Object.keys(library).join(',') + '});\n}';
}
