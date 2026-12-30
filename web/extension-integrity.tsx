import React, {useRef,useState} from 'react';
import {ShieldCheck} from 'lucide-react';
import './extension-integrity.css';

const hash = document.querySelector<HTMLMetaElement>('meta[name="careerkit-extension-sha256"]')?.content;

export function ExtensionIntegrity() {
  const [result,setResult] = useState('');
  const revision = useRef(0);
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return <p>The checksum is available in the packaged website build.</p>;
  async function compare(file?:File) {
    const id = ++revision.current;
    setResult('');
    if (!file) return;
    if (file.size > 25*1024*1024 || !file.size) {
      setResult('This file has an unexpected size. Do not install it.');
      return;
    }
    setResult('Checking the ZIP on this device…');
    try {
      const bytes = await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const value = Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('');
      if (revision.current === id) setResult(value === hash
        ? 'Checksum matches this build.'
        : 'Checksum mismatch. Do not install this ZIP. Download the current copy and check again.');
    } catch {
      if (revision.current === id) setResult('Could not check this file. Compare the SHA-256 using the steps in Help.');
    }
  }
  return <div className="extension-integrity">
    <strong><ShieldCheck size={17}/> Extension ZIP · SHA-256</strong>
    <code>{hash}</code>
    <p>Check your downloaded ZIP here before extracting it. The file stays on your device.</p>
    <label>Verify extension ZIP<input type="file" accept=".zip,application/zip" onChange={event => void compare(event.target.files?.[0])}/></label>
    <div role="status">{result}</div>
    <a href="/aspirantsforyou-extension.zip.sha256" download>Download checksum</a>
  </div>;
}
