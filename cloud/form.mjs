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
    if (path === form) return 'form';
    const job = form.replace(/\/application$/,'');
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

// First run. Opens the form and fills it. It never presses Submit.
export async function prepareForm(page, data, {scanForm,decideAnswers,interruption,postingPage}) {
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
  const read = async () => { const scan = await page.evaluate(scanForm,data.provider); return scan.error ? null : scan.fields; };
  let fields = await read();
  if (!fields) return {state:'unavailable'};
  let plan = decideAnswers(fields,data);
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
  if (plan.manual) return {state:'manual',name};
  if (plan.missing.length) return {...await describe(plan.missing),name};
  // Upload first. Some portals rewrite other fields from the parsed resume.
  const upload = plan.actions.find(action => action.kind === 'file');
  if (!upload) return {state:'unavailable'};
  let failed = false;
  const watch = request => { if (/ApiCreateFileUploadHandle|ApiSetFormValueToFile|amazonaws\.com/.test(request.url())) failed = true; };
  page.on('requestfailed',watch);
  page.on('response',reply => { if (reply.status() >= 400) watch(reply.request()); });
  if (!samePage()) return {state:'changed'};
  await control(upload.n).setInputFiles({name:data.resume.name,mimeType:data.resume.type,buffer:Buffer.from(data.resume.bytes,'base64')});
  try { await page.waitForFunction(name => document.body.innerText.includes(name),data.resume.name,{timeout:20000}); }
  catch { return {state:'attachment'}; }
  await page.waitForTimeout(2500);
  if (failed) return {state:'attachment'};
  if (!samePage()) return {state:'changed'};
  fields = await read();
  if (!fields) return {state:'unavailable'};
  plan = decideAnswers(fields,data);
  if (plan.manual) return {state:'manual',name};
  plan.missing = plan.missing.filter(item => item.type !== 'file');
  if (plan.missing.length) return describe(plan.missing);
  const late = [];
  for (const action of plan.actions) {
    if (action.kind === 'file') continue;
    if (!samePage()) return {state:'changed'};
    const target = control(action.n);
    if (action.kind === 'text') {
      await target.fill(action.value);
      if (!plain(await target.inputValue()) ) late.push({question:action.label,type:'text'});
    } else if (action.kind === 'select') await target.selectOption({label:action.value}).catch(() => target.selectOption(action.value));
    else if (action.kind === 'button') await page.locator('[data-afy-option="' + action.n + '-' + action.picks[0] + '"]').click();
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
        const matching = found.map((value,i) => [plain(value),i]).filter(([value]) =>
          action.kind === 'place' ? value.startsWith(plain(search)) && words.every(word => value.split(' ').includes(word))
          : action.kind === 'dial' ? value.replace(/[\d+ ]+$/,'').trim() === wanted
          : value === wanted);
        if (action.kind === 'place' ? matching.length : matching.length === 1) pick = matching[0][1];
      } catch { /* No menu opened. */ }
      if (pick < 0) {
        await page.keyboard.press('Escape');
        if (action.required && !action.optional) late.push({question:action.label,type:found.length ? 'one' : 'text',...(found.length && {options:found.slice(0,80)})});
        else await target.fill('').catch(() => {});
        continue;
      }
      await options.nth(pick).click();
    }
  }
  if (late.length) return {state:'questions',questions:late};
  // A portal may coerce a numeric field on blur. Never proceed with an
  // employer-modified expectation, even if the field is non-empty.
  for (const action of plan.actions) if (action.checkPay && action.kind==='text') {
    const input=control(action.n);
    await input.blur();
    if ((await input.inputValue()).trim()!==action.value) return {state:'invalid'};
  }
  const reason = await page.evaluate(interruption);
  if (reason) return {state:reason};
  return samePage() ? {state:'ready',filled:plan.actions.length,name} : {state:'changed'};
}

// Second run, once per job. The caller records the attempt before it starts.
export async function submitForm(page, data, {interruption,postingPage}) {
  page.setDefaultTimeout(5000);
  if (postingPage(page.url(),data) !== 'form') return {state:'changed'};
  const ashby = data.provider === 'ashby';
  if (ashby && await page.locator('.ashby-application-form-success-container:visible').count()) return {state:'changed'};
  const button = page.locator({greenhouse:'form button[type=submit]',ashby:'.ashby-application-form-submit-button'}[data.provider]);
  if (await button.count() !== 1 || !await button.isEnabled()) return {state:'changed'};
  const stopped = await page.evaluate(interruption);
  if (stopped) return {state:stopped};
  // A reload at the same URL can replace the prepared form. Only the form
  // we scanned has marked controls. Ashby may use a panel instead of a form.
  const destination = await button.evaluate((el,ashby) => {
    const root = el.form || (ashby && el.closest('.ashby-application-form-container'));
    if (!root || !root.querySelector('[data-afy]')) return '';
    const action = el.hasAttribute('formaction') ? el.formAction : el.form?.action;
    return action || location.href;
  },ashby);
  if (!destination || postingPage(destination,data) !== 'form' || postingPage(page.url(),data) !== 'form') return {state:'changed'};
  await button.click();
  const until = Date.now() + 35000;
  let rejected = 0;
  while (Date.now() < until) {
    await page.waitForTimeout(700);
    let found = '';
    try {
      const url = page.url(), current = postingPage(url,data);
      if (!current) return {state:'unconfirmed'};
      found = await page.evaluate(interruption) || await page.evaluate(ashby => {
        const seen = selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
        if (seen('.ashby-application-form-failure-container') || /flagged as possible spam/i.test(document.body.innerText)) return 'refused';
        if (seen('[aria-invalid="true"],.helper-text--error,.error-message,.ashby-application-form-input-error-label')) return 'invalid';
        if (ashby && seen('.ashby-application-form-success-container')?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return 'submitted';
        return '';
      },ashby);
      if (page.url() !== url) continue;
      if (!found && !ashby && current === 'receipt') return {state:'submitted'};
    } catch { continue; /* The page is moving to its next address. */ }
    // A field can look invalid for a moment while the page sends the form.
    if (found === 'invalid') { if (++rejected < 5) continue; }
    else rejected = 0;
    if (found) return ['captcha','code','invalid'].includes(found) ? {state:found,clicked:true} : {state:found};
  }
  return {state:'unconfirmed'};
}

const library = {scanForm,decideAnswers,interruption,postingPage};
export function browserScript(step, data) {
  const parts = Object.entries(library).map(([name,fn]) => 'const ' + name + ' = ' + fn + ';').join('\n');
  return 'async ({page}) => {\nconst __name = value => value;\n' + parts + '\nconst run = ' + (step === 'submit' ? submitForm : prepareForm) +
    ';\nreturn run(page,' + JSON.stringify(data) + ',{' + Object.keys(library).join(',') + '});\n}';
}
