import { himalayasSource } from './himalayas.mjs';
import { rfjSource } from './rfj.mjs';

export const sources = [
  { id: 'remotive', minMinutes: 370, name: 'Remotive', endpoint: 'https://remotive.com/api/remote-jobs', host: 'remotive.com', rights: 'https://remotive.com/remote-jobs/api' },
  { id: 'remote-ok', minMinutes: 110, name: 'Remote OK', endpoint: 'https://remoteok.com/api', host: 'remoteok.com', rights: 'https://remoteok.com/faq' },
  { id: 'jobicy', name: 'Jobicy', endpoint: 'https://jobicy.com/api/jobs', host: 'jobicy.com', rights: 'https://jobicy.com/jobs-rss-feed', maxPages: 15, minMinutes: 70 },
  { id: 'wwr', name: 'We Work Remotely', endpoint: 'https://weworkremotely.com/remote-jobs.rss', host: 'weworkremotely.com', rights: 'https://weworkremotely.com/remote-job-rss-feed', minMinutes: 70 },
  // First-party display only. Never include their rows in a Git snapshot.
  { ...himalayasSource, siteOnly:true },
  { ...rfjSource, siteOnly:true },
];
