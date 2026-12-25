import {version as extensionVersion} from '../extension/manifest.json';
import SubmissionAccess from './submission-access';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Download, ShieldCheck } from 'lucide-react';
import { issues, supportPages } from './lib/support.mjs';
import { jobLanding } from './lib/landing.mjs';
import './support.css';

const hash = document.querySelector<HTMLMetaElement>('meta[name="careerkit-extension-sha256"]')?.content;
const collections = document.querySelector<HTMLMetaElement>('meta[name="careerkit-collections"]')?.content.split(' ') ?? [];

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

function ExtensionGuide() {
  return <section id="extension" className="support-extension">
    <h2>Install the optional desktop extension</h2>
    <p>Use desktop Chrome on your own device. The {extensionVersion} ZIP connects only to this AspirantsForYou home, Jobs, Apply and Autopilot. It uses active-tab access, scripting and local storage. It has no permanent employer access.</p>
    <a className="primary" href="/aspirantsforyou-extension.zip" download><Download size={16}/> Download extension ZIP</a>
    <ExtensionIntegrity/>
    <SubmissionAccess guide/>
    <details><summary>Check the file from a terminal</summary>
      <p>Open your Downloads folder in a terminal and use the command for your device. Compare all 64 characters with the SHA-256 above. Letter case does not matter.</p>
      <p>Windows PowerShell</p><code>Get-FileHash -Algorithm SHA256 aspirantsforyou-extension.zip</code>
      <p>macOS</p><code>shasum -a 256 aspirantsforyou-extension.zip</code>
      <p>Linux</p><code>sha256sum aspirantsforyou-extension.zip</code>
      <p>A match checks file integrity against this build. It cannot independently authenticate the website.</p>
    </details>
    <ol>
      <li>When the checksum matches, extract the ZIP into a folder you can keep.</li>
      <li>Open <code>chrome://extensions</code> and enable Developer mode. Choose Load unpacked and select the folder containing <code>manifest.json</code>.</li>
      <li>Upgrading an unpacked copy? Back up your extension profile and review records first. Replace the files in the same folder and select Reload in Chrome. Reopen Jobs and look for “Extension connected”. Choose Test autofill for a local practice form. It uses example data and sends nothing.</li>
      <li>In Jobs, choose Apply on a direct listing. With a resume, AspirantsForYou drafts both documents and fills your local details. A title-only draft has no score. Select Change resume or job description to add text or request a permitted import.</li>
      <li>To take those drafts to the extension, check the evidence and choose which answers to include. Choose With extension, confirm accuracy and select Continue with AspirantsForYou. Employers can read values as soon as they are filled.</li>
      <li>If you started on a compatible employer page, choose <strong>Apply</strong> in the toolbar. Select a saved resume or provide one when prompted. Check the job text, both documents and the destination. On the matching form, choose Apply to check the fields, then <strong>Approve and fill</strong>. You submit the application yourself.</li>
      <li>For a public posting on Greenhouse, Lever, Ashby, Workday, SmartRecruiters or iCIMS, open the extension on the posting. Where allowed, approve reading its visible job details once. Keep the public link to return to that tab. Select Import this job. Review the imported text, estimated match and drafts. If the layout is unsupported, paste the description manually.</li>
      <li>On a permitted Greenhouse, Lever or Ashby form, open the extension. Check the destination, fields and attachments. Choose <strong>Fill selected fields</strong>. Review the result and submit on the employer’s site. Workday, SmartRecruiters and iCIMS require manual completion. Use your browser password manager for sign-in and enter any codes directly on the employer page.</li>
      <li>For a matched review, open Applications and choose <strong>Send update to Tracker</strong> in the extension. Confirm the correct job and status. If you submitted without seeing a receipt, mark the submission unverified and check with the employer before trying again.</li>
    </ol>
    <p>If the portal is unsupported, enter the answers yourself and upload your reviewed files. To remove the extension, use Remove on <code>chrome://extensions</code>.</p>
  </section>;
}

export default function Support({path}:{path:string}) {
  const route = path.replace(/\/+$/,'') as keyof typeof supportPages;
  const page = supportPages[route];
  useEffect(() => {
    if (location.hash === '#extension') document.getElementById('extension')?.scrollIntoView();
  }, []);
  if (!page) return null;
  return <div className="wrap support">
    <nav aria-label="Support pages">{Object.entries(supportPages).map(([href,content]) =>
      <a key={href} href={href+'/'} aria-current={route === href ? 'page' : undefined}>{href === '/faq' ? 'FAQ' : content.title}</a>)}</nav>
    <article>
      <h1>{page.title}</h1><p className="support-intro">{page.intro}</p>
      {route === '/contact' && <a className="primary" href={issues} target="_blank" rel="noopener noreferrer">Open public issues on GitHub <ArrowUpRight size={16}/></a>}
      {page.sections.map(([title,body]) => route === '/faq'
        ? <details key={title}><summary>{title}</summary><p>{body}</p></details>
        : <section key={title}><h2>{title}</h2><p>{body}</p></section>)}
      {route === '/help' && <>
        <ExtensionGuide/>
        {collections.some(href => jobLanding(href)) && <section><h2>Explore job collections</h2>
          <div className="support-links">{collections.map(href => {
            const page = jobLanding(href);
            return page && <a key={href} href={href+'/'}>{page.title}</a>;
          })}</div>
        </section>}
      </>}
    </article>
  </div>;
}
