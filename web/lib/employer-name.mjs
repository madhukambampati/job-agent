const normalized = text => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,' ').trim();
const key = text => normalized(text).replace(/ (?:inc|ltd|llc|corp|limited|incorporated)$/,'');
const compact = text => normalized(text).replace(/ /g,'');

/**
 * Some direct listings carry only the employer's board name, such as
 * "telus-digital". The posting page then shows a different brand name. Accept
 * that name only when the listing's label is the board in this exact link.
 * The caller must already have matched the full posting link and job title.
 * @param {string} shown @param {string} listed @param {string} link
 */
export function employerMatches(shown, listed, link) {
  if (key(shown)===key(listed)) return true;
  if (!URL.canParse(link)) return false;
  const {hostname,pathname}=new URL(link);
  if (!/^(?:(?:job-)?boards(?:\.eu)?\.greenhouse\.io|jobs(?:\.eu)?\.lever\.co|jobs\.ashbyhq\.com)$/.test(hostname)) return false;
  const board=compact(pathname.split('/')[1] ?? '');
  return board.length>1 && board===compact(listed);
}
