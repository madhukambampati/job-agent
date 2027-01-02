import {getFeedFile,validFeed,feedSignal} from './public-feed';
import {leverDirectory,publishedOpening} from './lever-route.mjs';
import {singleTarget} from './single-delivery.mjs';

// Resolve only a release-pinned vacancy against the site's current, authorized
// publication. No applicant data or pasted URL is sent to a job board.
export async function findPublication(link:string,signal:AbortSignal) {
  const binding=leverDirectory.forPosting(link);
  if(!binding || !(Date.now()<Date.parse(binding.expires))) return;
  const response=await fetch('/feed/index.json',{signal:feedSignal(signal),credentials:'omit',redirect:'error',cache:'no-store'});
  if(!response.ok) return;
  const feed=await response.json();
  if(!validFeed(feed)) return;
  return publishedOpening(binding,feed,(file:string)=>getFeedFile(file,signal),singleTarget);
}
