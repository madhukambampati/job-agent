/** Build-time approval only. No URL, browser preference or remote configuration can enable these.
 * Redaction also requires independent object, metadata and rendered-output review. */
export const releaseFlags = {
  "redact-pdf": true,
} as const;

export function enabled(id: string): boolean {
  return !Object.hasOwn(releaseFlags, id) || releaseFlags[id as keyof typeof releaseFlags];
}
