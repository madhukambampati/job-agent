// Pinpoint is a manual destination. An exact URL identifies a public link,
// never permission to read the page, autofill or submit.
export const pinpointHost = hostname => /(?:^|\.)(?:pinpointhq\.com|lifeatvena\.com)\.?$/i.test(hostname);
const publicHost = /^(?:www\.)?lifeatvena\.com$|^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pinpointhq\.com$/;
const path = /^\/(?:[a-z]{2}(?:-[a-zA-Z]{2})?\/)?postings\/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})(\/applications\/new)?\/?$/;

export function pinpointLink(url) {
  if (typeof url!=='string' || !URL.canParse(url)) return null;
  const {origin,hostname,pathname,port}=new URL(url);
  if (port || origin+pathname!==url || !url.startsWith('https://') || !publicHost.test(hostname) ||
      /^(?:app|api|admin|auth|login|sso|www)\.pinpointhq\.com$/.test(hostname)) return null;
  const match=path.exec(pathname);
  return match ? {id:match[1],form:Boolean(match[2])} : null;
}

export function pinpointGuidance(link) {
  const title='Pinpoint · Manual application. ';
  if (link?.form) return title + 'Check the job and employer, paste your details and attach your chosen files. Review and submit on Pinpoint. Record the result in Tracker. The extension cannot fill, send or verify this form.';
  const step=link ? 'Open the employer’s form to add your details and attach your files.' : 'Check the posting before entering your details.';
  return title + step + ' The extension cannot read or submit this page.';
}
