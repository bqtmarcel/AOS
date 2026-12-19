#!/usr/bin/env python3
"""Erzeugt aus engine/aos-engine.js (App) das Server-Modul supabase/functions/_shared/aos-engine.mjs
für die Supabase-Funktion „coach“ (Coach-Chat-Architektur 4.3). Inhalt Zeile für Zeile gleich, nur:
- Platzhalter für App-Funktionen, die die Engine beim Speichern aufruft (save, pushAgendaUpdate),
- todayISO() mit festem Datum möglich (Server läuft in UTC, das Datum kommt aus Wien),
- Exporte aller Funktionen und Konstanten.
Aufruf: python3 tools/engine-gen.py        (die Action „Klicktest“ prüft, dass die Datei aktuell ist)"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / 'engine' / 'aos-engine.js').read_text(encoding='utf-8')
T = 'function todayISO(){ return isoOf(new Date()); }'
if src.count(T) != 1:
    print('todayISO() nicht gefunden – engine-gen.py anpassen'); sys.exit(1)
src = src.replace(T, 'function todayISO(){ return __TODAY || isoOf(new Date()); }')
names = []
for m in re.finditer(r'^(?:async\s+)?function\s+([\w$]+)|^(?:const|let)\s+([\w$]+)', src, re.M):
    n = m.group(1) or m.group(2)
    if n not in names: names.append(n)
head = ('// ERZEUGT von tools/engine-gen.py aus engine/aos-engine.js – nicht von Hand ändern.\n'
        '// Platzhalter: Auf dem Server speichert die Engine nichts selbst (die App übernimmt Vorschläge über den Abgleich).\n'
        'let __TODAY = null;\n'
        'function save(){}\n'
        'function pushAgendaUpdate(){ return false; }\n')
tail = ('\n// ---- Server-Schnittstelle ----\n'
        'export function aosSetData(d){ S = d; }\n'
        'export function aosGetData(){ return S; }\n'
        'export function aosSetToday(t){ __TODAY = t || null; }\n'
        'export { ' + ', '.join(names) + ' };\n')
out = ROOT / 'supabase' / 'functions' / '_shared' / 'aos-engine.mjs'
out.parent.mkdir(parents=True, exist_ok=True)
new = head + src + tail
old = out.read_text(encoding='utf-8') if out.exists() else ''
if '--check' in sys.argv:
    if old != new: print('supabase/functions/_shared/aos-engine.mjs ist veraltet: python3 tools/engine-gen.py ausführen'); sys.exit(1)
    print('Server-Modul aktuell (' + str(len(names)) + ' Namen)'); sys.exit(0)
out.write_text(new, encoding='utf-8')
print('Server-Modul geschrieben: ' + str(len(names)) + ' Namen')
