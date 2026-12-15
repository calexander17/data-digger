#!/usr/bin/env node
// Out-of-sample check of the Future tab's two curves against the newest completed season in the cached MFL history.
// 1. Rookie picks: the rookie table built without that season predicts each past pick's production in it (by its slot and
//    season number); compared with what the pick actually did.
// 2. Player aging: each player's points per week the season before, aged one season with the Future tab's own age curve
//    (read from analytics.js), compared with what he actually scored.
// Usage: node check.js <build dir> [<build dir> ...]   (dirs hold analytics.js, logic.js, data.json, mfl-part.json)
// Prints one JSON line: {ok, season, rookie:[{group,n,pred,actual,bias}], players:[{pos,age,n,pred,actual,bias}], flags:[...]}
const fs = require('fs'); const path = require('path');
const dirs = process.argv.slice(2).map(d => path.resolve(d)); if (!dirs.length) { console.error('usage: node check.js <build dir> ...'); process.exit(2); }
const src = fs.readFileSync(dirs[0] + '/analytics.js', 'utf8');
const stepSrc = (src.match(/const step = \(p, a\) => \{[\s\S]*?\n  \};/) || [])[0]; if (!stepSrc) { console.log(JSON.stringify({ ok: false, error: 'age curve not found in analytics.js' })); process.exit(1); }
const step = eval('(() => { ' + stepSrc + ' return step; })()');
const TGK = JSON.parse((src.match(/const TG_K = (\{.*?\});/) || [])[1] || 'null');
const tgAge = a => a < 23 ? 0 : a < 25 ? 1 : a < 27 ? 2 : a < 29 ? 3 : a < 31 ? 4 : a < 33 ? 5 : 6;
const tgNext = (p, a, v, r) => { if (!TGK || !TGK[p]) return null; if (v <= r) return v * 0.9; return r + (v - r) * TGK[p][0][tgAge(a)]; };
const rk = [], pl = []; let season = null;
for (const dir of dirs) {
  const { buildLeague } = require(dir + '/logic.js'); const An = require(dir + '/analytics.js');
  const raw = JSON.parse(fs.readFileSync(dir + '/data.json', 'utf8')); const A = An.analyze(raw, buildLeague(raw)); const R = A.draftReport;
  const M = JSON.parse(fs.readFileSync(dir + '/mfl-part.json', 'utf8'));
  const S = {}, avg = {}, all = {};
  M.seasons.forEach(s => { const m = S[s.y] = {}, a = all[s.y] = {}; const lrw = s.lrw || 14; let t = 0, n = 0; (s.pw || []).forEach(r => { if (r[1] > lrw) return; const x = m[r[0]] = m[r[0]] || [0, 0]; if (r[4] === 1) { x[0] += r[3]; x[1]++; t += r[3]; n++; } if (r[3] > 0) { const q = a[r[0]] = a[r[0]] || [0, 0]; q[0] += r[3]; q[1]++; } }); avg[s.y] = n ? t / n : null; });
  const lastY = Math.max(...M.seasons.filter(s => (s.pw || []).length).map(s => s.y)); season = season == null ? lastY : Math.min(season, lastY);
  const norm = (pid, y) => { const x = S[y][pid] || [0, 0]; return x[0] / Math.max(x[1], 7) / avg[y]; };
  if (R) R.picks.forEach(p => { const j = lastY - p.y; if (j < 0 || j > 4) return; const past = []; for (let k = 0; k < j; k++) past.push(norm(p.pid, p.y + k)); rk.push({ o: p.overall, j, y: p.y, actual: norm(p.pid, lastY), lg: dir }); });
  // training rows for the leave-one-season-out rookie table: picks with seasons before lastY
  if (R) R.picks.forEach(p => { for (let k = 0; k <= 4; k++) { const y = p.y + k; if (y >= lastY || !S[y]) break; rk.push({ train: true, o: p.overall, j: k, v: norm(p.pid, y) }); } });
  const bio = raw.bio || {}; const pos = pid => { const x = (raw.pl[pid] || (M.pl || {})[pid] || [])[1]; return String(x || '').toUpperCase(); };
  const prev = all[lastY - 1] || {}, now = all[lastY] || {};
  Object.keys(prev).forEach(pid => { const a = prev[pid], b = now[pid]; if (!a || a[1] < 6 || !b || b[1] < 6) return; const p = pos(pid); if (!['QB', 'RB', 'WR', 'TE'].includes(p)) return; const bd = (bio[pid] || [])[0]; if (!bd) return;
    const age = (Date.UTC(lastY - 1, 8, 1) / 1000 - bd) / 31557600; const rv = ((raw.repl || {})[lastY - 1] || {}).r || {}; const v = a[0] / a[1]; pl.push({ pos: p, age, pred: v * step(p, age), tg: tgNext(p, age, v, rv[p] != null ? rv[p] : 8), actual: b[0] / b[1] }); });
}
const train = rk.filter(r => r.train), test = rk.filter(r => !r.train);
const predFor = (o, j) => { const w = o <= 12.5 ? 1 : Math.max(2, Math.round(o * 0.25)); const near = train.filter(t => t.j === j && Math.abs(t.o - o) <= w + 0.01); return near.length ? near.reduce((s, t) => s + t.v, 0) / near.length : null; };
const grp = o => o <= 3 ? '1.01-1.03' : o <= 6 ? '1.04-1.06' : o <= 9 ? '1.07-1.09' : o <= 12 ? '1.10-1.12' : o <= 24 ? 'round 2' : 'round 3+';
const r2 = x => Math.round(x * 100) / 100;
const rookie = Object.entries(test.reduce((m, t) => { const p = predFor(t.o, t.j); if (p == null) return m; const g = m[grp(t.o)] = m[grp(t.o)] || { n: 0, pred: 0, actual: 0 }; g.n++; g.pred += p; g.actual += t.actual; return m; }, {})).map(([group, g]) => ({ group, n: g.n, pred: r2(g.pred / g.n), actual: r2(g.actual / g.n), bias: r2((g.pred - g.actual) / g.n) }));
const ab = a => a < 24 ? '<24' : a < 27 ? '24-26' : a < 30 ? '27-29' : '30+';
const players = Object.entries(pl.reduce((m, x) => { const k = x.pos + '|' + ab(x.age); const g = m[k] = m[k] || { n: 0, pred: 0, tg: 0, actual: 0, err: 0, errTg: 0 }; g.n++; g.pred += x.pred; g.tg += x.tg == null ? x.pred : x.tg; g.actual += x.actual; g.err += Math.abs(x.pred - x.actual); g.errTg += Math.abs((x.tg == null ? x.pred : x.tg) - x.actual); return m; }, {})).map(([k, g]) => ({ pos: k.split('|')[0], age: k.split('|')[1], n: g.n, pred: r2(g.pred / g.n), actual: r2(g.actual / g.n), bias: r2((g.pred - g.actual) / g.actual), tradeCurve: r2(g.tg / g.n), tradeBias: r2((g.tg - g.actual) / g.actual), mae: r2(g.err / g.n), maeTrade: r2(g.errTg / g.n) }))
  .sort((a, b) => a.pos.localeCompare(b.pos) || a.age.localeCompare(b.age));
// flags: a group with enough players or picks that the curve missed by a lot
const flags = [];
rookie.filter(r => r.n >= 12 && Math.abs(r.bias) >= 0.2).forEach(r => flags.push(`rookie picks ${r.group}: predicted ${r.pred} of an average starter, actual ${r.actual} (n=${r.n})`));
players.filter(p => p.n >= 15 && Math.abs(p.bias) >= 0.15).forEach(p => flags.push(`${p.pos} age ${p.age}: age curve predicted ${p.pred} points a week, actual ${p.actual} (${p.bias > 0 ? 'too high' : 'too low'} by ${Math.round(Math.abs(p.bias) * 100)}%, n=${p.n})`));
console.log(JSON.stringify({ ok: true, season, rookie, players, flags }));
