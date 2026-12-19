#!/usr/bin/env python3
"""Engine-Vergleich im Browser (Roadmap C1): simuliert die Testprofile aus tests/engine-faelle.json mit der App (index.html)
über eine ganze Saison – planen, protokollieren, weiterplanen – und schreibt das Ergebnis als JSON.

Aufruf:  python tests/engine.py <Pfad zu AOS_Uebungsdatenbank.json> <Ausgabe.json>
Gegenstück ohne Browser: node tests/engine.mjs <Übungsdatenbank> <Ausgabe.json> (Server-Modul). Beide Ausgaben müssen gleich sein.
Keine persönlichen Werte."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = json.load(open(sys.argv[1], encoding='utf-8'))
OUT = sys.argv[2]
F = json.load(open(ROOT / 'tests' / 'engine-faelle.json', encoding='utf-8'))
HARNESS = (ROOT / 'tests' / 'engine-harness.js').read_text(encoding='utf-8')
NAMES = ['freshData', 'ensureProfileDefaults', 'refSet', 'plDue', 'locDefault', 'plBuild', 'plToSession', 'repTargets', 'addDays', 'loadRatio', 'deloadSignals', 'learn']

JS = """([harness, names, A])=>{ eval(harness.replace('if (typeof module','if (false && typeof module'));
  const E={}; names.forEach(n=>{ E[n]=new Function('return '+n)(); });
  E.setData=d=>{ S=d; }; E.getRef=()=>REF; E.afterSetData=()=>syncInit();
  return JSON.stringify(aosHarness(E, A)); }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.clock.set_fixed_time(F['today'] + 'T10:00:00')
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        A = {'plan': F['plan'], 'ex': DB, 'profiles': F['profiles'], 'from': F['from'], 'to': F['to']}
        r = await pg.evaluate(JS, [HARNESS, NAMES, A])
        await b.close()
    open(OUT, 'w', encoding='utf-8').write(r)
    res = json.loads(r)
    print('Profile:', len(res), '· Einheiten:', sum(len(x['days']) for x in res), '· Seitenfehler:', len(errs))
    if errs: print(errs[:3]); sys.exit(1)

asyncio.run(main())
