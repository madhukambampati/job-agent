// Same static feed and isolated employer forms for both owner entry points.
import assert from 'node:assert/strict';
import {ashby,greenhouse} from './cloud-fixtures.mjs';

export function fixtureFeed(){
  const stamp=new Date().toISOString(),release='b'.repeat(24);
  const listing=(id,title,company,applyUrl,provider)=>({id,title,company,source:'StoreSignal fresh jobs sample',applyUrl,metadataOnly:true,directEmployer:true,description:'',skills:[],
    sourceId:provider+':fixtureco:'+applyUrl.split('/').at(-1),verified:stamp,sourceSnapshot:stamp,posted:stamp,expiresAt:new Date(Date.parse(stamp)+48*3600_000).toISOString(),location:'Toronto, Canada',countries:['canada'],sponsorship:{status:'unknown'}});
  const lever='https://jobs.lever.co/fixtureco/11111111-2222-4333-8444-000000000009',jobs=[listing('six','QA Engineer in Test','FixtureCo',lever,'lever'),listing('one','QA Engineer','Fixture Co',greenhouse.url,'greenhouse'),listing('two','QA Automation Engineer','FixtureCo',ashby.url,'ashby')];
  const feed={release,refreshed:stamp,segments:{},indexes:{},workplaces:{}},files=new Map([['/feed/index.json',feed]]);
  for(const country of ['worldwide','canada']){
    const path=release+'/'+country+'-1.json',index=release+'/'+country+'-search.json';
    feed.segments[country]=[path];feed.indexes[country]=index;feed.workplaces[country]=['onsite'];
    files.set('/feed/'+path,jobs);files.set('/feed/'+index,jobs.map(({description,...row})=>({...row,hasDescription:false,detailPath:path})));
  }

  return {files,lever,stamp};
}

export function fixtureBrowser(browser,{acceptLetter=false}={}){
  const forms=new Map(),submits=[];
  const BROWSER={
    async script(source,{sessionId}={}) {
      if(!sessionId){sessionId=crypto.randomUUID();const cloud=await browser.newContext(),page=await cloud.newPage();
        await cloud.route('**/*',route=>{const url=route.request().url();return route.fulfill({contentType:'text/html',body:url.includes('/fixtureco/jobs/400000')?greenhouse.html():url.startsWith(ashby.url)?
          (acceptLetter?ashby.html().replace('</div><button class="ashby-application-form-submit-button"', '<div class="ashby-application-form-field-entry"><label class="ashby-application-form-question-title">Cover Letter</label><textarea name="coverLetter"></textarea></div></div><button class="ashby-application-form-submit-button"'):ashby.html()):''});});
        forms.set(sessionId,{cloud,page});}
      const {page}=forms.get(sessionId),result=await (0,eval)('('+source+')')({page});
      if(result.state==='submitted'){
        assert.equal(await page.evaluate(()=>window.submits),1,'one Submit per employer form');
        submits.push(await page.evaluate(()=>window.sent));
      }
      return Response.json({success:true,result},{headers:{'cf-browser-session-id':sessionId,'cf-browser-target-id':'t'}});
    },async closeSession(id){await forms.get(id).cloud.close();forms.delete(id);}};
  return {forms,submits,BROWSER};
}
