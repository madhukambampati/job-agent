// Only the approved production origin has the counter. Other deployments stay static.
const origin = "https://toolkit-ondevice.pages.dev";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" };
const empty = () => new Response(null, { status: 204, headers });

async function bucket(ip, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, enc.encode(ip));
  // A network is one approximate visitor. Do not retain the address or the full digest.
  return new DataView(signed).getUint32(0);
}

export async function onRequest({ request, env }) {
  const h = request.headers;
  const url = new URL(request.url);
  if (url.origin !== origin || url.pathname !== "/api/visitors" || url.search ||
      request.method !== "POST" || h.get("Origin") !== origin ||
      (h.has("Sec-Fetch-Site") && h.get("Sec-Fetch-Site") !== "same-origin") ||
      !env.VISITORS || !env.VISITOR_KEY || env.VISITOR_KEY.length < 32 || env.VITE_VISITORS !== "1") return empty();
  const mode = h.get("X-Toolkit-Visitors");
  if (mode !== "read" && mode !== "visit") return empty();
  try {
    // Cloudflare can represent a zero-byte POST as an empty stream.
    if (request.body) {
      const reader = request.body.getReader();
      try {
        if (!(await reader.read()).done) return empty();
      } finally {
        reader.releaseLock();
      }
    }
    const now = Math.floor(Date.now() / 1000);
    const expired = now - 30 * 86400;
    const db = env.VISITORS;
    const queries = [
      db.prepare("DELETE FROM presence WHERE slot IN (SELECT slot FROM presence WHERE seen <= ? ORDER BY seen LIMIT 256)").bind(expired),
    ];
    const ip = h.get("CF-Connecting-IP");
    if (mode === "visit" && ip && h.get("Sec-GPC") !== "1" && h.get("DNT") !== "1" &&
      !/bot\b|crawler|spider|HeadlessChrome|Lighthouse|prerender/i.test(h.get("User-Agent") || "")) {
      queries.push(db.prepare(
        "INSERT INTO presence (slot,seen) VALUES (?,?) ON CONFLICT(slot) DO UPDATE SET seen=excluded.seen WHERE excluded.seen - presence.seen >= 60"
      ).bind(await bucket(ip, env.VISITOR_KEY), now));
    }
    // D1 runs the batch atomically. One aggregate row avoids scanning all monthly visitors on every refresh.
    queries.push(db.prepare(
      "SELECT n AS monthly, (SELECT COUNT(*) FROM presence WHERE seen > ?) AS live FROM audience WHERE id=1 AND NOT EXISTS(SELECT 1 FROM presence WHERE seen <= ?)"
    ).bind(now - 300, expired));
    const results = await db.batch(queries);
    const totals = results.at(-1)?.results?.[0];
    if (!totals || totals.monthly < totals.live || results.some(r => !r.success)) return empty();
    return Response.json({ monthly: totals.monthly, live: totals.live }, { headers });
  } catch {
    // Missing schema, offline database or exhausted allowance. Never substitute sample numbers.
    return empty();
  }
}
