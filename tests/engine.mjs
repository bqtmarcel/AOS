// Engine-Vergleich ohne Browser (Roadmap C1): gleiche Simulation wie tests/engine.py, aber mit dem Server-Modul
// supabase/functions/_shared/aos-engine.mjs, das die Supabase-Funktion „coach“ nutzt.
// Aufruf: node tests/engine.mjs <Pfad zu AOS_Uebungsdatenbank.json> <Ausgabe.json> [Vergleich.json]
// Mit Vergleichsdatei (Ausgabe von tests/engine.py) endet der Test mit Fehler, wenn sich ein Zeichen unterscheidet.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E0 = await import('../supabase/functions/_shared/aos-engine.mjs');
const { aosHarness } = require('./engine-harness.js');
const [db, outFile, cmp] = process.argv.slice(2);
const F = JSON.parse(fs.readFileSync(new URL('./engine-faelle.json', import.meta.url), 'utf8'));
E0.aosSetToday(F.today);
const E = Object.assign({}, E0, { setData: E0.aosSetData, getRef: () => E0.REF });
const res = JSON.stringify(aosHarness(E, { plan: F.plan, ex: JSON.parse(fs.readFileSync(db, 'utf8')), profiles: F.profiles, from: F.from, to: F.to }));
fs.writeFileSync(outFile, res);
const r = JSON.parse(res);
console.log('Profile:', r.length, '· Einheiten:', r.reduce((a, x) => a + x.days.length, 0));
if (cmp) {
  const ref = fs.readFileSync(cmp, 'utf8');
  if (ref !== res) { let i = 0; while (i < res.length && res[i] === ref[i]) i++; console.log('UNTERSCHIED ab Zeichen', i, ':', res.slice(Math.max(0, i - 120), i + 80)); process.exit(1); }
  console.log('Browser und Server-Modul planen gleich.');
}
