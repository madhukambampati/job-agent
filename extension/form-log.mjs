// Forms filled with "Fill this form". Kept in this extension only, so the same
// job is recognised later and can be added to Tracker by the applicant.
const limit = 200, keep = /^(?:job|req|posting|career_job|gh_jid|id$)/i;

// One address for every step of an application, without tracking values.
export function formAddress(value) {
  let url;
  try { url = new URL(value); } catch { return ''; }
  if (url.protocol !== 'https:') return '';
  const path = url.pathname.replace(/\/(?:apply|application|candidate|login)(?:\/.*)?$/i,'').replace(/\/+$/,'');
  const query = new URLSearchParams([...url.searchParams].filter(([key]) => keep.test(key)).sort(([a],[b]) => a < b ? -1 : 1)).toString();
  return url.origin + path + (query && '?' + query);
}
const text = (value,max) => String(value ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\s]+/gu,' ').trim().slice(0,max);
export const formEntry = (forms,url) => { const address = formAddress(url); return address ? (forms ?? []).find(item => item.url === address) : undefined; };

export async function logForm(tab, sent, api = chrome) {
  const url = formAddress(tab?.url);
  if (!url || url.length > 2000) return;
  return navigator.locks.request('careerkit-form-log',async () => {
    const {forms = []} = await api.storage.local.get('forms'), old = forms.find(item => item.url === url), at = new Date().toISOString();
    const entry = {id:old?.id ?? crypto.randomUUID(),url,title:old?.title || text(tab.title,150) || 'Application',at:old?.at ?? at,...((sent || old?.sent) && {sent:old?.sent ?? at})};
    await api.storage.local.set({forms:[...forms.filter(item => item !== old),entry].slice(-limit)});
    return entry;
  });
}

// The applicant says it was submitted. Tracker opens it as a draft to check and save.
export const formChoices = (forms = []) => forms.filter(item => item.sent).slice(-30).reverse().map(item => ({id:item.id,title:item.title,company:new URL(item.url).hostname,
  status:'You submitted it',receipt:JSON.stringify({version:1,kind:'careerkit-form-record',title:item.title,url:item.url,at:item.sent})}));
