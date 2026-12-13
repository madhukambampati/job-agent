import assert from 'node:assert/strict';
import { buildOrigins, checkReleaseBranch } from './origin.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Worker config only serves built assets and preserves HTTP 404', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.equal(config.name, 'job-agent');
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.not_found_handling, '404-page');
  assert.equal(config.main, undefined);
  assert.equal(config.assets.run_worker_first, undefined);
  assert.equal(config.routes, undefined);
});

for (const [flag, branch] of [['WORKERS_CI','WORKERS_CI_BRANCH'], ['CF_PAGES','CF_PAGES_BRANCH']]) {
  test(flag + ' rejects other branches before collection and keeps pairing opt-in', () => {
    const env = { [flag]:'1' };
    assert.throws(() => checkReleaseBranch({ ...env, [branch]:'main' }), /careerkit\/migration/);
    assert.throws(() => checkReleaseBranch(env), /careerkit\/migration/);
    checkReleaseBranch({ ...env, [branch]:'careerkit/migration' });
    assert.equal(buildOrigins(env).siteOrigin, '');
    assert.equal(buildOrigins({ ...env, CAREERKIT_ORIGIN:'https://approved.example/' }).siteOrigin, 'https://approved.example');
    assert.throws(() => buildOrigins({ ...env, CAREERKIT_ORIGIN:'https://example.org/path' }));
  });
}
