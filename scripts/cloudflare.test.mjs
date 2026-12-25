import assert from 'node:assert/strict';
import { buildOrigins, checkReleaseBranch } from './origin.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Worker config only serves built assets and preserves HTTP 404', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.equal(config.name, 'job-agent');
  assert.deepEqual(config.previews, {}, 'Wrangler preview requires a block even without bindings');
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.not_found_handling, '404-page');
  assert.equal(config.main, undefined);
  assert.equal(config.assets.run_worker_first, undefined);
  assert.equal(config.routes, undefined);
});

test('only the production Worker defaults to the exact public AspirantsForYou origin', () => {
  const release = { WORKERS_CI:'1', WORKERS_CI_BRANCH:'careerkit/migration' };
  const url = 'https://job-agent.madhukambampatiqat.workers.dev';
  assert.deepEqual(buildOrigins(release), { origin:url, siteOrigin:url });
  assert.equal(buildOrigins({ ...release, WORKERS_CI_BRANCH:'main' }).siteOrigin, '');
  assert.equal(buildOrigins({ CF_PAGES:'1', CF_PAGES_BRANCH:'careerkit/migration' }).siteOrigin, '');
  assert.equal(buildOrigins({ ...release, CAREERKIT_ORIGIN:'https://approved.example' }).siteOrigin, 'https://approved.example');
  assert.deepEqual(buildOrigins({}), { origin:'', siteOrigin:'http://127.0.0.1:4173' });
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
