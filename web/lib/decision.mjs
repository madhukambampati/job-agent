// Job metadata is public. These signals are local and never change eligibility.
export function canadaEligibility(job) {
  if (job.workplace!=='remote') return '';
  if (job.remoteEligibility==='worldwide') return 'Canada included · worldwide';
  if (job.remoteEligibility==='restricted' && job.countries?.includes('canada')) return 'Canada listed';
  return 'Canada eligibility unknown';
}

export function publishedPay(job) {
  if (typeof job.salaryText==='string' && job.salaryText.trim()) return job.salaryText;
  const s=job.salary;
  if (!s || !/^[A-Z]{3}$/.test(s.currency) || !['hour','day','week','month','year'].includes(s.interval) ||
    !Number.isFinite(s.min) || !Number.isFinite(s.max) || s.min<=0 || s.max<s.min) return '';
  const value=n=>n.toLocaleString('en-CA',{maximumFractionDigits:2});
  return s.currency+' '+value(s.min)+(s.min===s.max?'':'–'+value(s.max))+' / '+s.interval;
}

export function paySignal(job,filter) {
  const s=job.salary, floor=Number(filter.minSalary);
  if (!(floor>0) || !s || s.currency!==filter.currency || !Number.isFinite(s.min) || !Number.isFinite(s.max) || s.min<=0 || s.max<s.min) return '';
  const period=filter.payPeriod || 'year';
  const factor=s.interval===period?1:s.currency==='CAD' && s.interval==='month' && period==='year'?12:0;
  if (!factor) return '';
  return s.min*factor>=floor?'Meets pay floor':s.max*factor>=floor?'Pay range overlaps floor':'Below pay floor';
}

const companyKey=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'');
export function following(list) {
  const names=new Set(list.map(item=>companyKey(item.name)).filter(Boolean));
  return job=>names.has(companyKey(job.company));
}
