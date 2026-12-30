import {mailConfig,beginMail,collectMail,errorCode} from './mail-provider.mjs';

// A new dedicated worker handles one explicit read. Cancellation, success
// and timeouts all end this worker, including any in-memory access token.
const config=mailConfig(import.meta.env.VITE_CAREERKIT_OUTLOOK_CLIENT_ID,import.meta.env.CAREERKIT_SITE,location.origin);
self.onmessage=async ({data})=>{
  self.onmessage=null;
  try {
    const login=await beginMail(config,data);
    self.onmessage=async event=>{
      self.onmessage=null;
      try {
        const result=await collectMail(login,event.data);
        self.postMessage(result,{transfer:result.items.map(item=>item.raw.buffer)});
      } catch (error) {self.postMessage({error:errorCode(error)});}
      self.close();
    };
    self.postMessage(login);
  } catch (error) {self.postMessage({error:errorCode(error)}); self.close();}
};
