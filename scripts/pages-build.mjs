import { checkReleaseBranch } from './origin.mjs';
import { prepareWorkerFeed } from './deployed-feed.mjs';
import { spawnSync } from 'node:child_process';

// Workers Builds and Pages both run this before publishing static files.
// Reject unrelated branches before contacting any job source.
checkReleaseBranch(process.env);
if (process.env.WORKERS_CI === '1') await prepareWorkerFeed();
for (const args of [['run','typecheck'],['test'],['run','build']]) {
  const result = spawnSync('npm',args,{stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status || 1);
}
