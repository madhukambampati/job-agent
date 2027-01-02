// Binary v1: authenticated header (version, random 16-byte salt, 12-byte IV),
// ciphertext and 128-bit authentication tag. Parameters are fixed per version.
import {backupLimit,exportProfiles,importProfiles} from './profiles.mjs';
const utf8=new TextEncoder();
const magic=utf8.encode('AFY-VAULT-1:');
const offset=magic.length+28;
export const vaultLimit=backupLimit+offset+16;

async function keyFor(passphrase,header,usage) {
  if(typeof passphrase!=='string'||passphrase.trim().length<12||passphrase.length>256)
    throw Error('Use a passphrase of 12 to 256 characters.');
  const base=await crypto.subtle.importKey('raw',utf8.encode(passphrase),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:header.slice(magic.length,offset-12),
    iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,[usage]);
}
const parameters=header=>({name:'AES-GCM',iv:header.slice(offset-12),additionalData:header,tagLength:128});
export function vaultEnvelope(bytes) {
  return bytes instanceof Uint8Array && bytes.length>offset+16 && bytes.length<=vaultLimit &&
    magic.every((value,i)=>value===bytes[i]);
}
export async function sealProfiles(directory,passphrase) {
  const data=utf8.encode(exportProfiles(directory));
  const header=crypto.getRandomValues(new Uint8Array(offset));
  header.set(magic);
  const key=await keyFor(passphrase,header,'encrypt');
  const ciphertext=await crypto.subtle.encrypt(parameters(header),key,data);
  const bytes=new Uint8Array(offset+ciphertext.byteLength);
  bytes.set(header);bytes.set(new Uint8Array(ciphertext),offset);
  return bytes;
}
export async function unlockProfiles(bytes,passphrase) {
  if(!vaultEnvelope(bytes)) throw Error('Choose an encrypted AspirantsForYou profile backup.');
  const header=bytes.slice(0,offset);
  const key=await keyFor(passphrase,header,'decrypt');
  try {
    const data=await crypto.subtle.decrypt(parameters(header),key,bytes.slice(offset));
    return importProfiles(new TextDecoder('utf-8',{fatal:true}).decode(data));
  } catch { throw Error('Cannot unlock this backup. Check the passphrase and file.'); }
}
