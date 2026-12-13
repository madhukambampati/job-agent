import { readFile } from 'node:fs/promises';
import { checkReleaseBranch } from './origin.mjs';
import { refresh } from './refresh.mjs';
import { spawnSync } from 'node:child_process';

// Workers Builds and Pages both run this before publishing static files.
// Reject unrelated branches before contacting any job source.
checkReleaseBranch(process.env);
const feed = JSON.parse(await readFile('public/feed/index.json','utf8'));
const age = Date.now() - Date.parse(feed.refreshed);
if (age < 0 || !Number.isFinite(age) || age >= 6 * 3_600_000) await refresh();
else console.log('Using the recent validated public snapshot from ' + feed.refreshed);
for (const args of [['run','typecheck'],['test'],['run','build']]) {
  const result = spawnSync('npm',args,{stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status || 1);
}
