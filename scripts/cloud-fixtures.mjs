// Synthetic employer forms for the one-tap tests. Requests never leave the test browser.
const id='11111111-2222-4333-8444-555555555555';
const page=body=>`<!doctype html><meta charset="utf-8"><title>Job Application for QA Tester at Fixture</title><style>label,div{display:block}.menu div{padding:4px}</style>${body}`;
export const combo=(name,label,options)=>`<div class="field-wrapper"><div class="select__container"><label id="${name}-label" for="${name}">${label}<span aria-hidden="true">*</span></label>
  <div class="control"><input id="${name}" type="text" role="combobox" aria-autocomplete="list" aria-labelledby="${name}-label" aria-required="true" autocomplete="off"><span class="value"></span></div>
  <div class="menu" data-options='${JSON.stringify(options)}'></div></div></div>`;
const comboScript=`for(const menu of document.querySelectorAll('.menu')){const input=menu.parentElement.querySelector('input'),value=menu.parentElement.querySelector('.value');
  const draw=()=>{menu.replaceChildren(...JSON.parse(menu.dataset.options).filter(o=>o.toLowerCase().includes(input.value.toLowerCase())).map(o=>{const row=document.createElement('div');row.setAttribute('role','option');row.textContent=o;
    row.onclick=()=>{value.textContent=o;input.value='';input.dataset.picked=o;menu.replaceChildren();};return row;}));};
  input.addEventListener('click',draw);input.addEventListener('input',draw);input.addEventListener('keydown',e=>{if(e.key==='Escape')menu.replaceChildren();});}`;
export const text=(name,label,extra='')=>`<div class="field-wrapper"><div class="input-wrapper"><label for="${name}">${label}<span aria-hidden="true">*</span></label><input id="${name}" type="text" aria-required="true" ${extra}></div></div>`;

// A chosen file replaces its input, as on the real form. Removing it brings the input back.
export const fileBox=(key,label,required)=>`<div class="field-wrapper"><div role="group" aria-labelledby="upload-label-${key}" class="file-upload"><div id="upload-label-${key}" class="label upload-label">${label}${required?'<span class="required">*</span>':''}</div>
  <div class="file-upload__wrapper"><label for="${key}">Attach</label><input id="${key}" type="file" accept=".pdf,.docx"></div></div></div>`;
const fileScript=`window.kept={};document.addEventListener('change',e=>{const input=e.target;if(input.type!=='file')return;
  const box=input.parentElement,saved=[...box.childNodes],name=document.createElement('div'),text=document.createElement('p'),remove=document.createElement('button');
  kept[input.id]=input.files[0];name.className='file-upload__filename';text.textContent=input.files[0].name;remove.type='button';remove.setAttribute('aria-label','Remove file');
  remove.onclick=()=>{delete kept[input.id];input.value='';box.replaceChildren(...saved);};name.append(text,remove);box.replaceChildren(name);});`;

export const greenhouse={url:'https://job-boards.greenhouse.io/fixtureco/jobs/4000001',html:({submit='confirm',extra=''}={})=>page(`<form id="application-form">
  ${text('first_name','First Name')}${text('last_name','Last Name')}${text('email','Email')}${combo('country','Country',['Canada +1','Cambodia +855'])}${text('phone','Phone')}
  ${fileBox('resume','Resume/CV',true)}
  ${combo('question_1','Are you legally authorized to work in Canada?',['Yes','No'])}${combo('question_2','Will you require sponsorship to work in Canada?',['Yes','No'])}
  <fieldset><legend>I acknowledge the privacy policy*</legend><label><input type="checkbox" name="question_3[]" required>I agree</label></fieldset>${extra}
  <button type="submit">Submit application</button></form><script>${comboScript}
  ${fileScript}
  document.querySelector('form').onsubmit=e=>{e.preventDefault();window.submits=(window.submits||0)+1;
    window.sent={first:first_name.value,last:last_name.value,email:email.value,phone:phone.value,country:country.dataset.picked,work:question_1.dataset.picked,sponsor:question_2.dataset.picked,file:kept.resume?.name,size:kept.resume?.size};
    ${submit==='confirm'?"history.pushState({},'',location.pathname+'/confirmation');document.body.innerHTML='<h1>Thank you for applying</h1>';":submit==='captcha'?"const f=document.createElement('iframe');f.src='https://hcaptcha.com/fixture';f.style='width:300px;height:400px';document.body.prepend(f);":submit==='code'?"document.body.insertAdjacentHTML('beforeend','<input id=\"security-input-0\">');":submit==='invalid'?"email.setAttribute('aria-invalid','true');":''}
  };</script>`)};

export const entry=(label,body)=>`<div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title _required_x">${label}</label>${body}</div>`;
export const ashby={url:`https://jobs.ashbyhq.com/fixtureco/${id}`,html:()=>page(`<div role="tabpanel"><div class="ashby-application-form-container">
  ${entry('Name','<input name="_systemfield_name" type="text" required>')}${entry('Email','<input name="_systemfield_email" type="email" required>')}${entry('Phone','<input name="p" type="tel" required>')}
  ${entry('Resume','<input id="_systemfield_resume" type="file"><p id="f"></p>')}
  ${entry('Do you require sponsorship to work in Canada?','<div><button type="button">Yes</button><button type="button">No</button><input type="checkbox" name="s" tabindex="-1"></div>')}
  ${entry('Location','<input class="place" type="text" role="combobox" aria-autocomplete="list" aria-required="true"><div class="places"></div>')}
  <div data-field-path="t"><fieldset><label class="ashby-application-form-question-title _required_x" for="t">Do you have any impediments to travelling internationally?</label><div><input type="radio" id="t0" name="t"><label for="t0">Yes</label></div><div><input type="radio" id="t1" name="t"><label for="t1">No</label></div></fieldset></div>
  </div><button class="ashby-application-form-submit-button" type="button">Submit Application</button></div><script>
  const q=s=>document.querySelector(s);let answer='';_systemfield_resume.onchange=()=>{f.textContent=_systemfield_resume.files[0].name;q('[name=_systemfield_name]').value='Parsed Wrong';};
  q('.place').oninput=()=>q('.places').replaceChildren(...['Toronto, Ontario, Canada','Toronto, Ohio, United States'].map(t=>{const d=document.createElement('div');d.setAttribute('role','option');d.textContent=t;d.onclick=()=>{q('.place').value=t;q('.places').replaceChildren();};return d;}));
  document.querySelectorAll('.ashby-application-form-field-entry button').forEach(b=>b.onclick=()=>{answer=b.textContent;});
  q('.ashby-application-form-submit-button').onclick=()=>{window.submits=(window.submits||0)+1;window.sent={name:q('[name=_systemfield_name]').value,phone:q('[name=p]').value,sponsor:answer,location:q('.place').value,travel:[...document.querySelectorAll('[name=t]')].find(e=>e.checked)?.parentElement.textContent};document.body.innerHTML='<div class="ashby-application-form-success-container">Application received</div>';};</script>`)};

export const person={givenName:'Alex',familyName:'Example',name:'Alex Example',email:'alex@example.com',tel:'4165550100',city:'Toronto',province:'Ontario',country:'Canada',location:'Toronto, Canada'};
export const facts={workCanada:'Yes',sponsorship:'No',consent:true};
export const resume={name:'alex-example.pdf',type:'application/pdf',bytes:Buffer.from('%PDF-1.4 fixture').toString('base64')};
