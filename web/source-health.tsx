import React from 'react';
import { postedTime } from './lib/jobs.mjs';
import { sourceHealthRows } from './lib/source-health.mjs';
import './source-health.css';

const format = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function CheckTime({value}:{value:string|null}) {
  if (!value) return <>Unknown</>;
  const date = new Date(postedTime(value));
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>{format.format(date)}</time>;
}

export default function SourceHealth({manifest}:{manifest:any}) {
  const rows = sourceHealthRows(manifest);
  if (!rows.length) return <p>Source details are unavailable for this release.</p>;
  return <section aria-label="Source health" className="source-health">
    <h2>Source health</h2>
    <p>Worldwide jobs after duplicates and known expirations are removed. Status reflects the last check. Cached jobs come from an earlier check.</p>
    <ul>
      {rows.map(({name,status,count,cached,lastSuccess,lastAttempt,legacy,reason,retryAfter,rejected,oldestVerified}) =>
        <li key={name}>
          <div className="source-name"><b>{name}</b><span>{status}</span></div>
          <div>{count===null ? 'Job count unknown' : count.toLocaleString() + (count===1 ? ' job' : ' jobs')}
            {' · '}{cached===null ? 'Cache unknown' : cached ? 'Cached jobs shown' : 'No cached jobs'}</div>
          {rejected && <div>{rejected} {rejected===1?'listing':'listings'} excluded after validation.</div>}
          {oldestVerified && <div>Oldest provider snapshot <CheckTime value={oldestVerified}/></div>}
          {reason && <div>{reason}</div>}
          {retryAfter && <div>Next permitted retry after <CheckTime value={retryAfter}/></div>}
          {legacy && lastSuccess
            ? <div>{name} last checked successfully <CheckTime value={lastSuccess}/></div>
            : <div>Last successful refresh <CheckTime value={lastSuccess}/></div>}
          <div>Last attempted refresh <CheckTime value={lastAttempt}/></div>
        </li>)}
    </ul>
  </section>;
}
