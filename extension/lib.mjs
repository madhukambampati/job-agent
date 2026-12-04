export const fields = { givenName:'First name', familyName:'Last name', name:'Full name', email:'Email', tel:'Phone', city:'City', country:'Country' };

export function applicationUrl(value) {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || (local && url.protocol === 'http:')) && !url.username && !url.password) {
      url.hash = '';
      return url.href;
    }
  } catch {}
  return '';
}

export function validateProfile(input) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype) throw new Error('Invalid profile.');
  const result = {};
  for (const field of Object.keys(fields)) {
    if (input[field] === undefined) continue;
    if (typeof input[field] !== 'string' || input[field].length > 240 || /[\u0000-\u001f]/.test(input[field])) throw new Error('Invalid profile field.');
    result[field] = input[field].trim();
  }
  return result;
}

export function fieldPlan(values, expectedUrl) {
  if (location.href.split('#')[0] !== expectedUrl) return { blocked: true, matches: [] };
  const challenge = document.querySelector('iframe[src*="captcha" i], iframe[src*="challenges.cloudflare.com" i], input[type="password"], iframe[src*="hcaptcha" i], input[autocomplete="one-time-code"]');
  if (challenge) return { blocked: true, matches: [] };
  const labels = {
    givenName: /^(?:first|given) name$/,
    familyName: /^(?:last|family) name$|^surname$/,
    name: /^(?:full|legal) name$/,
    email: /^(?:email|e-mail)(?: address)?$/,
    tel: /^(?:phone|telephone|mobile)(?: number)?$/,
    city: /^(?:current )?city$/,
    country: /^(?:current )?country(?: of residence)?$/,
  };
  const autocomplete = {
    'given-name':'givenName', 'family-name':'familyName', name:'name', email:'email', tel:'tel', 'address-level2':'city', 'country-name':'country',
  };
  const matches = [];
  const manual = [];
  const assigned = new Set();
  const inputs = [...document.querySelectorAll('form input, form textarea, form select')].slice(0, 250);
  inputs.forEach((input, index) => {
    if (input.disabled || input.readOnly || !input.getClientRects().length || input.closest('[inert], [aria-hidden="true"]')) return;
    const computed = getComputedStyle(input);
    if (computed.visibility !== 'visible' || Number(computed.opacity) === 0) return;
    const isChoice = input instanceof HTMLInputElement && ['radio','checkbox'].includes(input.type);
    if (isChoice ? input.checked : input.value) return;
    const label = [...(input.labels ?? [])].map(item => {
      const copy = item.cloneNode(true);
      for (const control of copy.querySelectorAll('input, select, textarea, button')) control.remove();
      return copy.textContent;
    }).join(' ').trim().replace(/\s*\*\s*$/, '') || input.getAttribute('aria-label') || '';
    const invalid = /gender|disability|veteran|race|ethnicity|nationality|citizenship|passport|authorization|sponsor|declaration|consent|password|security|birth|signature/i.test(label + ' ' + input.name);
    const text = input instanceof HTMLInputElement && ['text','email','tel'].includes(input.type);
    const select = input instanceof HTMLSelectElement && !input.multiple;
    const ac = input.getAttribute('autocomplete')?.trim().split(/\s+/).at(-1);
    const labelKey = Object.keys(labels).find(key => labels[key].test(label.toLowerCase()));
    const key = labelKey && (!autocomplete[ac] || autocomplete[ac] === labelKey) ? labelKey : '';
    const supported = (text && ['text', key].includes(input.type)) || (select && key === 'country');
    const owner = input.form;
    const formDestination = owner ? new URL(owner.action, location.href) : null;
    if (!supported || invalid || !key || assigned.has(key) || formDestination?.origin !== location.origin) {
      if (input.required) manual.push((label || 'Unidentified required field').slice(0, 100));
      return;
    }
    const kind = select ? 'select' : 'text';
    const mapping = { index, key, kind, label: label.slice(0, 100) };
    assigned.add(key);
    matches.push(mapping);
    const approved = values?.find(value => value.index === index && value.key === key && value.kind === kind && value.label === mapping.label);
    if (approved && typeof approved.value === 'string' && approved.value.length <= 240) {
      const normalize = value => value.normalize('NFKC').trim().toLowerCase();
      const choices = select ? [...input.options].filter(option => !option.disabled && option.value && !option.closest('optgroup[disabled]') &&
        [option.value, option.label].some(value => normalize(value) === normalize(approved.value))) : [];
      if (select && choices.length !== 1) {
        manual.push(mapping.label);
        return;
      }
      const prototype = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
      setter.call(input, select ? choices[0].value : approved.value);
      input.style.outline = '2px solid #17774d';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (values && input.required) {
      manual.push(mapping.label);
    }
  });
  return { blocked: false, matches, manual };
}
