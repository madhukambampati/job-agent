import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectIntegrations} from './per-job-readiness.mjs';
import {mailPolicies} from './mail-provider-assets.mjs';

const headers=await readFile('public/_headers','utf8');
const worker='mail-provider-worker-local.js';
const baseline={sources:[],intakes:[],grants:[],headers,workers:[worker],callback:false};
const audit=patch=>inspectIntegrations({...baseline,...patch});

test('offline release check separates disabled providers from partial or misplaced mail permissions',()=>{
  assert.deepEqual(audit({}),{published:0,activeWebsiteGrants:0,matchingEmployers:0,outlook:false,failures:[]});
  const enabled=mailPolicies(headers,worker);
  assert.equal(audit({headers:enabled,callback:true}).outlook,true);
  for (const patch of [{headers:enabled},{callback:true},{headers:enabled,callback:true,workers:[]},
    {headers:headers.replace("connect-src 'self'","connect-src 'self' https://graph.microsoft.com")}])
    assert.ok(audit(patch).failures.length);
});

test('a website grant without both additional release permissions does not count as supported',()=>{
  const grant={origin:'https://hiring.example.test',company:'Test Workshop',approval:'TEST-WEB',expires:'2099-01-01T00:00:00.000Z'};
  const report=audit({grants:[grant],intakes:[{...grant,approval:'TEST-INTAKE'}]});
  assert.equal(report.matchingEmployers,0);
  assert.equal(report.failures.length,1);
});
