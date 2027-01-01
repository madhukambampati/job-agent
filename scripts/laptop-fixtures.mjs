// Synthetic pages that follow the public Lever and Workday form structure.
export const question=(label,required,control)=>`<li class="application-question custom-question"><div><div class="application-label full-width"><div class="text">${label}${required?'<span class="required">✱</span>':''}</div></div><div class="application-field full-width">${control}</div></div></li>`;
export const radios=(name,options)=>`<ul data-qa="multiple-choice">${options.map(o=>`<li><label><input type="radio" name="${name}" value="${o}" required><span class="application-answer-alternative">${o}</span></label></li>`).join('')}</ul>`;
const basic=(label,required,control)=>`<li class="application-question"><label><div class="application-label">${label}${required?'<span class="required">✱</span>':' '}</div><div class="application-field">${control}</div></label></li>`;
export const leverUrl=id=>'https://jobs.lever.co/fixtureco/'+id;
export const leverForm=({extra=false,captcha=''}={})=>`<!doctype html><meta charset="utf-8"><title>Fixture Co - QA Engineer</title><style>.hidden,.resume-upload-working,.resume-upload-success{display:none}.dropdown-results:empty{display:none}.invisible-resume-upload{opacity:0;position:absolute}</style>
<form id="application-form" method="POST"><div class="section application-form"><ul>
<li class="application-question resume"><label><div class="application-label">Resume/CV </div><div class="application-field"><a href="#" class="visible-resume-upload"><span class="filename"></span><span class="default-label">ATTACH RESUME/CV</span><input class="application-file-input invisible-resume-upload" id="resume-upload-input" name="resume" tabindex="-1" type="file"></a><span class="resume-upload-working">Analyzing resume...</span><span class="resume-upload-success">Success!</span></div></label></li>
${basic('Full name',true,'<input type="text" name="name" required>')}${basic('Email',true,'<input name="email" type="email" required>')}${basic('Phone',false,'<input type="text" name="phone">')}
${basic('Current location',false,'<input class="location-input" id="location-input" type="text" name="location"><input id="selected-location" type="hidden" name="selectedLocation"><div class="dropdown-container"><div class="dropdown-results"></div></div>')}
${basic('Current company',false,'<input type="text" name="org">')}${basic('LinkedIn URL',false,'<input type="text" name="urls[LinkedIn]">')}</ul></div>
<div data-qa="additional-cards"><input type="hidden" name="cards[1][baseTemplate]" value="{}"><ul>${question('Are you legally authorized to work in Canada for any employer (on a full-time basis)?',true,radios('cards[1][field0]',['Yes','No']))}
${question('Do you require work permit sponsorship in Canada?',true,radios('cards[1][field1]',['Yes','No']))}${extra?question('Which timezone are you currently located in?',true,radios('cards[1][field2]',['PST','EST'])):''}</ul></div>
<div data-qa="consent-section"><ul><li class="application-question"><div class="application-field full-width"><ul><li><label><input type="hidden" name="consent[marketing]" value="0"><input type="checkbox" name="consent[marketing]" value="1"><p class="application-answer-alternative">Yes, Fixture Co can contact me about future job opportunities</p></label></li></ul></div></li></ul></div>
<div id="h-captcha" class="h-captcha"></div><button id="hcaptchaSubmitBtn" type="submit" class="hidden"></button><button id="btn-submit" type="button">Submit application</button></form>
<script>const $=s=>document.querySelector(s),form=$('#application-form');
$('#resume-upload-input').onchange=e=>{$('.filename').textContent=e.target.files[0].name;$('.resume-upload-working').style.display='inline';setTimeout(()=>{$('.resume-upload-working').style.display='none';$('.resume-upload-success').style.display='inline';form.elements.name.value='PARSED WRONG';},900);};
$('#location-input').oninput=()=>setTimeout(()=>{$('.dropdown-results').innerHTML='<div>Toronto, OH, USA</div><div>Toronto, Ontario, Canada</div>';for(const row of $('.dropdown-results').children)row.onmousedown=()=>{$('#location-input').value=row.textContent;$('#selected-location').value=JSON.stringify({name:row.textContent});$('.dropdown-results').innerHTML='';};},300);
const check=()=>$('#h-captcha').innerHTML='<iframe title="check" width="300" height="80" src="https://newassets.hcaptcha.com/fixture"></iframe>';
${captcha==='before'?'check();':''}
// One answer reveals another required question.
for(const zone of document.querySelectorAll('[name="cards[1][field2]"]'))zone.onchange=()=>setTimeout(()=>zone.closest('li.custom-question').insertAdjacentHTML('afterend',${JSON.stringify(question('Which shift do you prefer?',true,'<input type="text" name="cards[1][field3]" required>'))}),100);
form.onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));data.resume=data.resume.name;fetch('/sent',{method:'POST',body:JSON.stringify(data)}).then(()=>location.assign(location.pathname.replace(/apply$/,'thanks')));};
window.solve=()=>$('#hcaptchaSubmitBtn').click();
$('#btn-submit').onclick=()=>${captcha==='after'?'check()':'solve()'};</script>`;

export const workdayUrl='https://fixtureco.wd3.myworkdayjobs.com/en-US/Careers/job/Toronto/QA-Engineer_R-1001';
const field=(id,label,input)=>`<div data-automation-id="formField-${id}"><label for="${id}"><span>${label}</span><abbr>*</abbr></label>${input??`<input type="text" id="${id}" aria-required="true">`}</div>`;
// The address stays the same while steps change, as in the real application.
export const workdayPage=`<!doctype html><meta charset="utf-8"><title>QA Engineer</title><main><a id="apply" href="${workdayUrl}/apply/applyManually">Apply</a></main><script>
const bar=(name,body)=>'<div data-automation-id="progressBar"><li data-automation-id="progressBarActiveStep"><label>current step 1 of 5</label><label>'+name+'</label></li></div><div data-automation-id="applyFlowPage">'+body+'<button id="next">Save and Continue</button></div>';
const steps=[()=>'<form><label>Email<input type="email"></label><label>Password<input type="password"></label><button type="button" id="next">Sign In</button></form>',
()=>bar('My Information',${JSON.stringify(field('name--legalName--firstName','First Name')+field('name--legalName--lastName','Last Name')+field('address--city','City','<input type="text" id="address--city" value="Ottawa">')+field('phoneNumber--phoneNumber','Phone Number')+
  '<div data-automation-id="formField-candidateIsPreviousWorker"><fieldset><legend>Have you previously worked for Fixture Co?*</legend><label><input type="radio" name="previous" value="1">Yes</label><label><input type="radio" name="previous" value="0">No</label></fieldset></div>')}),
()=>bar('My Experience',${JSON.stringify('<div role="group" aria-labelledby="rs"><h4 id="rs">Resume/CV</h4><input type="file" data-automation-id="file-upload-input-ref"></div>')}),
()=>bar('Self Identify',${JSON.stringify(field('gender','First Name'))}),
()=>'<div data-automation-id="applicationSubmitted">Application Submitted</div>'];let at=-1;
const go=()=>{at++;document.querySelector('main').innerHTML=steps[at]();const next=document.querySelector('#next');if(next)next.onclick=go;};window.go=go;
document.querySelector('#apply').onclick=e=>{e.preventDefault();history.pushState({},'',e.target.href);go();};</script>`;
