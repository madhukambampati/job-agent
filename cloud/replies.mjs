// Employer replies reported by the owner's own Gmail script. The script's key
// can read the names of companies applied to and add rows here, nothing else.
export const replyKinds = ['Interview','Offer','Assessment','Recruiter','Reply','Rejection'];
export const replyLimit = 100;
const day = 86_400_000;

export function readReplies(value, now) {
  if (!Array.isArray(value) || value.length > 40) throw new Error('Invalid replies.');
  return value.map(row => {
    const {id,company,kind,at} = row ?? {};
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !replyKinds.includes(kind) ||
        typeof company !== 'string' || !company.trim() || company.length > 120 || /[\p{Cc}\p{Cf}]/u.test(company) ||
        !Number.isSafeInteger(at) || at < now - 10 * day || at > now + day) throw new Error('Invalid replies.');
    return {id,company:company.trim(),kind,at};
  });
}

// A reply the owner marked as done must not come back with the next check.
export function mergeReplies(saved, rows) {
  const known = new Set(saved.map(row => row.id));
  return [...rows.filter(row => !known.has(row.id) && known.add(row.id)),...saved].sort((a,b) => b.at - a.at).slice(0,replyLimit);
}
