import { safeHttps } from './jobs.mjs';

const sponsors = [];

export function activeSponsors(placement, now = new Date().toISOString().slice(0, 10)) {
  return sponsors.filter(item => item.active && item.placement === placement && item.start <= now && item.end >= now
    && /^\/sponsors\/[a-z0-9-]+\.(?:png|webp|avif|jpg)$/i.test(item.logo) && safeHttps(item.url));
}
