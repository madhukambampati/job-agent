// The popup section for employer sites without their own adapter.
import {documentAttachment} from './application.mjs';
import {fileType,fillAny,formSite,planAny,scanAny} from './any-form.mjs';
import {interruption} from './form-reader.mjs';
import {workdayStep} from './laptop-form.mjs';
import {savedResumeLabel} from './resume-name.mjs';

const find = id => document.getElementById(id);
const say = text => { find('fill-form-status').textContent = text; };
const pauses = {captcha:'Complete the human check on the page, then read the form again.',code:'Enter the code on the page yourself, then read the form again.',
  login:'Sign in on the page yourself, then open the form and read it again.'};
const active = async () => (await chrome.tabs.query({active:true,currentWindow:true}))[0];

export async function offerFill(tab) {
  const site = formSite(tab?.url);
  find('fill-form').hidden = !site;
  find('fill-form-review').hidden = find('fill-form-rest').hidden = true;
  say('');
  if (!site) return;
  const {resumes = []} = await chrome.storage.local.get('resumes'), {application} = await chrome.storage.session.get('application');
  find('fill-form-resume').replaceChildren(...resumes.map(item => new Option(savedResumeLabel(item,resumes),item.id)),
    ...(application ? [new Option('Reviewed for ' + application.title + ', ' + application.company,'reviewed')] : []),new Option('No resume',''));
  find('fill-form-choice').hidden = !resumes.length && !application;
  find('fill-form-resume').onchange = () => { find('fill-form-review').hidden = find('fill-form-rest').hidden = true; say(''); };
  const inFrames = (func,...args) => chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},func,args});
  const inForm = (documentId,func,...args) => chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[documentId]},func,args});
  const same = async () => { const now = await active(); return now?.id === tab.id && now.url === tab.url; };
  // Sign-in, codes and human checks stay with the applicant.
  const stopped = async () => (await inFrames(interruption)).map(item => item.result).find(Boolean);

  find('fill-form-read').onclick = async () => {
    find('fill-form-review').hidden = find('fill-form-rest').hidden = true;
    say('Reading the form…');
    try {
      const {profile = {},resumes:files = []} = await chrome.storage.local.get(['profile','resumes']), {application:pack} = await chrome.storage.session.get('application');
      if (!await same()) { say('The page changed. Reopen the extension on the form.'); return; }
      const reason = await stopped();
      if (reason) { say(pauses[reason]); return; }
      // Workday's disclosure, identity and review steps have nothing to fill here.
      if (/\.myworkday(?:jobs|site)\.com$/.test(site) && !await inFrames(workdayStep).then(list => list.some(item => item.result && item.result !== 'submitted'))) {
        say('Open the My Information, My Experience or Application Questions step first. Complete the other steps yourself.'); return;
      }
      const pages = (await inFrames(scanAny)).filter(item => item.result?.fields), size = item => item.result.fields.length;
      const page = pages.sort((a,b) => size(b) - size(a))[0];
      if (!page) { say('No form was found here. Open the employer’s application form, then read it again.'); return; }
      const chosen = find('fill-form-resume').value, file = files.find(item => item.id === chosen), reviewed = chosen === 'reviewed' ? pack : null;
      const resume = file ? {name:savedResumeLabel(file,files),type:file.type} : reviewed ? {name:'Resume.docx',type:'docx'} : null;
      const plan = planAny(page.result.fields,{profile:{...profile,...reviewed?.profile},answers:reviewed?.answers,resume});
      const boxes = plan.choices.map(choice => {
        const label = document.createElement('label'), box = document.createElement('input'), name = document.createElement('b'), value = document.createElement('span');
        box.type = 'checkbox'; box.checked = true; name.textContent = choice.label; value.textContent = choice.text; value.prepend(name);
        label.append(box,value);
        return {choice,box,label};
      });
      const rest = names => {
        find('fill-form-left').replaceChildren(...names.map(name => { const item = document.createElement('li'); item.textContent = name; return item; }));
        find('fill-form-rest').hidden = !names.length;
      };
      find('fill-form-list').replaceChildren(...boxes.map(item => item.label));
      find('fill-form-review').hidden = !boxes.length;
      rest(plan.left);
      say(boxes.length ? 'Check each value, then fill.' : Object.keys(profile).length ? 'Nothing on this page matches your saved details.' : 'Save your details first under Profile, origins and queue.');
      find('fill-form-go').onclick = async () => {
        const picked = boxes.filter(item => item.box.checked).map(item => item.choice);
        if (!picked.length) { say('Choose at least one value.'); return; }
        find('fill-form-go').disabled = true;
        try {
          const upload = !picked.some(item => item.kind === 'file') ? null : file ? {name:resume.name,type:fileType(file.type),bytes:file.bytes}
            : await documentAttachment(reviewed.resumeText,'resume',reviewed.template).then(made => ({...made,type:fileType(made.type)}));
          const halt = await stopped();
          if (halt) { say(pauses[halt]); return; }
          if (!await same()) { say('The page changed. Reopen the extension on the form.'); return; }
          const [{result}] = await inForm(page.documentId,fillAny,picked.map(({n,kind,value,picks}) => ({n,kind,...(value && {value}),...(picks && {picks})})),upload);
          find('fill-form-review').hidden = true;
          if (result?.changed !== undefined) { say('The form changed. Read it again.'); return; }
          rest([...new Set([...plan.left,...plan.choices.filter(item => !result.filled.includes(item.n)).map(item => item.label)])]);
          say('Filled ' + result.filled.length + ' of ' + picked.length + '. Check the form and submit it on this page. After you submit, add it to your Tracker.');
        } catch { say('The form could not be filled. Check the page before you continue.'); }
        finally { find('fill-form-go').disabled = false; }
      };
    } catch { say('This page cannot be read. Copy your details instead.'); }
  };
}
