import React from 'react';
import { validatePartners } from '../extension/employer-target.mjs';
import { partners, fixture } from '../extension/partners.mjs';

const approved=validatePartners(partners,fixture);

export default function SubmissionAccess({guide=false}:{guide?:boolean}) {
  const active=approved.filter(row=>Date.parse(row.expires)>Date.now());
  return <details className="submission-access">
    <summary>Automatic submission · {active.length ? 'Check eligible employers':'No approved employers yet'}</summary>
    {active.length ? <>
      <p>Only the employers below can receive a batch. Each job still needs a current permission check.</p>
      <ul>{active.map(({company,origin,expires})=><li key={origin}>{company} · {origin} · until <time dateTime={expires}>{new Date(expires).toLocaleString()}</time></li>)}</ul>
      <p>For an eligible job, review your documents and contact details, save the Tracker record and export the application. In the desktop extension, open <strong>Profile, origins and queue → Automatic submission</strong> to select and authorize a batch. Keep that tab open.</p>
    </> : <p>For now, submit each application on the employer’s site. CareerKit can prepare your documents and help fill permitted forms. A direct link or permission to fill a form doesn’t give CareerKit permission to send it.</p>}
    {guide ? <p>Employers can read the <a href="https://github.com/madhukambampati/job-agent/blob/careerkit/migration/EMPLOYER_PROTOCOL.md" target="_blank" rel="noopener noreferrer">integration requirements</a>. Please keep agreements, applicant information and credentials private.</p>
       : <a href="/help/#extension">How to apply with the Chrome extension</a>}
  </details>;
}
