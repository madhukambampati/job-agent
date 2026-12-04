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
    if (input.disabled || input.readOnly || !input.getClientRects().length || input.value || input.closest('[inert]')) return;
    const label = [...(input.labels ?? [])].map(item => item.textContent).join(' ').trim().replace(/\s*\*\s*$/, '') || input.getAttribute('aria-label') || '';
    const invalid = /gender|disability|veteran|race|ethnicity|nationality|citizenship|passport|authorization|sponsor|declaration|consent|password|security|birth|signature/i.test(label + ' ' + input.name);
    const visibleInput = input instanceof HTMLInputElement && ['text','email','tel'].includes(input.type);
    const ac = input.getAttribute('autocomplete')?.trim().split(/\s+/).at(-1);
    const labelKey = Object.keys(labels).find(key => labels[key].test(label.toLowerCase()));
    const key = labelKey && (!autocomplete[ac] || autocomplete[ac] === labelKey) ? labelKey : '';
    if (!visibleInput || invalid || !key || assigned.has(key) || (input.type !== 'text' && input.type !== (key === 'tel' ? 'tel' : key))) {
      if (input.required) manual.push((label || 'Unidentified required field').slice(0, 100));
      return;
    }
    assigned.add(key);
    matches.push({ index, key, label: label.slice(0, 100) });
    const approved = values?.find(value => value.index === index && value.key === key && value.label === label.slice(0, 100));
    if (approved && typeof approved.value === 'string' && approved.value.length <= 240) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter.call(input, approved.value);
      input.style.outline = '2px solid #17774d';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (values && input.required) {
      manual.push(label.slice(0, 100));
    }
  });
  return { blocked: false, matches, manual };
}
