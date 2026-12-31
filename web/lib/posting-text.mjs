// Plain text from one public posting's HTML. Shared by the Greenhouse import
// and the owner's private service.
import { decodeFeedText } from '../../scripts/feed-text.mjs';

export class PostingError extends Error {}
export const closed = 'This Greenhouse job may have closed or expired. Check the original posting before continuing.';
export const invalid = 'Greenhouse did not return a readable job description. Check the posting and paste the description here.';

// Quoted attribute values can contain '>' and must never leak into a match.
function tagEnd(html,start) {
  let quote='';
  for (let i=start;i<html.length && i<=start+16_384;i++) {
    const char=html[i];
    if (quote) { if (char===quote) quote=''; }
    else if (char==='"' || char==="'") quote=char;
    else if (char==='>') return i;
  }
  throw new PostingError(invalid);
}

function hidden(attrs) {
  for (const [,key,double,single,plain] of attrs.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'">]+)))?/g)) {
    const value=double??single??plain??'';
    if (/^(?:hidden|inert)$/i.test(key) ||
        (/^aria-hidden$/i.test(key) && /^true$/i.test(value)) ||
        (/^style$/i.test(key) && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(value))) return true;
  }
  return false;
}

// Treat escaped HTML as text, never a document. Discard markup attributes
// and non-posting containers. Never load an image, frame, stylesheet or URL.
export function descriptionText(value) {
  if (typeof value!=='string') throw new PostingError(invalid);
  const html=decodeFeedText(value.replace(/&(?:amp;)?#(?:0*(?:9|10|13)|x0*[9ad]);/ig,'\n'));
  const suppress=/^(?:script|style|template|svg|iframe|object|noscript|form|label|fieldset|button|textarea|select|dialog|canvas)$/;
  const lines=/^(?:h[1-6]|p|ul|ol|li|div|br|hr|section|tr|td|th|article|blockquote)$/;
  const empty=/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
  let start=0, blocked='', depth=0, text='';
  const markup=/<!--|<\/?[a-z][a-z0-9:-]*\b/ig;
  for (let match; (match=markup.exec(html));) {
    if (!blocked) text+=html.slice(start,match.index);
    const comment = match[0]==='<!--';
    const end=comment ? html.indexOf('-->',markup.lastIndex) : tagEnd(html,markup.lastIndex);
    if (end<0 || end-markup.lastIndex>16_384) throw new PostingError(invalid);
    const attrs=html.slice(markup.lastIndex,end);
    start=markup.lastIndex=end+(comment ? 3 : 1);
    if (comment) continue;
    const closing=match[0][1]==='/';
    const tag=match[0].slice(closing?2:1).toLowerCase();
    if (blocked) {
      if (tag===blocked) {
        depth+=closing?-1:1;
        if (!depth) blocked='';
      }
      continue;
    }
    if (lines.test(tag)) text+='\n';
    if (!closing && !empty.test(tag) && (suppress.test(tag) || hidden(attrs))) {
      blocked=tag; depth=1;
    }
  }
  if (blocked) throw new PostingError(invalid);
  const result=(text+html.slice(start)).replace(/[\t\r ]+/g,' ').replace(/ *\n[ \n]*/g,'\n').trim();
  if (result.length<30 || result.length>100_000 || /[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069\ufffd]/.test(result))
    throw new PostingError(invalid);
  if (/\b(?:this (?:job|position|posting|opening) (?:is (?:closed|no longer available)|has (?:closed|expired|been filled))|no longer accepting applications)\b/i.test(result))
    throw new PostingError(closed);
  return result;
}
