import {classifyLocation} from '../web/lib/jobs.mjs';
import {validBoard} from './boards.mjs';
import {cloudTarget} from './request.mjs';

// Which published jobs auto-apply may use. The owner sees the same result as a preview.
const testing = /\bsdet\b|\bin test\b|\btest automation\b|\bautomation (?:test(?:er|ing)?|qa)\b|\btest (?:engineer|analyst|lead|developer|architect|specialist)\b|\bqa\b|\bquality (?:assurance|engineer(?:ing)?|analyst|automation)\b|\bsoftware test(?:er|ing)\b/i;
const day = 86_400_000;
export const companyLimit = 45;
export const dailyChoices = [1,2,3,5,8];
export const defaultSkips = ['intern','co-op','student','manager','manufacturing','hardware','electrical','mechanical','supplier','batch','clinical','operations','external'];

const plain = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
const words = (value,max) => Array.isArray(value) && value.length <= max && value.every(word => typeof word === 'string' && word.trim() && word.length <= 60 && !/[\p{Cc}\p{Cf}]/u.test(word));
export function validateRules(input) {
  const {companies,places,skip,perDay,ask} = input ?? {};
  if (!Array.isArray(companies) || !companies.length || companies.length > companyLimit || companies.some(item => !validBoard(item) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120))
    throw new Error('Add at least one company.');
  if (!words(places,20) || !words(skip,60)) throw new Error('Check the places and the words to skip.');
  if (!dailyChoices.includes(perDay)) throw new Error('Choose how many applications a day.');
  if (![undefined,true,false].includes(ask)) throw new Error('Choose whether to approve each application.');
  const tidy = list => [...new Set(list.map(word => word.trim()))];
  return {companies:companies.map(({provider,board,name}) => ({provider,board,name:name.trim()})),places:tidy(places),skip:tidy(skip),perDay,ask:ask !== false};
}

const hasWord = (text,word) => new RegExp('(?<![\\p{L}\\p{N}])' + word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '(?:s|ship|ships)?(?![\\p{L}\\p{N}])','u').test(text);
export function matchJob(job, company, {places,skip}, now) {
  const target = cloudTarget(job.form || job.url), title = plain(job.title), place = plain(job.location);
  if (!target || !testing.test(title) || skip.some(word => hasWord(title,plain(word)))) return null;
  const countries = job.location ? classifyLocation(job.location) : [];
  if (!countries.includes('canada') || (places.length && !places.some(word => place.includes(plain(word))))) return null;
  // A posting that has been open for months is often a permanent collection page.
  if (job.posted && Date.parse(job.posted) < now - 120 * day) return null;
  return {key:target.key,url:target.url,read:job.url,title:job.title,company:company.name,location:job.location,posted:job.posted,canada:countries.length === 1};
}
