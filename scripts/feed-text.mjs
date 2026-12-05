const utf8 = new TextDecoder('utf-8', { fatal:true });
const windows = new TextDecoder('windows-1252');
const windowsBytes = new Map(Array.from({ length:32 }, (_, i) => {
  const byte = i + 128;
  return [windows.decode(Uint8Array.of(byte)), byte];
}));

// Repair complete UTF-8 sequences that a source already decoded as Latin-1 or Windows-1252.
export function repairFeedText(value) {
  return value.replace(/[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]{1,3}/g, sequence => {
    const bytes = Array.from(sequence, char => windowsBytes.get(char) ?? char.charCodeAt(0));
    try { return utf8.decode(Uint8Array.from(bytes)); }
    catch { return sequence; }
  });
}
