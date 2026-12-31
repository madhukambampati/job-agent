// Only static publisher URLs can appear in these credits. Never derive a
// destination, license, or tracking query from imported job content.
const cc = 'https://creativecommons.org/licenses/by/4.0/';
export const jobCredits = [
  ['CleanFeeds','CleanFeeds · Tech Jobs Daily','https://huggingface.co/datasets/cleanfeeds/tech-jobs-daily',cc,'CC BY 4.0'],
  ['StoreSignal fresh jobs sample','StoreSignal fresh jobs sample','https://huggingface.co/datasets/storesignalhq/fresh-jobs-sample',cc,'CC BY 4.0'],
  ['Open-Apply Jobs','Open-Apply Jobs by Edward Gao','https://huggingface.co/datasets/edwarddgao/open-apply-jobs','https://github.com/edwarddgao/openapply/blob/main/LICENSE','MIT'],
  ['City of Edmonton','Contains information licensed under the Open Government Licence – City of Edmonton.','https://data.edmonton.ca/stories/s/Open-Government-Licence-Edmonton/msh8-if28/'],
  ['JobTech','JobTech · Swedish Public Employment Service','https://data.arbetsformedlingen.se/dataservice/jobsearch/'],
];
export function creditsFor(jobs) {
  const names = new Set(jobs.map(job => job.source));
  return jobCredits.filter(([source]) => names.has(source));
}
