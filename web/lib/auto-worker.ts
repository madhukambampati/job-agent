import { filterCandidates, rankJobs } from './autopilot.mjs';
import { prepareApplication } from './application.mjs';
import { criterionLabel, scoreResume } from './scoring.mjs';

// This worker receives text and public records only. Network requests are
// confined to the validated public feed loader outside the worker.
self.onmessage = ({data}) => {
  const { jobs, options, phase, name } = data;
  try {
    if (phase === 'index') {
      const { matches, reasons } = filterCandidates(jobs, options);
      self.postMessage({ matches:matches.map(job => [job.id,job.detailPath,job.applyUrl,job.company,job.title,job.source,job.sourceId]), reasons });
      return;
    }
    const result = rankJobs(jobs, options);
    const cards = result.matches.map(row => {
      const {title, company, description} = row.job;
      const report = scoreResume(options.resume, description, title);
      const evidence = report.breakdown.filter(item => item.evidence).map(item => [criterionLabel(item),item.source,item.evidence]);
      const draft = prepareApplication({resume:options.resume,description,title,company,name});
      return {...row, evidence, reasons:report.reasons, draft};
    });
    self.postMessage({cards, total:result.total, below:result.reasons.score, bestBelow:result.bestBelow,
      capped:result.reasons.capped});
  } catch {
    self.postMessage({ error:true });
  }
};
