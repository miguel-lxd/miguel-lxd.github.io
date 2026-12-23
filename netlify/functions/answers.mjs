import { getStore } from '@netlify/blobs';

export const config = { path: '/answers', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };

const SITE = 'https://miguel-lxd.github.io';
const PICKS = {
  curriculum: ['Learning path', 'Skills passport', 'Practical check', ''],
  transcript: ['Skills passport', 'Learning path', 'Licence renewal', ''],
  manual: ['QR code', 'Folder', 'Bell', ''],
  tick: ['Valid until a date', 'Course done', 'Approved by your manager', ''],
};
const ICONS = ['QR code', 'Folder', 'Bell', 'Green tick', 'Helmet', 'None'];
const head = { 'access-control-allow-origin': SITE, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST', 'cache-control': 'no-store', vary: 'Origin' };
const reply = (body, status = 200) => Response.json(body, { status, headers: head });
const ms = v => Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 600000) : null;
const text = v => typeof v === 'string' ? v.trim().slice(0, 400) : '';

// keeps only the fields the page knows: no names, no addresses
export function clean(d) {
  if (!d || typeof d !== 'object' || !d.picks || typeof d.picks !== 'object') return null;
  const picks = {};
  for (const k of Object.keys(PICKS)) {
    const p = d.picks[k], t = ms(p?.ms);
    if (!p || !PICKS[k].includes(p.t) || t === null) return null;
    picks[k] = { t: p.t, ms: t };
  }
  const pace = ms(d.pace), pause = ms(d.pause);
  if (pace === null || pause === null) return null;
  return {
    version: d.version === 2 ? 2 : 1, picks, pace, pause,
    warmup: Math.max(0, Math.min(3, d.warmup | 0)),
    icons: Array.isArray(d.icons) ? ICONS.filter(i => d.icons.includes(i)) : [],
    lost: text(d.lost), change: text(d.change),
  };
}

export default async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
  const store = getStore({ name: 'know-answers', consistency: 'strong' });
  if (req.method === 'GET') {
    const { blobs } = await store.list();
    const all = await Promise.all(blobs.slice(-300).map(b => store.get(b.key, { type: 'json' })));
    return reply(all.filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1));
  }
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  const raw = await req.text();
  let d = null;
  if (raw.length < 5000) try { d = clean(JSON.parse(raw)); } catch {}
  if (!d) return reply({ error: 'Not a valid answer' }, 400);
  const date = new Date().toISOString(), id = `${date}-${crypto.randomUUID().slice(0, 8)}`;
  await store.setJSON(id, { id, date, ...d });
  return reply({ ok: true, id });
};
