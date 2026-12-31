import assert from 'node:assert/strict';
import { buildOrigins, checkReleaseBranch } from './origin.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Worker config serves built assets, limits code to one-tap paths and preserves HTTP 404', () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.equal(config.name, 'job-agent');
  assert.deepEqual(config.previews, {}, 'Wrangler preview requires a block even without bindings');
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.not_found_handling, '404-page');
  // Only the owner's private one-tap paths run code. Every other path is a static file.
  assert.equal(config.main, './cloud/worker.mjs');
  assert.deepEqual(config.assets.run_worker_first, ['/cloud/*']);
  assert.match(config.vars.PAIR_HASH, /^(?:[a-f\d]{64})?$/, 'only a hash of the one-time code is public');
  assert.deepEqual(Object.keys(config.vars), ['PAIR_HASH']);
  assert.deepEqual(config.triggers, { crons:['17 */2 * * *'] });
  assert.doesNotMatch(JSON.stringify(config), /deploy_hooks/, 'the build address is a secret');
  assert.equal(config.observability.enabled, false);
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
