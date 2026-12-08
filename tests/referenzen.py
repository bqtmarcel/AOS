#!/usr/bin/env python3
"""Referenzen und Profile (Sessionplaner 19) mit den echten Daten aus dem privaten Datenrepo.

Aufruf:  python tests/referenzen.py <Pfad zu AOS_Uebungsdatenbank.json> <Pfad zu planner/plan.json>
Geprüft: Niveau-Abgleich (Profi-Werte nie 1:1), Sprint- und Sprungprofil, Wirkung nur auf die Reihenfolge
der Übungen (nie Sätze/Last), Wiedereinstieg nach Pause, Anzeige im Verlauf. Nur erfundene Testwerte."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = json.load(open(sys.argv[1], encoding='utf-8'))
REFS = json.load(open(sys.argv[2], encoding='utf-8'))['rules']['referenzen']
PLAN = {'name': 'Testplan', 'version': 'TEST', 'season': {'first_game': ['2027-03-21']},
        'rules': {'pain_threshold': 3, 'max_session_min': 70, 'warmup_min': 10, 'leg_regions': ['knee'], 'referenzen': REFS},
        'phases': [{'id': 'P1', 'name': 'P1', 'start': '2026-11-16', 'end': '2026-12-06'}, {'id': 'P2', 'name': 'P2', 'start': '2026-12-07', 'end': '2027-01-10'},
                   {'id': 'P3', 'name': 'P3', 'start': '2027-01-11', 'end': '2027-02-07'}, {'id': 'P4', 'name': 'P4', 'start': '2027-02-08', 'end': '2027-03-07'},
                   {'id': 'P5', 'name': 'P5', 'start': '2027-03-08', 'end': '2027-03-21'}], 'blocks': []}

JS = """([plan, ex])=>{
  const out={}; const T=todayISO();
  S=freshData(); S.profile.positions=[{id:'p0',code:'RB',name:'RB',weight:70},{id:'p1',code:'DE',name:'DE',weight:30}];
  S.profile.experience='erfahren'; S.profile.cleanSafe=true; S.profile.heightCm=182;
  S.bodyweight=[{id:'b1',date:addDays(T,-3),kg:92}];
  syncInit(); ensureProfileDefaults(); refSet(plan, ex, '', {nut:null,food:null,recipes:null});
  const sets=()=>REF.plan.blocks.map(b=>b.templates.reduce((a,t)=>a+t.slots.reduce((c,s)=>c+Object.values(s.dose||{}).reduce((x,d)=>x+(+d[0]||0),0),0),0));
  const picks=()=>REF.plan.blocks.map(b=>b.templates.map(t=>t.slots.map(s=>s.candidates[0]).join(',')).join(';')).join('/');
  let before, pickBefore;
  // Niveau: Standard Amateur; 40 yd 4,95 s elektronisch, Broad Jump 265 cm
  S.tests=[{id:'t1',name:'40 yd Sprint',category:'Sprint',date:addDays(T,-5),value:4.95,unit:'s'},{id:'t2',name:'Broad Jump',category:'Sprung & Power',date:addDays(T,-5),value:265,unit:'cm'}];
  const D=REF.plan.rules.referenzen.combine.gruppen.RB; const L=athLevel();
  out.level=L.id; out.pE=refPct(D.forty_s,4.95,true,1); out.pL=refPct(D.forty_s,4.95,true,L.sprint);
  out.bE=refPct(D.broad_jump_cm,265,false,1); out.bL=refPct(D.broad_jump_cm,265,false,L.sprung);
  S.profile.level='nfl'; out.fixed=athLevel().id; S.profile.level=null; out.noChoice=!/apLevel|Spielniveau/.test(athleteSection());
  // Sprintprofil: antrittsschwach (MSS 9, τ 1,4 → F0/V0 ≈ 0,71)
  S.tests.push({id:'t3',name:'40 yd mit Zwischenzeiten',category:'Sprint',date:addDays(T,-4),value:null,unit:'s',
    splits:[9.144,18.288,36.576].map(d=>({m:d,s:Math.round(sprintTime(9,1.4,d)*100)/100}))});
  apReplan(); before=sets(); pickBefore=picks();
  const sp=sprintProfile(); out.sp={ typ:sp.typ, MSS:Math.round(sp.MSS*10)/10, form:Math.round(sp.form*100)/100 };
  // Sprungprofil: Squat Jump 0 / 20 / 40 kg
  [[0,38],[20,30],[40,24]].forEach(([l,h],i)=>S.tests.push({id:'j'+i,name:'Squat Jump',category:'Sprung & Power',date:addDays(T,-2),value:h,unit:'cm',loadKg:l||undefined}));
  const jp=jumpProfile(); out.jp={ typ:jp.typ, F0:Math.round(jp.F0*10)/10, V0:Math.round(jp.V0*100)/100 };
  // Planung: nur Reihenfolge der Kandidaten, Sätze/Dosis unverändert
  const C=tpContext(); out.prefField=(C.pref.field||[])[0]; out.notes=C.notes.filter(n=>/profil/i.test(n)).length;
  apReplan(); const after=sets(); out.setsBefore=before; out.setsAfter=after; out.sameDose = after.every((v,i)=>v<=before[i]); out.pickChanged = picks()!==pickBefore;
  // Anzeige
  ui.profOpen={'v-ref':true}; const h=refSection(); out.section=/Einordnung/.test(h) && /nie als Ziel/.test(h) && /Sprintprofil/.test(h);
  // Wiedereinstieg: letzte Einheit vor 20 Tagen → heute Woche 1; Einheit vor 3 Tagen nach 20 Tagen Pause → Woche 1, vor 9 Tagen → Woche 2
  const sess=d=>({id:uid('s'),status:'absolviert',plannedDate:d,createdAt:d+'T10:00:00Z',log:{exercises:[]},plan:[]});
  S.sessions=[sess(addDays(T,-20))]; out.re1=(returnMode(T)||{}).week||0;
  const bk=plCurrentBlock(T); const P=bk?plBuild(Object.assign(plDefaults(),{ date:T, tpl:bk.templates[0].id, readiness:3 })):null;
  out.reNote=!!(P && !P.error && P.notes.some(n=>/Wiedereinstieg/.test(n))); out.reErr=P&&P.error||null;
  out.reIrv=P&&P.items?P.items.every(x=>{ const r=repMin(String(x.reps)); const m=String(x.rpe||'').match(/[\\d,]+(?=\\s*$)/); const pr=m?num(m[0]):null; if(!r||pr==null||x.sets<=1) return true; return x.sets*r*pctRM(r,pr)<=(x.ex.pattern==='olympic'?25:30)+1e-9; }):false;
  S.sessions=[sess(addDays(T,-40)),sess(addDays(T,-9))]; out.re2=(returnMode(T)||{}).week||0;
  S.sessions=[sess(addDays(T,-10)),sess(addDays(T,-3))]; out.re0=(returnMode(T)||{}).week||0;
  out.reLim=returnMode(addDays(T,0))===null;
  return out; }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        r = await pg.evaluate(JS, [json.loads(json.dumps(PLAN)), DB])
        await b.close()
    print(json.dumps(r, ensure_ascii=False))
    checks = [
        ('Niveau ist Amateur', r['level'] == 'amateur'),
        ('40 yd 4,95 s gegen Combine-RB: unteres Ende', r['pE'] <= 10),
        ('Niveau-Abgleich hebt die Einordnung (nicht 1:1)', r['pL'] > r['pE'] + 20),
        ('Niveau bleibt Amateur, auch wenn im Profil etwas anderes steht', r['fixed'] == 'amateur'),
        ('Keine Niveau-Auswahl im Profil', r['noChoice']),
        ('Broad Jump: Amateur-Einordnung höher als Combine', r['bL'] > r['bE']),
        ('Sprintprofil erkennt Antrittsschwäche', r['sp']['typ'] == 'kraft' and abs(r['sp']['MSS'] - 9) < 0.2),
        ('Sprungprofil berechnet', r['jp']['typ'] in ('kraft', 'tempo', 'ausgewogen') and r['jp']['F0'] > 0 and r['jp']['V0'] > 0),
        ('Profil zieht Schlitten/Starts nach vorn', r['prefField'] == 'sled_push'),
        ('Profil steht in den Planhinweisen', r['notes'] >= 1),
        ('Nie mehr Sätze durch das Profil (nur Reihenfolge)', r['sameDose']),
        ('Profil ändert die Übungswahl', r['pickChanged']),
        ('Anzeige mit Hinweis „nie als Ziel“', r['section']),
        ('Wiedereinstieg: nach 20 Tagen Pause Woche 1', r['re1'] == 1),
        ('Wiedereinstieg: 9 Tage nach Rückkehr Woche 2', r['re2'] == 2),
        ('Kein Wiedereinstieg ohne lange Pause', r['re0'] == 0),
        ('Einheit nach Pause mit Wiedereinstiegs-Hinweis', r['reNote']),
        ('Einheit nach Pause: Umfang je Übung begrenzt (IRV)', r['reIrv']),
    ]
    bad = 0
    for n, ok in checks: print(('OK  ' if ok else 'FEHLER ') + n); bad += not ok
    if errs: print('Seitenfehler:', errs); bad += 1
    print('Fehler:', bad); sys.exit(1 if bad else 0)

asyncio.run(main())
