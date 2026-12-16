// Disposable employer grants for queue tests only. The production registry
// stays unchanged. Teardown matters because node runs these tests in-process.
import { employerSource } from './employer-source.mjs';
import { sources } from './sources.mjs';

export function atsFixture(t, job, platform='greenhouse') {
  const board='test-'+Buffer.from(job.company).toString('hex').slice(0,56);
  const source=employerSource({board,platform,company:job.company,enabled:true,commercialReuse:true,
    staticSnapshots:true,rights:'https://example.test/license',reviewed:'2026-12-12',minMinutes:180});
  sources.push(source);
  t.after(()=>{
    const index=sources.indexOf(source);
    if (index>=0) sources.splice(index,1);
  });
  const token=Buffer.from(String(job.id)).toString('hex').slice(-10);
  const sourceId=platform==='greenhouse'? String(1000000+parseInt(token,16)) : '12345678-aaaa-aaaa-aaaa-'+token.padStart(12,'0');
  return {...job,directEmployer:true,verified:job.verified??job.posted??new Date().toISOString(),source:source.name,sourceId,
    applyUrl:'https://'+source.host+'/'+board+'/'+(platform==='greenhouse'?'jobs/':'')+sourceId};
}
