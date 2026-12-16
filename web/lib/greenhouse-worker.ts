import { getGreenhouseDescription } from './greenhouse.mjs';

// A single use, isolated fetch. No access to the page, resume or answers.
// The Worker response policy permits only the Greenhouse public board API.
self.onmessage = async ({data})=>{
  self.onmessage=null;
  try {
    self.postMessage(await getGreenhouseDescription(data));
  } catch (error) {
    self.postMessage({error:error instanceof Error ? error.message : 'Unable to load this posting.'});
  }
};
