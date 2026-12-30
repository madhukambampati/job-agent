// On-demand only. No handles, source names, OAuth state or unapproved email
// contents are serialized. The caller owns the session and discards it on exit.
import { MAX_MESSAGE_BYTES, parseEmail, validateInbox } from './inbox.mjs';

const maxEntries=500, maxFiles=100, maxBytes=10*MAX_MESSAGE_BYTES;
const words=value=>' '+value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';

// Only the mail worker produces this shape. Local files always pass through
// parseEmail. Imported mail cannot arrive pre-linked or already selected.
export function reviewProviderMessages(items,saved) {
  if (!Array.isArray(items) || items.length>10) throw new Error('Invalid message list.');
  const known=new Set(saved.map(row=>row.id));
  const messages=[];
  for (const row of items) {
    validateInbox([row]);
    if (row.applicationId || row.read || row.category==='Drafts') throw new Error('Unexpected message state.');
    if (known.has(row.id)) continue;
    known.add(row.id);
    messages.push(row);
  }
  return {messages,duplicates:items.length-messages.length,skipped:0,limited:false};
}

// A suggestion is a hint for manual review, never confirmation. Avoid
// matching quoted replies, partial words or a sender address by itself.
export function suggestLink(message,roles) {
  const body=message.body.slice(0,6000).split(/\n(?:>|On [^\n]+ wrote:|-----Original Message-----)/i)[0];
  const shown=message.subject+'\n'+body;
  const text=words(shown);
  // Keep provider punctuation and case. Word normalization would equate
  // AB-123 with AB:123 and even the prefix of AB-123-456.
  const refs=new Set(shown.split(/[^\p{L}\p{N}_.:-]+/u).map(s=>s.replace(/[.:]+$/,'')));
  const sender=words(message.sender.split('<')[0].replace(/\S+@\S+/g,''));
  const candidates=[];
  for(const {id,title,company,receipt=''} of roles) {
    const companyName=words(company), role=words(title);
    const hasCompany=companyName.trim().length>=2 && (text.includes(companyName)||sender.includes(companyName));
    const hasTitle=role.trim().length>=3 && text.includes(role);
    const reference=/^[a-z0-9][a-z0-9_.:-]{5,95}$/i.test(receipt)&&/\d/.test(receipt)&&refs.has(receipt);
    if (reference || (hasCompany && hasTitle)) candidates.push({id,reference,companyName,role});
  }
  const matches=candidates.filter(row=>row.reference);
  const chosen=matches[0]??candidates[0];
  // A single receipt can distinguish repeat postings of the same title.
  // Conflicting references or different candidate roles need human choice.
  if (!chosen || matches.length>1 || (!matches.length&&candidates.length>1) ||
      candidates.some(row=>row.companyName!==chosen.companyName||row.role!==chosen.role)) return null;
  return {id:chosen.id,reason:chosen.reference?'Message mentions the recorded receipt reference.':'Message mentions both the company and job title.'};
}

// Read sequentially, skip nested folders and leave unreadable mail out of
// the review list. Never write to the selected directory or provider.
export async function scanMessages(entries,saved,options={}) {
  const {signal}=options;
  const known=new Set(saved.map(row=>row.id));
  const messages=[];
  let scanned=0, files=0, bytes=0, skipped=0, duplicates=0, limited=false;
  for await (const entry of entries) {
    signal?.throwIfAborted();
    if (++scanned>maxEntries) { limited=true;break; }
    const local='kind' in entry;
    if (local && (entry.kind!=='file'||!/\.eml$/i.test(entry.name))) continue;
    try {
      const file=local?await entry.getFile():null;
      signal?.throwIfAborted();
      // A mail export can replace files without changing size or timestamp.
      // Always compare the identity of the parsed message.
      if (++files>maxFiles) { limited=true;break; }
      const size=file?file.size:typeof entry.raw==='string'?new TextEncoder().encode(entry.raw).length:entry.raw.byteLength;
      if (!size||size>MAX_MESSAGE_BYTES) { skipped++;continue; }
      if ((bytes+=size)>maxBytes) { limited=true;break; }
      const raw=file?new Uint8Array(await file.arrayBuffer()):entry.raw;
      signal?.throwIfAborted();
      const message=await parseEmail(raw);
      if (known.has(message.id)) { duplicates++;continue; }
      known.add(message.id);
      messages.push(message);
    } catch { signal?.throwIfAborted();skipped++; }
  }
  signal?.throwIfAborted();
  return {messages,skipped,duplicates,limited};
}

// Recheck the applicant's choice against current Tracker identities. Never
// silently attach to a reassigned job or change an application status.
export function reviewedImport(selected,saved,roles,current) {
  if (!selected.length) throw new Error('Select a message after reviewing it.');
  for (const {applicationId:id} of selected) {
    if (!id) continue;
    const before=roles.filter(r=>r.id===id), now=current.filter(r=>r.id===id);
    if (before.length!==1 || now.length!==1 || ['company','title','country','url','receipt'].some(key=>(before[0][key]??'')!==(now[0][key]??'')))
      throw new Error('The linked application changed. Reload Tracker and review the link again.');
  }
  return validateInbox([...selected,...saved]);
}
