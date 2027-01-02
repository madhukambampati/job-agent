import React,{useRef,useState} from 'react';
import {sealProfiles,unlockProfiles,vaultLimit} from './lib/profile-vault.mjs';
import {download} from './lib/local.mjs';

import type {Directory} from './profile';
export function Vault({directory,preview}:{directory:Directory,preview:(data:Directory|null)=>void}){
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const secret=useRef<HTMLInputElement>(null);
  const confirm=useRef<HTMLInputElement>(null);
  const generation=useRef(0);
  function reset(){
    generation.current++;
    for(const field of [secret,confirm]) if(field.current) field.current.value='';
    setBusy(false);
  }
  React.useEffect(()=>()=>{generation.current++;},[]);
  async function operate(file?:File){
    if(busy) return;
    const pass=secret.current?.value??'';
    if(!file && pass!==confirm.current?.value) return setNote('The two passphrases differ.');
    const run=++generation.current;
    setBusy(true);setNote('Working locally…');preview(null);
    try {
      if(file){
        if(file.size>vaultLimit) throw Error('Encrypted backup exceeds the size limit.');
        const data=await unlockProfiles(new Uint8Array(await file.arrayBuffer()),pass);
        if(run!==generation.current)return;
        preview(data);setNote('Unlocked. Review profiles before restoring.');
      }else{
        const bytes=await sealProfiles(directory,pass);
        if(run!==generation.current)return;
        download('aspirantsforyou-profiles.afy',bytes,'application/octet-stream');
        setNote('Encrypted backup created from saved profiles.');
      }
    }catch(error){
      if(run===generation.current)setNote(error instanceof Error?error.message:'Could not open encrypted backup.');
    }finally{if(run===generation.current)reset();}
  }
  return <details onToggle={e=>{if(!e.currentTarget.open){reset();setNote('');}}}>
    <summary>Encrypted backup for another device</summary>
    <p>Protect the exported file with a unique passphrase. Keep it safe. We cannot recover it. Browser storage stays local and unencrypted. No account or upload.</p>
    <label>Backup passphrase<input type="password" autoComplete="off" maxLength={256} ref={secret} disabled={busy}/></label>
    <label>Repeat for export<input type="password" autoComplete="off" maxLength={256} ref={confirm} disabled={busy}/></label>
    <button type="button" disabled={busy} onClick={()=>void operate()}>Save encrypted backup</button>
    <label>Unlock a backup<input type="file" accept=".afy" disabled={busy} onChange={e=>{
      const file=e.target.files?.[0];e.target.value='';if(file)void operate(file);
    }}/></label>
    <p role="status">{note}</p>
  </details>;
}
