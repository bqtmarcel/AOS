#!/usr/bin/env python3
"""Eigenes Trainingssystem übernehmen (Mehrbenutzer-Spezifikation 6.4, Roadmap M4.17) – Prüfung mit der echten Übungsdatenbank.

Aufruf:  python tests/import.py <Pfad zu AOS_Uebungsdatenbank.json>
Die Datenbank liegt im privaten Datenrepo; der Test läuft dort in der Action „Gruppentest“.
Geprüft: Einlesen von Text (starkes, mittleres, schwaches System) und Strong-Export, Zuordnung, Football-Check,
Vorlieben in der Engine (stark: alle Slots, mittel: nur Hauptübungen) und der Schritt im Onboarding.
Alle Pläne sind frei erfunden, keine persönlichen Werte."""
import asyncio, json, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = json.load(open(sys.argv[1], encoding='utf-8'))

STARK = """Montag – Unterkörper
1. Box Jump 4x3
2. Kniebeuge 4x5 90 kg @8
3. RDL 3x6
4. Bulgarian Split Squat 3x8/Seite
5. Copenhagen Plank 2x20s
6. Pallof Press 3x10

Dienstag – Oberkörper
Med Ball Chest Pass 4x3
Bankdrücken 4x5 70 kg RPE 8
Klimmzüge 4x6
KH Rudern 3x10
Nacken mit Scheibe 2x15
Face Pulls 3x15

Donnerstag – Unterkörper Power
Hang Power Clean 5x2
Trap Bar Deadlift 3x3 130 kg
Lateral Bound 3x3
Nordic Curl 3x4
Farmers Walk 3x30 m

Freitag – Oberkörper Power
Push Press 4x3
Schrägbank KH 3x8
Chin Ups 3x8
Landmine Rotation 3x6
Band Pull Aparts 2x20"""

MITTEL = """Tag A
Squat 5x5 80kg
Bench Press 5x5 60kg
Barbell Row 5x5
Plank 3x60s

Tag B
Squat 5x5
Overhead Press 5x5
Deadlift 1x5 120kg
Pull Ups 3x8"""

SCHWACH = """Push
Brustpresse Maschine 4x12
Seitheben 4x15
Trizepsdrücken 3x12

Pull
Latzug 4x12
Bizeps Curl 4x12

Beine
Beinpresse 4x12
Beinbeuger 3x15
Wadenheben 4x20"""

STRONG = """Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-11-02 18:00:00,"Lower",60m,"Squat (Barbell)",1,90,5,0,0,"","",7
2026-11-02 18:00:00,"Lower",60m,"Romanian Deadlift (Barbell)",1,80,8,0,0,"","",
2026-11-04 18:00:00,"Upper",55m,"Bench Press (Barbell)",1,70,5,0,0,"","",8
2026-11-04 18:00:00,"Upper",55m,"Pull Up",1,0,8,0,0,"","",
2026-11-06 18:00:00,"Lower",60m,"Deadlift (Trap bar)",1,130,3,0,0,"","",8
2026-11-09 18:00:00,"Lower",60m,"Squat (Barbell)",1,92.5,5,0,0,"","",8
2026-11-11 18:00:00,"Upper",55m,"Bench Press (Barbell)",1,72.5,5,0,0,"","",8
2026-11-13 18:00:00,"Lower",60m,"Leg Press",1,180,10,0,0,"","","""

PLAN = {'name': 'Testplan', 'version': 'TEST', 'season': {'first_game': ['2027-03-21']}, 'rules': {'pain_threshold': 3, 'warmup_min': 10, 'leg_regions': ['knee']},
        'phases': [{'id': 'P1', 'name': 'P1', 'start': '2026-11-16', 'end': '2026-12-06'}, {'id': 'P2', 'name': 'P2', 'start': '2026-12-07', 'end': '2027-01-10'},
                   {'id': 'P3', 'name': 'P3', 'start': '2027-01-11', 'end': '2027-02-07'}, {'id': 'P4', 'name': 'P4', 'start': '2027-02-08', 'end': '2027-03-07'},
                   {'id': 'P5', 'name': 'P5', 'start': '2027-03-08', 'end': '2027-03-21'}], 'blocks': [], 'games': [{'date': '2027-04-10'}]}

READ = """([t, min])=>{ const R=sysRead(t); const C=sysCheck(R, min); return { src:R.source, ok:R.items.filter(x=>x.st==='ok').length, unsure:R.items.filter(x=>x.st==='unsure').map(x=>x.raw),
  unknown:R.unknown, days:R.days, perWeek:R.perWeek, split:sysSplit(R), score:C.score, level:C.level, prefs:sysPrefs(R, C.level), roles:sysPrefs(R, C.level).map(id=>REF.exMap[id].role),
  lifts:['sq','bp','dl'].map(k=>sysLift(R,k)) }; }"""

# Engine: gleiches Profil ohne und mit Vorlieben (Stufe stark bzw. mittel); gezählt wird, welche Übungen die Blöcke P1–P4 tatsächlich planen
ENGINE = """([plan, ex, text, level])=>{
  const setup=()=>{ S=freshData(); S.profile.positions=[{id:'p0',code:'TE',name:'TE',weight:100}]; S.profile.trainingDays=['MON','TUE','THU','FRI'];
    S.profile.cleanSafe=true; S.profile.experience='erfahren'; S.bodyweight=[{id:'b1',date:'2026-11-10',kg:100}]; syncInit(); ensureProfileDefaults(); };
  const run=()=>{ refSet(JSON.parse(JSON.stringify(plan)), ex, '', {nut:null,food:null,recipes:null}); const out={};
    REF.plan.blocks.filter(b=>['P1','P2','P3','P4'].includes(b.phase)).forEach(b=>b.templates.forEach(t=>t.slots.forEach(s=>{ out[b.phase+'|'+t.id+'|'+(s.tp||s.id)]={ id:s.candidates[0], role:s.role, main:/^main_/.test(s.tp||'') }; })));
    return out; };
  setup(); refSet(JSON.parse(JSON.stringify(plan)), ex, '', {nut:null,food:null,recipes:null}); const base=run();
  const R=sysRead(text); sysApply(R, 60); if(level) S.profile.imported.level=level; S.profile.exPrefs=sysPrefs(R, S.profile.imported.level);
  const withP=run(); const P=new Set(S.profile.exPrefs); const err=[];
  const cnt=o=>Object.values(o).filter(x=>P.has(x.id)).length; const changed=Object.keys(withP).filter(k=>base[k] && base[k].id!==withP[k].id);
  REF.plan.blocks.forEach(b=>b.templates.forEach(t=>{ const ids=t.slots.filter(s=>(s.dose||{})[2]).map(s=>s.candidates[0]); if(new Set(ids).size<ids.length) err.push(b.phase+' '+t.id+': Übung doppelt');
    if(b.phase!=='IN' && t.id!=='IN2' && !t.slots.some(s=>s.role==='main')) err.push(b.phase+' '+t.id+': keine Hauptübung'); }));
  const C=tpContext(); Object.values(withP).forEach(x=>{ if(C.excl.has(x.id)) err.push('ausgeschlossen: '+x.id); });
  return { diff:changed.map(k=>k+': '+base[k].id+' → '+withP[k].id), level:S.profile.imported.level, before:cnt(base), after:cnt(withP), changed:changed.length, changedNonMain:changed.filter(k=>!withP[k].main).length, err }; }"""

async def onboarding(pg):
    """Durchklicken: Einrichtung mit eigenem Plan als Text."""
    await pg.evaluate("""([plan, ex])=>{ S=freshData(); syncInit(); ensureProfileDefaults(); refSet(plan, ex, '', {nut:null,food:null,recipes:null}); ui.view='uebersicht'; ACT.obOpen(); }""", [PLAN, DB])
    nxt = lambda: pg.click('[data-act="obNext"]')
    await nxt()                                                    # Willkommen
    await pg.select_option('#ob-main', 'RB'); await nxt()          # Position
    await pg.fill('#ob-h', '182'); await pg.fill('#ob-kg', '92'); await pg.fill('#ob-by', '1995'); await nxt()
    await pg.click('[data-v="clean:1"]'); await nxt()              # Erfahrung
    await pg.fill('#sys-text', STARK); await nxt()                 # Eigenes System: Weiter liest ein und zeigt das Ergebnis
    shown = await pg.locator('#onboarding').inner_text()
    await nxt()                                                    # Ergebnis übernehmen → Trainingsstand
    sq = await pg.input_value('#ob-sq-kg')
    for v in ['w8:6-8', 'last:kurz', 'lifts:ja']: await pg.click('[data-v="%s"]' % v)
    await nxt(); await nxt()                                       # Trainingsstand, Trainingsort
    days = await pg.evaluate("()=>ui.ob.d.days")
    await nxt(); await nxt()                                       # Trainingstage, Einschränkungen
    await pg.click('[data-act="obFinish"]')
    p = await pg.evaluate("()=>({ imp:S.profile.imported, prefs:(S.profile.exPrefs||[]).length, tests:S.tests.filter(t=>t.source==='selbstangabe').map(t=>t.name) })")
    return shown, sq, days, p

async def main():
    bad = 0
    def check(name, ok, info=''):
        nonlocal bad; print(('OK  ' if ok else 'FEHLER ') + name + (' · ' + str(info) if info else '')); bad += not ok
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 390, 'height': 844}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'index.html').as_uri()); await pg.wait_for_timeout(300)
        await pg.evaluate("db=>{ REF.ex=db; REF.exMap={}; db.exercises.forEach(e=>{ REF.exMap[e.id]=e; }); }", DB)
        r = await pg.evaluate(READ, [STARK, 70])
        check('Starkes System: Stufe stark', r['level'] == 'stark', '%d/12' % r['score'])
        check('Starkes System: ≥ 20 Übungen sicher erkannt, nichts verloren', r['ok'] >= 20 and not r['unknown'], '%d sicher, unsicher %s' % (r['ok'], r['unsure']))
        check('Starkes System: Tage Mo/Di/Do/Fr, Ober-/Unterkörper', r['days'] == ['MON', 'TUE', 'THU', 'FRI'] and r['split'] == 'Ober-/Unterkörper', r['days'])
        check('Starkes System: Startgewichte Kniebeuge, Bank, Trap Bar', all(r['lifts']), r['lifts'])
        r = await pg.evaluate(READ, [MITTEL, 60])
        check('Mittleres System: Stufe mittel, Vorlieben nur Hauptübungen', r['level'] == 'mittel' and r['prefs'] and set(r['roles']) == {'main'}, '%d/12 %s' % (r['score'], r['prefs']))
        r = await pg.evaluate(READ, [SCHWACH, 60])
        check('Schwaches System: Stufe schwach, keine Vorlieben, Maschinen nicht erkannt', r['level'] == 'schwach' and not r['prefs'] and any('Beinpresse' in u for u in r['unknown']), '%d/12' % r['score'])
        r = await pg.evaluate(READ, [STRONG, 60])
        check('Strong-Export: 3 pro Woche Mo/Mi/Fr, Startgewichte, Leg Press nicht erkannt', r['src'] == 'strong' and r['perWeek'] == 3 and r['days'] == ['MON', 'WED', 'FRI'] and all(r['lifts']) and r['unknown'] == ['Leg Press'], r)
        e = await pg.evaluate(ENGINE, [PLAN, DB, STARK, None])
        check('Engine stark: mehr eigene Übungen geplant, Regeln eingehalten', e['after'] > e['before'] and not e['err'], e)
        e = await pg.evaluate(ENGINE, [PLAN, DB, MITTEL, None])
        check('Engine mittel: Hauptübungen folgen den Vorlieben, Rest unverändert', e['level'] == 'mittel' and e['changed'] > 0 and e['changedNonMain'] == 0 and not e['err'], e)
        shown, sq, days, prof = await onboarding(pg)
        check('Onboarding: Ergebnis mit Football-Check sichtbar', 'Football-Check' in shown and 'Das übernimmt AOS' in shown)
        check('Onboarding: Startgewicht und Tage vorausgefüllt', sq == '90' and days == ['MON', 'TUE', 'THU', 'FRI'], (sq, days))
        check('Onboarding: im Profil gespeichert, Selbstangaben als Test', prof['imp'] and prof['imp']['level'] == 'stark' and prof['prefs'] > 5 and len(prof['tests']) == 3, prof)
        await b.close()
    if errs: print('Seitenfehler:', errs); bad += 1
    print('Fehler:', bad); sys.exit(1 if bad else 0)

asyncio.run(main())
