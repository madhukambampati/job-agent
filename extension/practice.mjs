import { fieldPlan } from './lib.mjs';

// The planner runs on this extension-owned page, using only sample values.
// No messages, storage, external forms, applicant fields or network requests.
const form=document.querySelector('form');
const status=document.querySelector('[role=status]');
const sample={
  name:'Alex Sample',email:'alex@example.test',country:'Canada',
  letter:'Dear hiring team, this is a sample cover letter for testing the form.',
  resume:{type:'txt',name:'Example-resume.txt',bytes:btoa('Example resume for a local autofill check.')},
};
form.addEventListener('submit',event=>event.preventDefault());
function practice(){
  form.reset();
  const url=location.href;
  const scan=fieldPlan(null,url);
  const values=scan.matches.filter(m=>Object.hasOwn(sample,m.key)).map(m=>({...m,value:sample[m.key]}));
  const result=fieldPlan(values,url);
  const used=result.filled?.length??0;
  const manual=form.querySelector('input[type=checkbox]');
  const ok=used===Object.keys(sample).length && !manual.checked && result.manual?.length===1;
  status.textContent=ok ? used+' example fields filled. One declaration left for your review.'
    : 'The check was incomplete. Reload the extension and try again.';
  status.classList.toggle('incomplete',!ok);
}
document.querySelector('button').addEventListener('click',practice);
practice();
