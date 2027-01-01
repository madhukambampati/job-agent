import {classifyLocation} from '../web/lib/jobs.mjs';
import {employmentOptions,employmentType} from '../web/lib/employment.mjs';
import {validBoard} from './boards.mjs';
import {cloudTarget} from './request.mjs';

// Which published jobs auto-apply may use. The owner sees the same result as a preview.
const testing = /\bsdet\b|\bin test\b|\btest automation\b|\bautomation (?:test(?:er|ing)?|qa)\b|\btest (?:engineer|analyst|lead|developer|architect|specialist)\b|\bqa\b|\bquality (?:assurance|engineer(?:ing)?|analyst|automation)\b|\bsoftware test(?:er|ing)\b/i;
const day = 86_400_000;
export const companyLimit = 45;
export const dailyChoices = [1,2,3,5,8,10,15,25,50];
// Days before another application goes to the same company.
export const companyChoices = [14,30,60,90];
export const companyDefault = 30;
export const matchChoices = [0,40,50,60,70,80];
export const modeChoices = ['remote','hybrid','onsite'];
export const typeChoices = ['full-time','permanent','contract','part-time'];
export const defaultSkips = ['intern','co-op','student','manager','manufacturing','hardware','electrical','mechanical','supplier','batch','clinical','operations','external'];

const plain = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const words = (value,max) => Array.isArray(value) && value.length <= max && value.every(word => typeof word === 'string' && word.trim() && word.length <= 60 && !/[\p{Cc}\p{Cf}]/u.test(word));
export function validateRules(input) {
  const {companies,places,skip,perDay,ask,titles = [],modes = [],types = [],minPay = 0,minMatch = 0,hold = [],companyDays = companyDefault} = input ?? {};
  if (!Array.isArray(companies) || !companies.length || companies.length > companyLimit || companies.some(item => !validBoard(item) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120))
    throw new Error('Add at least one company.');
  if (!words(places,20) || !words(skip,60)) throw new Error('Check the places and the words to skip.');
  if (!dailyChoices.includes(perDay)) throw new Error('Choose how many applications a day.');
  if (![undefined,true,false].includes(ask)) throw new Error('Choose whether to approve each application.');
  if (!words(titles,20)) throw new Error('Check the job titles.');
  const some = (list,choices) => Array.isArray(list) && list.every(item => choices.includes(item)) && new Set(list).size === list.length;
  if (!some(modes,modeChoices) || !some(types,employmentOptions)) throw new Error('Check the work mode and the type of job.');
  if (!Number.isSafeInteger(minPay) || minPay < 0 || minPay > 1_000_000) throw new Error('Enter the lowest pay as CAD a year.');
  if (!matchChoices.includes(minMatch)) throw new Error('Choose the lowest match.');
  if (!companyChoices.includes(companyDays)) throw new Error('Choose how long to wait for each company.');
  if (!Array.isArray(hold) || hold.length > 100 || hold.some(name => typeof name !== 'string' || !name.trim() || name.length > 120 || /[\p{Cc}\p{Cf}]/u.test(name))) throw new Error('Check the companies to leave out.');
  const tidy = list => [...new Set(list.map(word => word.trim()))];
  return {companies:companies.map(({provider,board,name}) => ({provider,board,name:name.trim()})),places:tidy(places),skip:tidy(skip),perDay,ask:ask !== false,
    titles:tidy(titles),modes:[...modes],types:[...types],minPay,minMatch,companyDays,hold:tidy(hold)};
}

const hasWord = (text,word) => new RegExp('(?<![\\p{L}\\p{N}])' + word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '(?:s|ship|ships)?(?![\\p{L}\\p{N}])','u').test(text);
// Accept a stand-alone location tag, not an incidental word ("not remote").
export function workMode(job) {
  if (modeChoices.includes(job.workplace)) return job.workplace;
  const tags = (job.location || '').split(/[,;|/()·]|\s[-–—]\s/).map(item => item.trim().toLowerCase().replace(/^on[ -]site$/,'onsite'));
  const found = new Set(tags.filter(item => modeChoices.includes(item)));
  return found.size === 1 ? [...found][0] : '';
}
// Only pay stated in CAD for a year, month or week is compared. An hourly rate
// needs the number of hours, which the list does not give.
export function yearlyPay(salary) {
  const times = {year:1,month:12,week:52}[salary?.interval];
  return salary?.currency === 'CAD' && times ? salary.max * times : 0;
}

// Says why a job in the right line of work was left out. An unrelated job gives
// "role", which is not worth a mention. Missing details never exclude a job.
export function checkJob(job, company, {places,skip,titles = [],modes = [],types = [],minPay = 0}, now) {
  const target = cloudTarget(job.form || job.url), title = plain(job.title), place = plain(job.location);
  if (!target || !(titles.length ? titles.some(word => hasWord(title,plain(word))) : testing.test(title)) || skip.some(word => hasWord(title,plain(word)))) return {why:'role'};
  const countries = job.location ? classifyLocation(job.location) : [];
  if (!countries.includes('canada') || (places.length && !places.some(word => place.includes(plain(word))))) return {why:'place'};
  // A posting that has been open for months is often a permanent collection page.
  if (job.posted && Date.parse(job.posted) < now - 120 * day) return {why:'old'};
  const mode = workMode(job), type = employmentType(job), pay = yearlyPay(job.salary);
  if (modes.length && mode && !modes.includes(mode)) return {why:'mode'};
  if (types.length && type && type !== 'mixed' && !types.includes(type)) return {why:'type'};
  if (minPay && pay && pay < minPay) return {why:'pay'};
  return {job:{key:target.key,url:target.url,read:job.url,title:job.title,company:company.name,location:job.location,posted:job.posted,canada:countries.length === 1,
    ...(mode && {mode}),...(type && {type}),...(job.salary && {salary:job.salary})}};
}
export const matchJob = (...input) => checkJob(...input).job ?? null;
