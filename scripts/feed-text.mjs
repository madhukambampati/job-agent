const utf8 = new TextDecoder('utf-8', { fatal:true });
const windows = new TextDecoder('windows-1252');
const windowsBytes = new Map(Array.from({ length:32 }, (_, i) => {
  const byte = i + 128;
  return [windows.decode(Uint8Array.of(byte)), byte];
}));

const entities = {
  amp:'&', lt:'<', gt:'>', apos:"'", quot:'"', nbsp:'\u00a0', ndash:'–', mdash:'—', lsquo:'‘', rsquo:'’',
  ldquo:'“', rdquo:'”', copy:'©', reg:'®', trade:'™', hellip:'…', euro:'€', pound:'£', yen:'¥',
};

// Board fields can be escaped once as HTML, then again for syndication.
// Never interpret the result as markup or decode IDs and outbound links.
export function decodeFeedText(value) {
  let text = repairFeedText(value);
  for (let i = 0; i < 2 && text.includes('&'); i++) {
    text = text.replace(/&(#x[\da-f]{1,8}|#\d{1,8}|[a-z]{2,8});/gi, (match, key) => {
      key = key.toLowerCase();
      if (key[0] !== '#') return Object.hasOwn(entities, key) ? entities[key] : match;
      const code = Number(key[1] === 'x' ? '0' + key.slice(1) : key.slice(1));
      if (code < 32 || (code >= 127 && code <= 159) || (code >= 0xd800 && code <= 0xdfff) || code > 0x10ffff)
        return '�';
      return String.fromCodePoint(code);
    });
  }
  return repairFeedText(text).replaceAll('\u00a0', ' ');
}

// Repair complete UTF-8 sequences that a source already decoded as Latin-1 or Windows-1252.
export function repairFeedText(value) {
  return value.replace(/[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]{1,3}/g, sequence => {
    const bytes = Array.from(sequence, char => windowsBytes.get(char) ?? char.charCodeAt(0));
    try { return utf8.decode(Uint8Array.from(bytes)); }
    catch { return sequence; }
  });
}
