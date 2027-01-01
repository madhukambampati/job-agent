import { boardCandidates, filterCandidates, rankBoards, rankJobs } from './autopilot.mjs';
import { prepareApplication, letterDate } from './application.mjs';
import { checkClaims } from './fact-ledger.mjs';
import { criterionLabel, scoreResume } from './scoring.mjs';

// This worker receives text and public records only. Network requests are
// confined to the validated public feed loader outside the worker.
self.onmessage = ({data}) => {
  const { jobs, options, phase, name } = data;
  try {
    if (phase === 'index') {
      const { matches, reasons, pending } = filterCandidates(jobs, options);
      // Return offsets so the UI can display the original public index
      // entries without cloning or storing thousands of unscored rows.
      const offsets=new Map(jobs.map((job,index)=>[job,index]));
      const boards=boardCandidates(jobs,options).slice(0,100).map(job=>offsets.get(job));
      self.postMessage({ boards, pending:pending.map(job=>offsets.get(job)), matches:matches.map(job => [job.id,job.detailPath,job.applyUrl,job.company,job.title,job.source,job.sourceId]), reasons });
      return;
    }
    if (phase === 'boards') {
      self.postMessage(rankBoards(jobs,options));
      return;
    }
    const result = rankJobs(jobs, options);
    const cards = result.matches.map(row => {
      const {title, company, description} = row.job;
      const report = scoreResume(options.resume, description, title);
      const evidence = report.breakdown.filter(item => item.evidence).map(item => [criterionLabel(item),item.source,item.evidence]);
      const input = {resume:options.resume,description,title,company,name,letterDate:letterDate()};
      let draft = prepareApplication(input);
      // Nothing unsupported is queued. Keep the original resume if a check fails.
      if (checkClaims({resume:options.resume,text:draft.resumeText,allow:[title,company,name ?? '']}).unsupported.length) draft = prepareApplication({...input,tailoring:'off'});
      return {...row, evidence, reasons:report.reasons, draft};
    });
    self.postMessage({cards, total:result.total, below:result.reasons.score, closest:result.closest, bestBelow:result.bestBelow,
      capped:result.reasons.capped});
  } catch {
    self.postMessage({ error:true });
  }
};
