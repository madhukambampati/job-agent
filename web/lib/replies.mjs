import {call} from './one-tap.mjs';
import {companyNames} from '../../cloud/history.mjs';

// Reply alerts run in the applicant's own Google account. This page only writes
// the script's settings. Mail text never reaches this site.
export const manifest = JSON.stringify({
  timeZone:'America/Toronto',exceptionLogging:'STACKDRIVER',runtimeVersion:'V8',
  dependencies:{enabledAdvancedServices:[{userSymbol:'Gmail',version:'v1',serviceId:'gmail'}]},
  oauthScopes:['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/script.send_mail',
    'https://www.googleapis.com/auth/script.external_request','https://www.googleapis.com/auth/script.scriptapp'],
},null,2);

const clean = value => typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu,' ').trim().slice(0,120) : '';
export function appliedCompanies(records) {
  const seen = new Set();
  return records.filter(item => item.status !== 'Saved').map(item => clean(item.company)).filter(name => {
    const id = [...companyNames(name)][0];
    return id && !seen.has(id) && seen.add(id);
  }).slice(0,500);
}
/** @param {string} source @param {{site:string,key?:string,companies?:string[]}} settings */
export function replyScript(source,{site,key = '',companies = []}) {
  const value = JSON.stringify({site,key,companies},null,2).replaceAll('\u2028','').replaceAll('\u2029','');
  // A function keeps "$" in a company name from being read as a pattern.
  return source.replace('__SETTINGS__',() => value);
}

export const readReplies = signal => call('GET','replies',undefined,signal);
export const replyKey = async () => (await call('POST','replies/key',{})).key;
export const stopReplies = () => call('DELETE','replies/key');
export const doneReply = id => call('POST','replies/done',{id});
