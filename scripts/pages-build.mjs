import { readFile } from 'node:fs/promises';
import { refresh } from './refresh.mjs';
import { spawnSync } from 'node:child_process';

// Pages runs this on the dedicated release branch. A failed collection or
// validation fails the deployment so the last successful site keeps serving.
if (process.env.CF_PAGES && process.env.CF_PAGES_BRANCH !== 'careerkit/migration') {
  throw new Error('This build is only for the CareerKit branch. Disable preview builds for unrelated branches.');
}
const feed = JSON.parse(await readFile('public/feed/index.json','utf8'));
const age = Date.now() - Date.parse(feed.refreshed);
if (age < 0 || !Number.isFinite(age) || age >= 6 * 3_600_000) await refresh();
else console.log('Using the recent validated public snapshot from ' + feed.refreshed);
for (const args of [['run','typecheck'],['test'],['run','build']]) {
  const result = spawnSync('npm',args,{stdio:'inherit'});
  if (result.status !== 0) process.exit(result.status || 1);
}
