import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const extensionChecksum = bytes => createHash('sha256').update(bytes).digest('hex');

// Accept only an expected digest, never a path supplied by a checksum file.
export async function verifyExtension(path = 'dist/aspirantsforyou-extension.zip', expected) {
  const line = expected ?? await readFile(path + '.sha256','utf8');
  const match = /^([a-f\d]{64})(?:  aspirantsforyou-extension\.zip)?$/i.exec(line.trim());
  if (!match) throw new Error('Invalid AspirantsForYou extension checksum.');
  const digest = extensionChecksum(await readFile(path));
  if (digest !== match[1].toLowerCase()) throw new Error('Extension ZIP failed SHA-256 verification.');
  return digest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Verified AspirantsForYou extension SHA-256', await verifyExtension(process.argv[2],process.argv[3]));
}
