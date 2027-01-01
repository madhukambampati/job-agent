import { getGreenhouseDescription } from './greenhouse.mjs';
import { readPostingContact, readPostingLink } from './posting-contact.mjs';

// A single use, isolated fetch. No access to the page, resume or answers.
// The Worker response policy permits only the Greenhouse and Ashby public boards.
self.onmessage = async ({data})=>{
  self.onmessage=null;
  try {
    if (typeof data?.contactLink==='string') {self.postMessage(await readPostingContact(data.contactLink));return;}
    if (typeof data?.postingLink==='string') {self.postMessage(await readPostingLink(data.postingLink));return;}
    const optedIn=data?.withQuestions===true && Object.hasOwn(data,'posting') && Object.keys(data).length===2;
    self.postMessage(await getGreenhouseDescription(optedIn ? data.posting : data,undefined,optedIn));
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : 'Unable to load this posting.'});
  }
};
