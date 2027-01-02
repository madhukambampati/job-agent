import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLeverDirectory,leverDirectory,publishedOpening} from '../web/lib/lever-route.mjs';
const posting='https://jobs.lever.co/workshop/11111111-2222-4333-8444-555555555555';
const entry={posting,intake:'https://hiring.example.test/jobs/demo',approval:'TEST-1',expires:'2099-01-01T00:00:00.000Z'};
test('Only an exact reviewed public URL can select an intake, never an ambiguous alias',()=>{
  const directory=buildLeverDirectory([entry]);
  assert.equal(leverDirectory.forPosting(posting),undefined);
  assert.equal(directory.forPosting(posting+'/apply').intake,entry.intake);
  assert.equal(directory.identity(entry.intake),posting);
  for(const url of [posting+'?x=1',posting+'#other',posting.replace('workshop','else'),posting.replace('jobs.','jobs.eu.')])
    assert.equal(directory.forPosting(url),undefined);
  for(const extra of [{...entry,posting:posting.replace('workshop','else')},{...entry,intake:entry.intake+'1'}])
    assert.throws(()=>buildLeverDirectory([entry,extra]));
  assert.throws(()=>buildLeverDirectory([{...entry,posting:posting+'/apply'}]));
});
test('Published intake lookup refuses mismatched releases, ambiguity and missing grants',async()=>{
  const feed={indexes:{worldwide:'search'},segments:{worldwide:['detail']}};
  const job={applyUrl:entry.intake,id:'a',source:'Board',title:'QA',company:'Example',sourceId:'demo',verified:1};
  const listing={...job,detailPath:'detail'};
  const resolve=(index,rows,allowed=true)=>publishedOpening(entry,feed,key=>key==='search'?index:rows,()=>allowed);
  assert.equal(await resolve([listing],[job]),job);
  assert.equal(await resolve([listing],[job],false),undefined);
  for(const index of [[],[listing,listing],[{...listing,detailPath:'wrong'}]])
    assert.equal(await resolve(index,[job]),undefined);
  for(const rows of [[],[job,job],[{...job,company:'Another'}],[{...job,id:'b'}],[{...job,applyUrl:'https://example.test'}]])
    assert.equal(await resolve([listing],rows),undefined);
});
