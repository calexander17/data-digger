#!/usr/bin/env node
// Fits the Future tab's age curve: how a player's points per week change from one season to the next, by position and age,
// from every pair of back-to-back seasons in the cached MFL history (players with 6+ scoring weeks in the first season and
// 4+ in the second). Each age group's ratio is held toward the curve in analytics.js until it has plenty of players behind it.
// Usage: node ages.js <build dir> [...] [--before <season>] [--patch <analytics.js>]
//   --before Y  fits only on pairs ending before season Y (for an out-of-sample test of season Y)
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2); const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const before = opt('--before') ? +opt('--before') : Infinity, patch = opt('--patch');
const dirs = args.filter((a, i) => !a.startsWith('--') && !['--before', '--patch'].includes(args[i - 1])).map(d => path.resolve(d));
const src = fs.readFileSync(patch || dirs[0] + '/analytics.js', 'utf8');
const BANDS = [23, 25, 27, 29, 31, 33, 99]; // upper age bounds: <23, 23-24, 25-26, 27-28, 29-30, 31-32, 33+
const cur = JSON.parse((src.match(/const AGE_STEP = (\{.*?\});/) || [])[1] || 'null');
const stepSrc = (src.match(/const step = \(p, a\) => \{[\s\S]*?\n  \};/) || [])[0];
const step0 = cur ? ((p, a) => (cur[p] || [])[BANDS.findIndex(b => a < b)] || 1) : eval('(() => { ' + stepSrc + ' return step; })()');
const acc = {};
for (const dir of dirs) {
  const raw = JSON.parse(fs.readFileSync(dir + '/data.json', 'utf8')); const M = JSON.parse(fs.readFileSync(dir + '/mfl-part.json', 'utf8'));
  const all = {}; M.seasons.forEach(s => { const a = all[s.y] = {}; const lrw = s.lrw || 14; (s.pw || []).forEach(r => { if (r[1] > lrw || !(r[3] > 0)) return; const q = a[r[0]] = a[r[0]] || [0, 0]; q[0] += r[3]; q[1]++; }); });
  const pos = pid => String(((raw.pl[pid] || (M.pl || {})[pid] || [])[1]) || '').toUpperCase(); const bio = raw.bio || {};
  Object.keys(all).map(Number).forEach(y => { if (y + 1 >= before || !all[y + 1]) return; Object.entries(all[y]).forEach(([pid, a]) => { const b = all[y + 1][pid]; if (a[1] < 6 || !b || b[1] < 4) return; const p = pos(pid); if (!['QB', 'RB', 'WR', 'TE'].includes(p)) return; const bd = (bio[pid] || [])[0]; if (!bd) return;
    const age = (Date.UTC(y, 8, 1) / 1000 - bd) / 31557600; const k = BANDS.findIndex(x => age < x); const g = (acc[p] = acc[p] || BANDS.map(() => ({ a: 0, b: 0, n: 0, prior: 0 })))[k]; g.a += a[0] / a[1]; g.b += b[0] / b[1]; g.n++; g.prior += step0(p, age); }); });
}
const out = {}; Object.entries(acc).forEach(([p, gs]) => { out[p] = gs.map(g => { if (!g.n) return null; const fit = g.b / g.a, prior = g.prior / g.n, w = g.n / (g.n + 40); return Math.round((w * fit + (1 - w) * prior) * 1000) / 1000; }); });
// fill empty bands from the neighbour, and never let the curve rise with age
Object.values(out).forEach(v => { for (let i = 0; i < v.length; i++) if (v[i] == null) v[i] = v[i - 1] != null ? v[i - 1] : 1; for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i], v[i - 1]); });
const json = JSON.stringify(out);
if (patch) { let s = fs.readFileSync(patch, 'utf8'); if (!/const AGE_STEP = \{.*?\};/.test(s)) { console.error('AGE_STEP not found'); process.exit(1); } fs.writeFileSync(patch, s.replace(/const AGE_STEP = \{.*?\};/, 'const AGE_STEP = ' + json + ';')); }
console.log(JSON.stringify({ ok: true, before: isFinite(before) ? before : null, n: Object.fromEntries(Object.entries(acc).map(([p, gs]) => [p, gs.map(g => g.n)])), curve: out }));
