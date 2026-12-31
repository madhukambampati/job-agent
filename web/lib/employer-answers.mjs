import {decideAnswers} from '../../extension/form-reader.mjs';
import {answersAt} from '../../cloud/request.mjs';
import {call,cloudTarget,readSetup,requestFor} from './one-tap.mjs';
import {companyId} from './one-tap-boards.mjs';
import {saveLocal} from './local.mjs';

// The owner answers an employer's own questions once, before applying. Answers
// stay with that employer, so a declaration never reaches another one.
const same = value => value.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g,"'").replace(/[^\p{L}\p{N}+#']+/gu,' ').trim();
const sample = 'https://job-boards.greenhouse.io/example/jobs/1';

// Up to five open Canadian roles that match the owner's search.
export const formIds = jobs => (jobs ?? []).filter(job => job.testing && job.countries?.includes('canada'))
  .flatMap(job => { const [provider,,id] = cloudTarget(job.applyUrl)?.key.split(':') ?? []; return provider === 'greenhouse' && /^\d+$/.test(id) ? [id] : []; }).slice(0,5);
export const loadForms = async (company,ids) => (await call('POST','questions',{provider:company.provider,board:company.board,ids})).forms;

// Only what the saved facts and answers leave open. The same rules run again on the real form.
export function openQuestions(company, forms, setup = readSetup()) {
  const {person,facts} = requestFor({applyUrl:sample,title:'x',company:'x',canada:true},setup);
  const answers = answersAt(setup.employers,companyId(company),setup.answers), found = new Map();
  for (const fields of forms) for (const item of decideAnswers(fields,{person,facts,answers,hasResume:true,canada:true}).missing)
    if (!found.has(same(item.question))) found.set(same(item.question),{question:item.question,type:item.type,...(item.options && {options:item.options})});
  return [...found.values()];
}
export const employerAnswers = company => readSetup().employers?.[companyId(company)] ?? [];
export function saveEmployerAnswers(company, entries) {
  const setup = readSetup(), id = companyId(company), fresh = new Set(entries.map(item => same(item.question)));
  const next = [...entries,...(setup.employers?.[id] ?? []).filter(item => !fresh.has(same(item.question)))].slice(0,200);
  return saveLocal('oneTap',{...setup,employers:{...setup.employers,[id]:next}});
}
export function forgetEmployer(company) {
  const setup = readSetup(), {[companyId(company)]:gone,...employers} = setup.employers ?? {};
  return saveLocal('oneTap',{...setup,employers});
}
