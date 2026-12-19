#!/usr/bin/env python3
"""Prüft die Leitplanken aus dem Anforderungsprofil (Sessionplaner 20, Trainingspfade 2.4.0).

Aufruf:  python tests/anforderungsprofil.py <AOS_Uebungsdatenbank.json> <plan.json>
Beide Dateien liegen im privaten Datenrepo. Geprüft werden: LB/RB/DE-Gruppenregeln, Spielabstand 48/72 h und dass AOS
kein Feldtraining plant (seit 19.12.2026). Keine persönlichen Werte."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = json.load(open(sys.argv[1], encoding='utf-8'))
RULES = json.load(open(sys.argv[2], encoding='utf-8'))['rules']
PLAN = {'name': 'Testplan', 'version': 'TEST', 'season': {'first_game': ['2027-03-21']},
        'rules': {'pain_threshold': 3, 'max_session_min': 90, 'warmup_min': 10, 'leg_regions': ['knee'],
                  'anforderungsprofil': RULES['anforderungsprofil'], 'referenzen': RULES.get('referenzen')},
        'phases': [{'id': 'P3', 'name': 'P3', 'start': '2027-01-11', 'end': '2027-02-07'}, {'id': 'P4', 'name': 'P4', 'start': '2027-02-08', 'end': '2027-03-07'}],
        'blocks': [], 'games': []}

JS = """([plan, ex])=>{
  const out={}; const setP=(...a)=>{ S.profile.positions=a.map((x,i)=>({id:'p'+i, code:x[0], name:x[0], weight:x[1]})); };
  const init=(pos)=>{ S=freshData(); S.profile.trainingDays=['MON','TUE','THU','FRI']; S.profile.cleanSafe=true; S.profile.experience='erfahren';
    S.bodyweight=[{id:'b1',date:'2026-11-10',kg:90}]; setP(...pos);
    syncInit(); ensureProfileDefaults(); refSet(JSON.parse(JSON.stringify(plan)), ex, '', {nut:null,food:null,recipes:null}); };
  // 2) LB
  init([['MLB',100]]); let C=tpContext();
  out.lb = { nordic:C.req.nordic_hamstring, post:(TP.gruppen.LB.sp||{}).posterior };
  // 3) RB
  init([['RB',100]]); C=tpContext(); out.rb = { neck:C.req.neck_plate_isometric, cc:(TP.gruppen.RB.sp||{}).carry_contact };
  // 4) Edge: Richtungswechsel über Sprünge und seitliche Arbeit (kein Feld-Slot mehr)
  init([['DE',100]]); C=tpContext(); out.de = { jump:tpList(C.groups[0],'jump').slice(0,2), lat:tpList(C.groups[0],'lateral_adductor')[0], cop:C.req.copenhagen_plank };
  // 5) Spielabstand: Einheit mit Sprung- oder Umsetz-Übung in P4, Spiel 1–3 Tage davor
  const b4=REF.plan.blocks.find(b=>b.phase==='P4'); const pw=e=>['jump','jump_loaded','olympic'].includes(e.pattern);
  let day=null; if(b4){ for(let i=0;i<28 && !day;i++){ const d=addDays(b4.start,i); const due=plDue(d);
      if(due.tpl){ const tt=plTemplate(due.block, due.tpl); if(tt && tt.slots.some(s=>pw(REF.exMap[s.candidates[0]]||{}))) day={ d, tpl:due.tpl }; } } }
  out.day=day;
  const run=(after, hard)=>{ const g=addDays(day.d,-after); S.calendar=[{id:'g1',kind:'game',date:g,time:'15:00',title:'Test'}];
    S.fieldLogs=[{id:'gl',kind:'game',date:g,status:'absolviert',rpe:hard?9:5,contact:hard?'hoch':'leicht',snaps:hard?60:20,pain:0,regions:[]}];
    const r=plBuild({ date:day.d, tpl:day.tpl, readiness:4, pain:0, regions:[] });
    return { pw:r.items.some(x=>pw(x.ex)), main:r.items.some(x=>x.role==='main'), notes:r.notes.join(' | ') }; };
  if(day){ out.g1=run(1,false); out.g2n=run(2,false); out.g2h=run(2,true); out.g3h=run(3,true); }
  // Kein Feldtraining in der Planung
  out.field=REF.plan.blocks.some(b=>b.templates.some(t=>t.slots.some(s=>{ const e=REF.exMap[s.candidates[0]]||{}; return s.tp==='field' || e.role==='field' || e.role==='conditioning'; })));
  S.calendar=[]; S.fieldLogs=[]; return out; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        r = await pg.evaluate(JS, [PLAN, DB]); await b.close()
    g = lambda k: r.get(k) or {}
    checks = [
        ('LB: Nordic Hamstring 2×/Woche', r['lb']['nordic'] == 2),
        ('LB: hintere Kette vorgezogen', r['lb']['post'] == 1),
        ('RB: Nacken 2×/Woche, Kontakt-Slot vorgezogen', r['rb']['neck'] == 2 and r['rb']['cc'] == 2),
        ('Edge: Broad Jump und seitliche Sprünge vorn, seitlicher Ausfallschritt, Copenhagen 1×', r['de']['jump'] == ['broad_jump', 'lateral_bound'] and r['de']['lat'] == 'lateral_lunge' and r['de']['cop'] >= 1),
        ('Testtag mit Sprung/Umsetzen in P4 gefunden', bool(r.get('day'))),
        ('1 Tag nach Spiel: keine Power-, keine Hauptübungen', g('g1').get('pw') is False and g('g1').get('main') is False),
        ('2 Tage nach normalem Spiel (48 h): Power wieder erlaubt', g('g2n').get('pw') is True),
        ('2 Tage nach hartem Spiel: keine Sprünge/Umsetzen (72 h)', g('g2h').get('pw') is False and '72 h' in g('g2h').get('notes', '')),
        ('3 Tage nach hartem Spiel: Power wieder erlaubt', g('g3h').get('pw') is True),
        ('Kein Feldtraining in der Planung (kein Feld-Slot, keine Feld- oder Konditionsübung)', r['field'] is False),
    ]
    bad = 0
    for n, ok in checks: print(('OK  ' if ok else 'FEHLER ') + n); bad += not ok
    if errs: print('Seitenfehler:', errs); bad += 1
    print('Fehler:', bad); sys.exit(1 if bad else 0)

asyncio.run(main())
