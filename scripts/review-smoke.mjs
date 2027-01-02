// An end-to-end review with synthetic text. No external pages or real model.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { scoreResume } from '../web/lib/scoring.mjs';
const base = 'http://127.0.0.1:4198';
const preview = spawn('python3',['scripts/local-preview.py','--port','4198'],{stdio:'ignore'});
const description = 'Playwright, SQL, Docker.\nISTQB Advanced certification required.\n10+ years in QA.\nPreferred: WCAG, axe and Go/Rust.';
const resume = [
  'Taylor Rivers','taylor@example.test','Professional Summary','QA engineer with 8+ years in QA.',
  'Skills','Excel, Docker, Playwright, SQL','Work Experience','QA Engineer · Example Agency',
  '• Trained new hires.','• Built 42 Playwright tests for backend and','mobile applications.',
  '• Automated SQL data validation for daily releases.','• Created Docker environments for releases.',
].join('\n');
let browser;
try {
  for (let i=0;;i++) {
    try { if ((await fetch(base)).ok) break; } catch {}
    if (i>30) throw new Error('Local preview failed to start.');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser = await chromium.launch({executablePath:process.env.CAREERKIT_CHROMIUM || undefined,args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-sandbox']});
  const page = await browser.newPage({viewport:{width:1366,height:900}});
  page.setDefaultTimeout(8000);
  const failures = [];
  page.on('pageerror',()=>failures.push('Unexpected page error'));
  await page.route('**/*',route=>{
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET' || url.origin !== base || !/^\/(?:apply\/|assets\/[\w.-]+|favicon\.svg)$/.test(url.pathname)
       || url.search || request.postData()) {
      failures.push('Unexpected transmission');
      return route.abort();
    }
    return route.continue();
  });
  await page.addInitScript(()=>{
    window.modelCalls = 0;
    Object.defineProperty(window,'LanguageModel',{value:{
      availability:async()=>{window.modelCalls++;return 'available';},
      create:async()=>({
        prompt:async payload=>{
          const {examples} = JSON.parse(payload);
          if (payload.includes('@') || payload.includes('Taylor') || examples.length!==3) throw new Error();
          return '[2,1]';
        },destroy(){},
      }),
    }});
  });
  const button = name=>page.getByRole('button',{name,exact:true});
  await page.goto(base+'/apply/');
  await page.getByLabel('Job title',{exact:true}).fill('Lead QA Engineer');
  await page.getByLabel('Company',{exact:true}).fill('Cloud Project');
  await page.getByLabel('Job description',{exact:true}).fill(description);
  await button('Start application').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type="file"]').setInputFiles({name:'QA baseline.txt',mimeType:'text/plain',buffer:Buffer.from(resume)});
  const draft = dialog.getByLabel('Tailored resume');
  const letter = dialog.getByRole('textbox',{name:'Cover letter',exact:true});
  const score = dialog.locator('.proof-header strong');
  const report = dialog.locator('.match-panel');
  const paper = dialog.locator('.doc-paper');
  const consent = dialog.getByRole('checkbox');
  await draft.waitFor();
  assert.equal(await page.evaluate(()=>window.modelCalls),0);
  assert.match(await dialog.locator('.document-review').innerText(),/QA baseline.txt/);
  const expected=scoreResume(resume,description,'Lead QA Engineer');
  assert.ok(expected.score>0 && expected.score<100);
  assert.equal(await score.innerText(),expected.score+'%');
  assert.match(await report.innerText(),/ISTQB Advanced/);
  assert.match(await report.innerText(),/10\+ years/);
  const lesson=report.getByRole('link',{name:/Web accessibility/});
  assert.equal(await lesson.getAttribute('href'),'https://techvisual-fresher-roadmaps.techvisual.pages.dev/learn/testing/web-accessibility-testing');
  assert.equal(await lesson.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await report.getByRole('link',{name:/Playwright/}).count(),0);
  await report.getByText('Why this match?',{exact:true}).click();
  assert.match(await report.innerText(),/No supporting text/);
  await report.getByText('Why this match?',{exact:true}).click();
  assert.notEqual(await draft.inputValue(),resume);
  assert.match(await draft.inputValue(),/backend and mobile applications/);
  assert.doesNotMatch((await draft.inputValue())+(await letter.inputValue()),/ISTQB|10\+ years|WCAG|Rust/);
  assert.match(await letter.inputValue(),/I built 42 Playwright tests/);
  const examples=dialog.locator('.likely-questions');
  await examples.locator('summary').click();
  const prompt=examples.getByPlaceholder('Describe your experience with Playwright.');
  await prompt.fill('Describe your experience with Playwright.');
  const example=examples.locator('.likely-answer').first();
  assert.match(await example.locator('textarea').inputValue(),/I built 42 Playwright tests/);
  assert.match(await example.innerText(),/Resume · line 10/);
  await prompt.fill('Describe your Playwright experience and expected salary.');
  await examples.getByText(/Answer this one yourself/).waitFor();
  assert.equal(await examples.getByRole('button',{name:'Copy answer'}).count(),0);
  await examples.getByRole('button',{name:'Clear question and show examples'}).click();
  assert.equal(await prompt.inputValue(),'');
  assert.ok(await examples.getByRole('button',{name:'Copy answer'}).count()>0);
  await examples.locator('summary').click();
  assert.match(await letter.inputValue(),/Sincerely,\nTaylor Rivers/);
  await dialog.getByText('Compare with the original resume',{exact:true}).click();
  const revisedLines=await dialog.locator('.diff pre').last().innerText();
  assert.match(revisedLines,/Playwright|SQL|Docker/i);
  assert.ok((await draft.inputValue()).includes(revisedLines.split('\n')[0]));
  await dialog.getByText('Compare with the original resume',{exact:true}).click();
  await dialog.getByText('What changed in these drafts?',{exact:true}).click();
  const link=dialog.locator('.source-line').first();
  const number=Number((await link.innerText()).match(/Line (\d+)/)[1]);
  await link.click();
  assert.equal(await dialog.locator('mark').textContent(),resume.split('\n')[number-1]);
  await dialog.getByText('Compare with the original resume',{exact:true}).click();
  await dialog.getByText('What changed in these drafts?',{exact:true}).click();
  assert.equal(await paper.locator('.doc-heading').count(),3);
  assert.match(await paper.innerText(),/Taylor Rivers/);
  assert.ok(await paper.locator('.revision-ink').count()>0);
  await button('Zoom in').click();
  assert.equal(await paper.getAttribute('data-scale'),'120');
  await button('Reset preview zoom').click();
  assert.equal(await paper.getAttribute('data-scale'),'100');
  await button('Next · Cover letter').click();
  assert.equal(await paper.locator('.doc-signoff').innerText(),'Sincerely,');
  await button('Review details').click();
  assert.ok(await dialog.locator('[data-review-step="preview"]').evaluate(el=>el===document.activeElement));
  assert.ok(!await consent.isChecked());
  await button('Resume preview').click();
  await button('Letter preview').click();
  assert.equal(await paper.locator('.doc-signoff').innerText(),'Sincerely,');
  await dialog.getByText('Compare with the original resume',{exact:true}).click();
  assert.equal(await dialog.locator('.document-review .columns pre').last().textContent(),await letter.inputValue());
  assert.equal(await dialog.locator('.document-review .diff').count(),0);
  await dialog.getByText('Compare with the original resume',{exact:true}).click();
  await button('Resume preview').click();
  for (const width of [1366,600,390,320]) {
    await page.setViewportSize({width,height:900});
    assert.ok(await dialog.evaluate(el=>el.scrollWidth===el.clientWidth));
    assert.ok(await paper.evaluate(el=>el.scrollWidth===el.clientWidth));
    if (process.env.CAREERKIT_QA_SHOTS) {
      await dialog.evaluate(el=>el.scrollTop=0);
      await page.screenshot({path:process.env.CAREERKIT_QA_SHOTS+'/review-'+width+'.png'});
    }
  }
  // At phone width the approval gate and preview are far apart.
  // Changing a style invalidates approval. Reselecting it does not.
  await consent.check();
  await button('Classic').click();
  assert.ok(await consent.isChecked());
  await button('Modern').click();
  const reset=dialog.getByRole('status').filter({hasText:'Template changed.'});
  await reset.waitFor();
  assert.ok(!await consent.isChecked());
  assert.ok(await button('Resume PDF').isDisabled());
  await button('Compact').click();
  await dialog.locator('.doc-paper.compact').waitFor();
  await button('Go to accuracy check').press('Enter');
  assert.ok(await consent.evaluate(el=>document.activeElement===el));
  assert.match(await consent.ariaSnapshot(),/reviewed both documents/);
  assert.match(await consent.evaluate(el=>document.getElementById(el.getAttribute('aria-describedby'))?.textContent),/Compact/);
  assert.ok(!await consent.isChecked());
  await consent.press('Space');
  assert.ok(await consent.isChecked());
  assert.ok(await button('Resume PDF').isEnabled());
  assert.equal(await reset.count(),0);
  assert.equal(await consent.getAttribute('aria-describedby'),null);
  await dialog.locator('.local-rank summary').click();
  await button('Use on-device AI').click();
  await button('Restore standard drafts').waitFor();
  assert.equal(await page.evaluate(()=>window.modelCalls),1);
  assert.match(await letter.inputValue(),/I automated SQL data validation/);
  assert.equal(await consent.isChecked(),false);
  await button('Restore standard drafts').click();
  assert.match(await letter.inputValue(),/I built 42 Playwright tests/);
  // Switching the entire source invalidates approval, never sends anything
  // and preserves the generated cover letter. Zoom is preview-only.
  const tailored = await draft.inputValue(), cover = await letter.inputValue();
  await consent.check();
  await button('Zoom out').click();
  assert.ok(await consent.isChecked());
  await button('Use original resume').click();
  assert.equal(await draft.inputValue(),resume);
  await paper.locator('.revision-ink').first().waitFor({state:'detached'});
  assert.equal(await score.count(),0);
  assert.ok(!await consent.isChecked());
  assert.ok(await button('Resume PDF').isDisabled());
  await button('Restore tailored resume').click();
  assert.equal(await draft.inputValue(),tailored);
  assert.equal(await letter.inputValue(),cover);
  assert.ok(!await consent.isChecked());
  assert.equal(await page.evaluate(()=>localStorage.getItem('careerkit:tracker')),null);
  await draft.fill('Taylor Rivers\nSkills\nExcel');
  assert.equal(await score.count(),0);
  await button('Recalculate match').click();
  assert.equal(await score.innerText(),'0%');
  // A poor fit is named as one, with a way to closer jobs.
  const weak=dialog.getByText('Weak match',{exact:true}).locator('..');
  assert.match(await weak.innerText(),/Your resume shows 0 of the \d+ things this job asks for/);
  assert.equal(await weak.getByRole('link',{name:'See closer matches'}).getAttribute('href'),'/jobs/matches/');
  if (process.env.SHOT) { await page.setViewportSize({width:390,height:844}); await weak.scrollIntoViewIfNeeded(); await page.screenshot({path:process.env.SHOT}); }
  await button('Track application').click();
  const records = await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.equal(records[0].score,'0');
  assert.equal(records[0].resume,'QA baseline.txt');
  assert.equal(records[0].status,'Ready for review');
  assert.equal(await button('Save match to Tracker').count(),0);
  // A prior zero is a real score. A re-check must never rewrite it silently.
  await draft.fill(resume);
  await button('Recalculate match').click();
  await dialog.getByText(/Tracker saved 0% for this job/).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].score),'0');
  await button('Update saved match').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker'))[0].score),String(parseInt(await score.innerText())));
  // A record created before the fix can be repaired explicitly. Preserve its notes and status.
  await page.evaluate(()=>{
    const [record]=JSON.parse(localStorage.getItem('careerkit:tracker'));
    localStorage.setItem('careerkit:tracker',JSON.stringify([{...record,score:'',notes:'Keep notes'}]));
  });
  await draft.fill(resume);
  await button('Recalculate match').click();
  const updated = parseInt(await score.innerText());
  assert.ok(updated > 0);
  await button('Save match to Tracker').click();
  const [restored] = await page.evaluate(()=>JSON.parse(localStorage.getItem('careerkit:tracker')));
  assert.equal(restored.score,String(updated));
  assert.equal(restored.status,'Ready for review');
  assert.equal(restored.notes,'Keep notes');
  assert.deepEqual(failures,[]);
  console.log('Review passed: wrapped text, evidence gaps, letter, diff, both previews, four widths, opt-in model stub, reapproval, zero score and private tracking.');
} finally {
  await browser?.close();
  preview.kill();
}
