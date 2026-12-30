// Measures what the staff pages download, on a LOCAL classroom server filled by seed-term.mjs.
//   node scripts/measure-staff.mjs http://localhost:8822 [runs=5]
// For faculty and for a section-limited TA it times each request the staff pages make, and reports
// bytes on the wire, raw bytes and gzip bytes. Never point this at the real course.
import './account-fetch.mjs';
import zlib from 'node:zlib';
import { SEED_PASSWORDS } from './seed-term.mjs';

const [base0, runs0] = process.argv.slice(2);
if (!base0) { console.error('usage: node scripts/measure-staff.mjs <url> [runs]'); process.exit(2); }
const target = new URL(base0);
if (target.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) throw new Error('Measure only a loopback HTTP server.');
const base = target.origin, RUNS = Number(runs0 || 5);

function client() {
  let cookie = '';
  return async (method, p, body) => {
    const t = performance.now();
    const r = await fetch(base + p, { method, redirect: 'manual', headers: { 'content-type': 'application/json', 'x-cai-csrf': '1', 'accept-encoding': 'gzip', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const m = /cai_s=([^;]+)/.exec(r.headers.get('set-cookie') || ''); if (m) cookie = 'cai_s=' + m[1];
    // fetch decompresses for us; Content-Length is not set on these routes, so measure the decoded body
    const buf = Buffer.from(await r.arrayBuffer());
    const ms = performance.now() - t;
    if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${buf.toString().slice(0, 200)}`);
    return { ms, raw: buf.length, gz: zlib.gzipSync(buf, { level: 6 }).length, wireGzip: r.headers.get('content-encoding') === 'gzip', body: buf };
  };
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const kb = (n) => (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';

async function measure(who, email, password, paths0) {
  const c = client();
  await c('POST', '/api/c/login', { email, password });
  // then opening one submission and one Study Pod screenshot (ids looked up after the timed loads)
  const more = async () => {
    const snap = JSON.parse((await c('GET', '/api/c/class/snapshot')).body);
    const sub = (snap.subs || []).find((s) => s.status !== 'released');
    const posts = Object.values(JSON.parse((await c('GET', '/api/c/class/discuss/14')).body).groups).flat();
    const shot = posts.find((p) => p.hasScreenshot);
    return [...(sub ? ['/api/c/subs/' + encodeURIComponent(sub.id)] : []), ...(shot ? ['/api/c/class/discuss/shot/' + shot.id] : [])];
  };
  console.log(`\n${who} (${email})`);
  console.log('request'.padEnd(52) + 'raw'.padStart(10) + 'gzip'.padStart(10) + '  wire gz' + 'first ms'.padStart(10) + 'median ms'.padStart(11));
  const rows = [];
  const list = [...paths0, null];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p === null) { list.push(...await more()); continue; }
    const times = []; let first, size;
    for (let i = 0; i < RUNS; i++) { const r = await c('GET', p); times.push(r.ms); if (!i) { first = r.ms; size = r; } }
    rows.push({ p, ...size, first, med: median(times) });
    console.log(p.padEnd(52) + kb(size.raw).padStart(10) + kb(size.gz).padStart(10) + (size.wireGzip ? '  yes    ' : '  no     ') + first.toFixed(0).padStart(10) + median(times).toFixed(0).padStart(11));
  }
  return rows;
}

const common = ['/', '/api/c/class/snapshot', '/api/c/class/discuss/14', '/api/c/class/discuss/13', '/api/c/class/discuss/5', '/api/c/class/export.csv'];
// Newer servers have the paged staff endpoints; they are measured when present.
const probe = await fetch(base + '/api/c/class/queue', { headers: { 'x-cai-csrf': '1' } });
const paged = probe.status !== 404;
const extra = paged ? ['/api/c/class/snapshot?view=lite', '/api/c/class/queue?limit=50', '/api/c/class/queue?limit=50&todo=1', '/api/c/class/queue?limit=50&week=14&section=001', '/api/c/class/queue?limit=50&q=avery', '/api/c/class/queue?limit=50&status=appeal', '/api/c/class/queue?limit=50&sort=name&cursor=50'] : [];
const fac = await measure('Faculty', 'faculty.seed@example.test', SEED_PASSWORDS.faculty, [...common, ...extra, '/api/c/class/export-canvas.csv']);
const ta = await measure('TA, sections 001 and 004', 'ta1.seed@example.test', SEED_PASSWORDS.ta, [...common, ...extra]);
console.log('\nJSON:' + JSON.stringify({ paged, fac: fac.map(({ body, ...r }) => r), ta: ta.map(({ body, ...r }) => r) }));
