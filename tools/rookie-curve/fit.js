#!/usr/bin/env node
// Fits the rookie pick table the Future tab draws from: every past rookie pick in the MFL leagues, with what it produced
// (slot on its draft board and position group) in each of its first five seasons, as started points per week (at least 7 weeks counted) over that league's average
// starter that season. 1.0 = an average starter. null = season not played yet.
// Usage: node fit.js <build dir> [<build dir> ...] > rookie.json   (each dir holds analytics.js, logic.js, data.json, mfl-part.json)
// Then: node fit.js ... --patch <analytics.js> replaces the ROOKIE_T constant in place.
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2); const pi = args.indexOf('--patch'); const patch = pi >= 0 ? args[pi + 1] : null; const dirs = args.filter((a, i) => i !== pi && i !== pi + 1);
const rows = [];
for (const dir0 of dirs) {
  const dir = path.resolve(dir0);
  const { buildLeague } = require(dir + '/logic.js'); const An = require(dir + '/analytics.js');
  const raw = JSON.parse(fs.readFileSync(dir + '/data.json', 'utf8')); const A = An.analyze(raw, buildLeague(raw)); const R = A.draftReport; if (!R) continue;
  const M = JSON.parse(fs.readFileSync(dir + '/mfl-part.json', 'utf8'));
  const S = {}, avg = {};
  M.seasons.forEach(s => { const m = S[s.y] = {}; const lrw = s.lrw || 14; let t = 0, n = 0; (s.pw || []).forEach(r => { if (r[1] > lrw) return; const x = m[r[0]] = m[r[0]] || [0, 0]; if (r[4] === 1) { x[0] += r[3]; x[1]++; t += r[3]; n++; } }); avg[s.y] = n ? t / n : null; });
  const lastY = Math.max(...M.seasons.filter(s => (s.pw || []).length).map(s => s.y));
  R.picks.filter(p => p.y <= lastY - 1).forEach(p => {
    const t = [0, 1, 2, 3, 4].map(k => { const y = p.y + k; if (y > lastY || !S[y] || !avg[y]) return null; const x = S[y][p.pid] || [0, 0]; return Math.round(x[0] / Math.max(x[1], 7) / avg[y] * 100) / 100; });
    const g = { DE: 'DL', DT: 'DL', CB: 'DB', S: 'DB', PK: 'K' }[String(p.pos || '').toUpperCase()] || String(p.pos || '').toUpperCase();
    rows.push([p.overall, g, ...t]);
  });
}
rows.sort((a, b) => a[0] - b[0]);
const out = JSON.stringify(rows);
if (patch) { let src = fs.readFileSync(patch, 'utf8'); if (!/const ROOKIE_T = \[.*?\];/.test(src)) { console.error('ROOKIE_T not found in ' + patch); process.exit(1); } src = src.replace(/const ROOKIE_T = \[.*?\];/, 'const ROOKIE_T = ' + out + ';'); fs.writeFileSync(patch, src); console.log(JSON.stringify({ ok: true, picks: rows.length })); }
else console.log(out);
