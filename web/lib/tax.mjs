const rules = {
  year: '2026–27',
  allowance: 12_570,
  taperStarts: 100_000,
  additionalStarts: 125_140,
  basicBand: 37_700,
  annualNiThreshold: 12_570,
  annualNiUpper: 50_270,
};
export const taxYear = rules.year;
export function estimateEnglandPay(gross) {
  if (!Number.isFinite(gross) || gross < 0 || gross > 10_000_000) return null;
  const allowance = Math.max(0, rules.allowance - Math.max(0, (gross - rules.taperStarts) / 2));
  const taxable = Math.max(0, gross - allowance);
  const basic = Math.min(rules.basicBand, taxable);
  const additional = Math.max(0, taxable - rules.additionalStarts);
  const higher = Math.max(0, taxable - basic - additional);
  const incomeTax = basic * 0.20 + higher * 0.40 + additional * 0.45;
  const insurance = Math.max(0, Math.min(gross, rules.annualNiUpper) - rules.annualNiThreshold) * 0.08
    + Math.max(0, gross - rules.annualNiUpper) * 0.02;
  return { incomeTax, insurance, net: gross - incomeTax - insurance };
}
