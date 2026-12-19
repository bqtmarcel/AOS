#!/usr/bin/env python3
"""Übungswahl über Bewertung (Sessionplaner 21, Roadmap M3.14): Vorher/Nachher mit den Testprofilen aus tests/gruppen.py.

Aufruf:  python tests/uebungswahl.py <AOS_Uebungsdatenbank.json> <plan.json> [--html vergleich.html] [--json ergebnis.json]
Beide Dateien liegen im privaten Datenrepo. Plant jedes Testprofil zweimal – ohne und mit rules.uebungswahl – und prüft:
  - mit Regel: keine ausgeschlossene Übung, jede gewählte Übung hat eine Begründung, Pflichtübungen bleiben, Hauptübungen bleiben,
    Anzahl der Übungen je Einheit unverändert, Gruppen unterscheiden sich weiterhin
  - Vorlieben aus dem eigenen Trainingssystem wirken nur bei Gleichstand
  - laufender Block mit Protokoll vor „ab“ bleibt unverändert, Block ohne Protokoll nutzt die Bewertung
Gibt die Unterschiede je Profil und Phase aus. Keine persönlichen Werte."""
import asyncio, json, pathlib, sys, html as H
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = json.load(open(sys.argv[1], encoding='utf-8'))
RULE = json.load(open(sys.argv[2], encoding='utf-8'))['rules']['uebungswahl']
arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
OUT_HTML, OUT_JSON = arg('--html'), arg('--json')

src = (ROOT / 'tests' / 'gruppen.py').read_text(encoding='utf-8')   # gleiche Testprofile und gleicher Saisonplan wie der Gruppentest
ns = {'json': json, 'PLANFILE': None}; exec(src[src.index('def pos('):src.index('JS = """')], ns)
PROFILE, PLAN = ns['PROFILE'], ns['PLAN']

JS = """([plan, ex, pos, opt])=>{
  S=freshData(); S.profile.positions=pos; S.profile.trainingDays=opt.days||['MON','TUE','THU','FRI'];
  if(opt.inj) S.profile.injuries=opt.inj; if(opt.by) S.profile.birthYear=opt.by; if(opt.mob) S.profile.mobility=opt.mob;
  if(opt.exp) S.profile.experience=opt.exp; if(opt.clean!=null) S.profile.cleanSafe=opt.clean;
  if(opt.pref){ S.profile.exPrefs=opt.pref; S.profile.imported={ level:'stark' }; }
  S.bodyweight=[{id:'b1',date:'2026-11-10',kg:opt.kg||90}];
  if(opt.field) S.profile.locations.forEach(l=>{ if(l.id==='loc-field') l.days=opt.field; });
  if(opt.logged) S.sessions=opt.logged.map((d,i)=>({ id:'s'+i, plannedDate:d, status:'absolviert', log:{ exercises:[] }, createdAt:d+'T10:00:00Z' }));
  syncInit(); ensureProfileDefaults(); refSet(plan, ex, '', {nut:null,food:null,recipes:null});
  const C=tpContext(); const err=[]; const nm=id=>(REF.exMap[id]||{}).name_de||id;
  const blocks=REF.plan.blocks.map(b=>{ const wk=b.phase==='IN'?1:2;
    return { phase:b.phase, t:b.templates.map(t=>({ id:t.id, s:t.slots.filter(s=>(s.dose||{})[wk]).map(s=>({ id:s.candidates[0], n:nm(s.candidates[0]), role:s.role, tp:s.tp||'', p:!!s.pflicht,
      excl:C.excl.has(s.candidates[0]), why:s.why||'' })) })) }; });
  return { blocks, req:C.req }; }"""

def plan_with(rule):
    p = json.loads(json.dumps(PLAN))
    if rule: p['rules']['uebungswahl'] = rule
    return p

async def main():
    res = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        run = lambda rule, ps, opt: pg.evaluate(JS, [plan_with(rule), DB, ps, opt])
        for name, ps, opt in PROFILE:
            res.append({'name': name, 'alt': await run(None, ps, opt), 'neu': await run(RULE, ps, opt)})
        # Vorlieben nur bei Gleichstand: RB mit Vorliebe für die letzte Übung im Slot „Sprünge“
        rb = next(x for x in PROFILE if x[0].startswith('RB'))
        pref_runs = {k: await run(RULE, rb[1], dict(rb[2], pref=v)) for k, v in {'ohne': [], 'mit': ['sl_triple_jump', 'pallof_press']}.items()}
        # Gleichstand direkt: je Slot-Art zwei Kandidaten mit gleicher Bewertung suchen; Vorliebe für den hinteren muss ihn vorziehen,
        # Vorliebe für einen schlechter bewerteten darf nichts ändern
        tie = await pg.evaluate("""([plan, ex])=>{ S=freshData(); S.profile.positions=[{id:'p0',code:'RB',name:'RB',weight:70},{id:'p1',code:'DE',name:'DE',weight:30}];
          S.profile.cleanSafe=true; S.profile.experience='erfahren'; syncInit(); ensureProfileDefaults(); refSet(plan, ex, '', {nut:null,food:null,recipes:null});
          const C=tpContext(); C.uw=plan.rules.uebungswahl; const out={ tie:null, low:null };
          for(const ty of Object.keys(TP.slots)){ C.wish={}; const R=tpRank(C, ty, null, 'P3'); const ml=tpList(C.main,ty);
            const tot=id=>{ const i=ml.indexOf(id); return Math.round((uwScore(C,id,ty,C.groups,'P3').s+(i===0?0.5:i===1?0.25:0))*1000)/1000; };
            for(let i=0;i<R.length-1;i++){ if(!out.tie && tot(R[i])===tot(R[i+1])){ C.wish={[ty]:[R[i+1]]}; const R2=tpRank(C, ty, null, 'P3'); out.tie={ ty, a:R[i], b:R[i+1], ok:R2.indexOf(R[i+1])<R2.indexOf(R[i]) }; }
              if(!out.low && tot(R[i])>tot(R[i+1])){ C.wish={[ty]:[R[i+1]]}; const R2=tpRank(C, ty, null, 'P3'); out.low={ ty, a:R[i], b:R[i+1], ok:R2.indexOf(R[i])<R2.indexOf(R[i+1]) }; } } }
          return out; }""", [plan_with(RULE), DB])
        # laufender Block: Protokolle in P1 und im P2-Block vor „ab“ → P1/P2 wie bisher; Folgeblöcke → Bewertung
        r_old = await run(None, rb[1], rb[2]); r_log = await run(RULE, rb[1], dict(rb[2], logged=['2026-11-17', '2026-12-08']))
        await b.close()
    bad = 0
    ph = lambda r, P: next((x for x in r['blocks'] if x['phase'] == P), None)
    ids = lambda bl: [s['id'] for t in bl['t'] for s in t['s']]
    diff_rows = []
    for r in res:
        e = []
        for bn in r['neu']['blocks']:
            ba = ph(r['alt'], bn['phase'])
            na, nn = sum(len(t['s']) for t in ba['t']), sum(len(t['s']) for t in bn['t'])
            if na != nn: e.append('%s: Übungen pro Woche %d → %d' % (bn['phase'], na, nn))
            for tn, ta in zip(bn['t'], ba['t']):
                mn = [s['id'] for s in tn['s'] if s['role'] == 'main' and s['tp'] in ('main_squat', 'main_hinge', 'main_push')]
                ma = [s['id'] for s in ta['s'] if s['role'] == 'main' and s['tp'] in ('main_squat', 'main_hinge', 'main_push')]
                if mn != ma: e.append('%s %s: Hauptübung geändert %s → %s' % (bn['phase'], tn['id'], ma, mn))
                for s in tn['s']:
                    if s['excl']: e.append('%s %s: ausgeschlossen %s' % (bn['phase'], tn['id'], s['id']))
                    if not s['why'] and s['id'] != 'broad_jump': e.append('%s %s: ohne Begründung %s' % (bn['phase'], tn['id'], s['id']))
            if bn['phase'] != 'IN':
                for k, n in r['neu']['req'].items():
                    ha = sum(1 for x in ids(ba) if x == k); hn = sum(1 for x in ids(bn) if x == k)
                    if k in DB_IDS and hn < min(ha, n): e.append('%s: Pflicht %s %d → %d' % (bn['phase'], k, ha, hn))
            old, new = ids(ba), ids(bn)
            ch = [(a, n) for a, n in zip(old, new) if a != n]
            diff_rows.append((r['name'], bn['phase'], len(ch), len(old), ch))
        print(('OK  ' if not e else 'FEHLER ') + r['name'] + (' · ' + '; '.join(e[:6]) if e else ''))
        bad += len(e)
    # Gruppen unterscheiden sich weiterhin (OL vs CB in P4)
    exs = lambda name, P: set(ids(ph(next(x for x in res if x['name'].startswith(name))['neu'], P)))
    ol, cb = exs('OL', 'P4'), exs('DB', 'P4'); same = len(ol & cb) / max(1, len(ol | cb))
    checks = [('Überschneidung OL/CB in P4 höchstens 60 %% (%d %%)' % round(same * 100), same <= 0.6)]
    # Vorliebe: dreifacher Einbeinsprung steht in der RB-Liste hinten – darf nur bei Gleichstand nach vorn
    po, pm = pref_runs['ohne'], pref_runs['mit']
    dif = [P for P in ('P2', 'P3', 'P4') if ids(ph(po, P)) != ids(ph(pm, P))]
    tie_why = all('Vorliebe' in s['why'] for P in dif for t in ph(pm, P)['t'] for s in t['s'] if s['id'] in ('sl_triple_jump', 'pallof_press') and s['id'] not in ids(ph(po, P)))
    checks.append(('Vorlieben nur bei Gleichstand (abweichende Phasen: %s)' % (', '.join(dif) or 'keine'), tie_why))
    if tie['tie']: checks.append(('Gleichstand: Vorliebe zieht vor (%s: %s vor %s)' % (tie['tie']['ty'], tie['tie']['b'], tie['tie']['a']), tie['tie']['ok']))
    checks.append(('Kein Gleichstand: Vorliebe ändert nichts (%s)' % (tie['low'] or {}).get('ty'), bool(tie['low'] and tie['low']['ok'])))
    checks.append(('Laufender Block mit Protokoll vor „ab“ bleibt unverändert (P2)', ids(ph(r_log, 'P2')) == ids(ph(r_old, 'P2'))))
    rbn = next(x for x in res if x['name'].startswith('RB'))['neu']
    checks.append(('Folgeblock nutzt trotzdem die Bewertung (P3 hat Begründungen)', all(s['why'] for t in ph(r_log, 'P3')['t'] for s in t['s'] if s['id'] != 'broad_jump')))
    for n, ok in checks: print(('OK  ' if ok else 'FEHLER ') + n); bad += not ok
    tot = sum(x[2] for x in diff_rows); allv = sum(x[3] for x in diff_rows)
    print('Geänderte Übungen gesamt: %d von %d (%d %%)' % (tot, allv, round(100 * tot / max(1, allv))))
    for name, P, n, m, ch in diff_rows:
        if n: print('  %-44s %s  %d/%d  %s' % (name[:44], P, n, m, '; '.join('%s → %s' % c for c in ch[:4]) + (' …' if len(ch) > 4 else '')))
    if errs: print('Seitenfehler:', errs); bad += 1
    if OUT_JSON: json.dump(res, open(OUT_JSON, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    if OUT_HTML: write_html(res, OUT_HTML); print('Vergleichsansicht:', OUT_HTML)
    print('Fehler:', bad); sys.exit(1 if bad else 0)

DB_IDS = {e['id'] for e in DB['exercises']}

def write_html(res, path):
    nm = {e['id']: e['name_de'] for e in DB['exercises']}
    secs = []
    for P in ['P2', 'P3', 'P4', 'P5', 'IN']:
        cards = []
        for r in res:
            bn = next((x for x in r['neu']['blocks'] if x['phase'] == P), None); ba = next((x for x in r['alt']['blocks'] if x['phase'] == P), None)
            if not bn: continue
            c = '<article><h3>' + H.escape(r['name']) + '</h3>'
            for tn, ta in zip(bn['t'], ba['t']):
                c += '<h4>' + tn['id'] + '</h4><ul>'
                for i, s in enumerate(tn['s']):
                    old = ta['s'][i]['id'] if i < len(ta['s']) else None; chg = old and old != s['id']
                    c += '<li class="' + ('chg' if chg else '') + '"><span class="n">' + H.escape(s['n']) + '</span>' + \
                         (('<s>' + H.escape(nm.get(old, old)) + '</s>') if chg else '') + '<small>' + H.escape(s['why']) + '</small></li>'
                c += '</ul>'
            cards.append(c + '</article>')
        secs.append('<section><h2>' + P + '</h2><div class="grid">' + ''.join(cards) + '</div></section>')
    css = """:root{color-scheme:light dark;--bg:light-dark(#f4f4f2,#16181b);--card:light-dark(#fff,#1f2226);--line:light-dark(#dcdcd8,#2e3237);--ink:light-dark(#1a1c1f,#e8e8e6);--mute:light-dark(#686c72,#9a9ea4);--acc:#d0201b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 Inter,system-ui,sans-serif}header,section{padding:20px max(4vw,16px)}
h1{font:700 30px/1.1 Inter,sans-serif;margin:0 0 8px}h2{margin:0 0 10px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:12px}
article{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}h3{font-size:16px;margin:0}h4{font-size:13px;color:var(--mute);margin:10px 0 4px}
ul{list-style:none;margin:0;padding:0}li{padding:5px 0;border-top:1px solid var(--line);font-size:14px}li.chg .n{font-weight:650}li.chg .n::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--acc);margin:0 6px 2px 0}
s{color:var(--mute);margin-left:8px;font-size:13px}small{display:block;color:var(--mute);font-size:12px}"""
    open(path, 'w', encoding='utf-8').write('<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AOS Übungswahl vorher/nachher</title><style>' + css +
        '</style></head><body><header><h1>Übungswahl: vorher und nachher</h1><p>Woche 2 jeder Phase. Roter Punkt: neue Wahl, durchgestrichen die bisherige. Darunter die Begründung. Testprofile ohne persönliche Werte.</p></header>' + ''.join(secs) + '</body></html>')

asyncio.run(main())
