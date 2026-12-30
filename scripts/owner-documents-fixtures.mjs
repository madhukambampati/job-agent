// Entirely in-memory queue and ephemeral owner device. No outbound requests.
import worker,{ApplyQueue} from '../cloud/worker.mjs';
import {facts,greenhouse,person} from './cloud-fixtures.mjs';
export const asDocx = (name,bytes) => ({name:name+'.docx',
  type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',bytes:Buffer.from(bytes).toString('base64')});
export const request = {url:greenhouse.url,title:'QA',company:'Fixture',canada:true,person,facts,answers:[],
  reviewedDocuments:true,resume:asDocx('test-resume','PK\x03\x04test-resume'),cover:asDocx('test-letter','PK\x03\x04test-letter'),
  coverText:'Dear team,\n\nSynthetic cover letter.\n\nAlex Example'};

export async function service(script) {
  const data=new Map();
  let alarmAt=null;
  const storage={
    async get(key){return structuredClone(data.get(key));},
    async put(key,value){for(const [k,v] of typeof key==='string'?[[key,value]]:Object.entries(key))data.set(k,structuredClone(v));},
    async delete(keys){for(const key of [keys].flat())data.delete(key);},
    async list({prefix}){return new Map([...data].filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)]));},
    async getAlarm(){return alarmAt;},
    async setAlarm(at){alarmAt=at;},
  };
  const env={BROWSER:{
    async script(source,options) {
      const result=await script(source,!!options.sessionId);
      return Response.json({success:true,result},{headers:{'cf-browser-session-id':'mock','cf-browser-target-id':'test'}});
    },async closeSession(){}
  }};
  const queue=new ApplyQueue({storage},env),key=await queue.addDevice();
  env.QUEUE={get:()=>queue,idFromName:name=>name};
  const origin='https://fixture.example';
  const call=async(method,payload,path='',auth=true)=>{
    const body=JSON.stringify(payload);
    return worker.fetch(new Request(origin+'/cloud/jobs'+path,{method,body,
      headers:{origin,'content-length':String(body?Buffer.byteLength(body):0),...(auth&&{authorization:'Bearer '+key})}}),env);
  };
  return {data,post:(input,auth)=>call('POST',input,'',auth),remove:id=>call('DELETE',undefined,'/'+id),
    job:async()=>(await(await call('GET')).json()).jobs[0],run:async()=>queue.alarm()};
}
