import {mailConfig,beginMail,collectMail,collectSelected,errorCode} from './mail-provider.mjs';

// A new worker handles one explicit header read and one applicant-approved
// selection. Cancellation, success and timeouts all discard the access token.
const config=mailConfig(import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID,import.meta.env.CAREERKIT_SITE,location.origin);

function once(handle) {
  self.onmessage=async ({data})=>{
    self.onmessage=null;
    try {await handle(data);}
    catch(error){self.postMessage({error:errorCode(error)});self.close();}
  };
}
once(async selection=>{
  const login=await beginMail(config,selection);
  once(async fragment=>{
    const list=await collectMail(login,fragment);
    if(list.previews.length) {
      once(async indexes=>{
        const result=await collectSelected(list,indexes);
        self.postMessage(result,{transfer:result.items.map(item=>item.raw.buffer)});
        self.close();
      });
    }
    self.postMessage(list);
    if(!list.previews.length)self.close();
  });
  self.postMessage(login);
});
