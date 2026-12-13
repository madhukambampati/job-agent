/** Build-time approval only. No URL, browser preference or remote configuration can enable these.
 * Redaction also requires independent object, metadata and rendered-output review. */
export const releaseFlags = {
  "aadhaar-validator": false,
  "pan-validator": false,
  "sin-validator": false,
  "totp-generator": false,
  "redact-pdf": false,
} as const;

export function enabled(id: string): boolean {
  return !Object.hasOwn(releaseFlags, id) || releaseFlags[id as keyof typeof releaseFlags];
}
