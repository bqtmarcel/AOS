#!/usr/bin/env python3
"""Prüft die Leitplanken aus dem Anforderungsprofil (Sessionplaner 20, Trainingspfade 2.2.0).

Aufruf:  python tests/anforderungsprofil.py <AOS_Uebungsdatenbank.json> <plan.json>
Beide Dateien liegen im privaten Datenrepo. Geprüft werden: LB/RB/DE-Gruppenregeln, Kondition im Spielrhythmus,
Spielabstand 48/72 h und die Laufschwelle relativ zur eigenen Höchstgeschwindigkeit. Keine persönlichen Werte."""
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
  const init=(pos, field)=>{ S=freshData(); S.profile.trainingDays=['MON','TUE','THU','FRI']; S.profile.cleanSafe=true; S.profile.experience='erfahren';
    S.bodyweight=[{id:'b1',date:'2026-11-10',kg:90}]; setP(...pos); if(field) S.profile.locations.forEach(l=>{ if(l.id==='loc-field') l.days=[1,4]; });
    syncInit(); ensureProfileDefaults(); refSet(JSON.parse(JSON.stringify(plan)), ex, '', {nut:null,food:null,recipes:null}); };
  // 2) LB
  init([['MLB',100]]); let C=tpContext();
  out.lb = { nordic:C.req.nordic_hamstring, flyIdx:tpList(C.groups[0],'field').indexOf('flying_10m'), post:(TP.gruppen.LB.sp||{}).posterior };
  // 3) RB
  init([['RB',100]]); C=tpContext(); out.rb = { neck:C.req.neck_plate_isometric, cc:(TP.gruppen.RB.sp||{}).carry_contact };
  // 4) Edge
  init([['DE',100]]); C=tpContext(); const fl=tpList(C.groups[0],'field'); out.de = { first:fl[0], l:fl.includes('l_drill'), fly:fl.includes('flying_10m') };
  // 6) Kondition im Spielrhythmus: WR mit Feldtagen, Feldkandidat erzwungen
  const keep=TP.gruppen.WR.k.field; TP.gruppen.WR.k.field=['repeated_sprint'];
  init([['WR',100]], true); const b4=REF.plan.blocks.find(b=>b.phase==='P4');
  const cs=b4 ? b4.templates.flatMap(t=>t.slots).find(s=>s.candidates[0]==='repeated_sprint') : null;
  out.cond = cs ? { dose:cs.dose[2]||cs.dose[1], rest:cs.rest, cond:cs.cond, note:cs.note } : null;
  const m=apReq().rh.meter_je_sprint; out.meter={ P4:['A','D'].map(w=>{ const d=tpCondDose('P4',w).dose; return d[0]*Number(d[1])*m; }), P5:['A'].map(w=>{ const d=tpCondDose('P5',w).dose; return d[0]*Number(d[1])*m; }), IN:(()=>{ const d=tpCondDose('IN','A').dose; return d[0]*Number(d[1])*m; })() };
  // 5) Spielabstand: hartes und normales Spiel, Einheit mit Feldslot 2 Tage danach
  let fieldDay=null; if(b4){ for(let i=0;i<28 && !fieldDay;i++){ const d=addDays(b4.start,i); const due=plDue(d);
      if(due.tpl){ const tt=plTemplate(due.block, due.tpl); if(tt && tt.slots.some(s=>s.tp==='field')) fieldDay={ d, tpl:due.tpl }; } } }
  out.fieldDay=fieldDay;
  const run=(after, hard)=>{ const g=addDays(fieldDay.d,-after); S.calendar=[{id:'g1',kind:'game',date:g,time:'15:00',title:'Test'}];
    S.fieldLogs=[{id:'gl',kind:'game',date:g,status:'absolviert',rpe:hard?9:5,contact:hard?'hoch':'leicht',snaps:hard?60:20,pain:0,regions:[]}];
    const r=plBuild({ date:fieldDay.d, tpl:fieldDay.tpl, readiness:4, pain:0, regions:[] });
    const it=r.items.map(x=>x.ex); return { sprint:it.some(e=>e.pattern==='sprint'||e.pattern==='cod'), main:r.items.some(x=>x.role==='main'), notes:r.notes.join(' | ') }; };
  if(fieldDay){ out.g1=run(1,false); out.g2n=run(2,false); out.g2h=run(2,true); out.g3h=run(3,true); }
  // 1) Laufschwelle: ohne und mit Sprinttest
  S.calendar=[]; S.fieldLogs=[];
  out.thr0=sprintThrTxt();
  S.tests=(S.tests||[]).concat([{ id:'t1', date:todayISO(), splits:[{m:9.14,s:1.70},{m:18.29,s:2.85},{m:36.58,s:4.95}] }]);
  out.thr1=sprintThrTxt();
  TP.gruppen.WR.k.field=keep; return out; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        r = await pg.evaluate(JS, [PLAN, DB]); await b.close()
    g = lambda k: r.get(k) or {}
    checks = [
        ('LB: Nordic Hamstring 2×/Woche', r['lb']['nordic'] == 2),
        ('LB: fliegende Sprints vorne in der Feldliste (Platz 3)', r['lb']['flyIdx'] == 2),
        ('LB: hintere Kette vorgezogen', r['lb']['post'] == 1),
        ('RB: Nacken 2×/Woche, Kontakt-Slot vorgezogen', r['rb']['neck'] == 2 and r['rb']['cc'] == 2),
        ('Edge: Get-off zuerst, L-Drill und fliegende Sprints als Kandidaten', r['de']['first'] == 'de_get_off' and r['de']['l'] and r['de']['fly']),
        ('Kondition: Serien × Sprints, 3 min Serienpause, Spielrhythmus-Hinweis', bool(r['cond']) and r['cond']['rest'] == [180, 180] and r['cond']['cond'] > 30 and 'Spielrhythmus' in r['cond']['note']),
        ('Feste Grenze Sprintmeter (3.5): P4 ≤ 300, P5 ≤ 150, Saison ≤ 150', max(r['meter']['P4']) <= 300 and max(r['meter']['P5']) <= 150 and r['meter']['IN'] <= 150),
        ('Testtag mit Feldslot in P4 gefunden', bool(r.get('fieldDay'))),
        ('1 Tag nach Spiel: keine Sprints, keine Hauptübungen', g('g1').get('sprint') is False and g('g1').get('main') is False),
        ('2 Tage nach normalem Spiel (48 h): Sprints wieder erlaubt', g('g2n').get('sprint') is True),
        ('2 Tage nach hartem Spiel: keine Sprints (72 h)', g('g2h').get('sprint') is False and '72 h' in g('g2h').get('notes', '')),
        ('3 Tage nach hartem Spiel: Sprints wieder erlaubt', g('g3h').get('sprint') is True),
        ('Laufschwelle ohne Sprinttest: Hinweis auf Test', 'Sprinttest' in r['thr0'] and 'km/h' not in r['thr0']),
        ('Laufschwelle mit Sprinttest: persönliche km/h', 'km/h' in r['thr1']),
    ]
    bad = 0
    for n, ok in checks: print(('OK  ' if ok else 'FEHLER ') + n); bad += not ok
    print('Kondition:', r['cond'], 'Meter:', r['meter']); print('Schwelle:', r['thr1'])
    if errs: print('Seitenfehler:', errs); bad += 1
    print('Fehler:', bad); sys.exit(1 if bad else 0)

asyncio.run(main())
