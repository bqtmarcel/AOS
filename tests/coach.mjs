// Coach-Chat ohne Netz testen (Roadmap C4–C6): Werkzeuge, Vorschläge, Zahlenprüfung und Gesprächsablauf mit einem
// nachgestellten Modell. Daten: Testprofil (RB 70 / DE 30) mit drei simulierten Trainingswochen. Keine persönlichen Werte.
// Aufruf: node tests/coach.mjs <Pfad zu AOS_Uebungsdatenbank.json>
import fs from 'node:fs';
const E = await import('../supabase/functions/_shared/aos-engine.mjs');
const K = await import('../supabase/functions/_shared/coach-kern.mjs');
const DB = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const F = JSON.parse(fs.readFileSync(new URL('./engine-faelle.json', import.meta.url), 'utf8'));
const HEUTE = '2027-01-12';   // Dienstag in P3
let fehler = 0; const ok = (b, m) => { console.log((b ? 'OK  ' : 'FEHLER ') + m); if (!b) fehler++; };

// ---- Testathlet aufbauen: wie in der App planen und protokollieren ----
E.aosSetToday(HEUTE);
const S = E.freshData(); S.profile.positions = [{ id: 'p0', code: 'RB', name: 'RB', weight: 70 }, { id: 'p1', code: 'DE', name: 'DE', weight: 30 }];
S.profile.cleanSafe = true; S.profile.experience = 'erfahren'; S.bodyweight = [{ id: 'b1', date: '2026-11-10', kg: 92 }];
S.tests.push({ id: 't1', name: 'Kniebeuge', value: 150, unit: 'kg', reps: 3, date: '2026-11-12' });
E.aosSetData(S); E.ensureProfileDefaults(); E.refSet(JSON.parse(JSON.stringify(F.plan)), DB, '', { nut: null, food: null, recipes: null });
for (let d = '2026-12-14'; d < HEUTE; d = E.addDays(d, 1)) {
  const due = E.plDue(d); if (!due.tpl) continue;
  const r = E.aosEinheitAnlegen(E.aosCheckin({ datum: d })); if (!r.ok) continue; const s = r.session;
  s.log = { form: 3, durationMin: 55, loggedAt: d + 'T18:00:00Z', exercises: s.plan.map(pe => ({ planExId: pe.id, name: pe.name, metric: pe.metric || 'kraft',
    sets: Array.from({ length: pe.sets || 1 }, (_, j) => ({ reps: E.repTargets(pe)[j] || 5, kg: typeof pe.loadKg === 'number' ? pe.loadKg : 40, rpe: 8 })) })) };
  s.status = 'absolviert';
}
const rows = [...E.syncRecords(S)].map(([key, data]) => ({ key, data, updated_at: '2027-01-11T10:00:00Z', deleted: false }));
const planOhnePhasenblocks = JSON.parse(JSON.stringify(F.plan));
const ctx = K.kontext({ rows, docs: { planer: planOhnePhasenblocks, uebungen: DB }, team: null, planner: null, heute: HEUTE });
ok(ctx.S.sessions.filter(s => s.log).length >= 8, 'Datenstand aus den Datensätzen gebaut (' + ctx.S.sessions.filter(s => s.log).length + ' protokollierte Einheiten)');

// ---- Lagebild: keine persönlichen Daten ----
const lb = K.lagebild(ctx); const lbs = JSON.stringify(lb);
ok(lb.phase && lb.naechste_einheit && /Running Back/.test(lb.positionsgruppen), 'Lagebild: Phase, nächste Einheit, Positionsgruppen · ' + lbs.slice(0, 160));
ok(!/92|150|Kniebeuge/.test(lbs), 'Lagebild ohne Körpergewicht, Tests, Übungen');

// ---- Lese-Werkzeuge ----
const nx = lb.naechste_einheit.datum;
const h = K.werkzeug(ctx, 'heute', { datum: nx }); ok(h.ok && h.ergebnis.uebungen && h.ergebnis.uebungen.length >= 4, 'heute: Einheit mit ' + (h.ergebnis.uebungen || []).length + ' Übungen');
const ee = K.werkzeug(ctx, 'einheit_erklaeren', { datum: nx }); ok(ee.ok && ee.ergebnis.uebungen.some(u => (u.gruende || []).length), 'einheit_erklaeren: mit Begründungen');
const w = K.werkzeug(ctx, 'woche', {}); ok(w.ok && w.ergebnis.tage.length === 7, 'woche: 7 Tage · ' + w.ergebnis.tage.join(' | '));
const le = K.werkzeug(ctx, 'last_erklaeren', { uebung: 'kniebeuge' }); ok(le.ok, 'last_erklaeren: ' + JSON.stringify(le.ergebnis || le.grund).slice(0, 200));
const v = K.werkzeug(ctx, 'verlauf', { uebung: 'Bankdrücken', wochen: 6 }); ok(v.ok && Array.isArray(v.ergebnis.einheiten), 'verlauf: ' + (v.ergebnis ? v.ergebnis.einheiten.length : 0) + ' Einheiten');
ok(K.werkzeug(ctx, 'uebung_info', { uebung: 'Trap Bar' }).ok, 'uebung_info findet „Trap Bar“');
ok(!K.werkzeug(ctx, 'uebung_info', { uebung: 'Bizepsmaschine Deluxe' }).ok, 'uebung_info: unbekannte Übung → Fehler statt Raten');
ok(K.werkzeug(ctx, 'belastung', {}).ok, 'belastung');
ok(K.werkzeug(ctx, 'regel_nachschlagen', { thema: 'olympisch' }).ok, 'regel_nachschlagen');

// ---- Änderungs-Werkzeuge: nur Vorschlag, Daten unverändert ----
const vorher = JSON.stringify(ctx.S);
const tf = K.werkzeug(ctx, 'tag_frei', { datum: nx }); ok(tf.ok && tf.vorschlag && tf.vorschlag.vorschau.length, 'tag_frei: Vorschau · ' + (tf.vorschlag ? tf.vorschlag.vorschau.join(' | ') : tf.grund));
const ha = K.werkzeug(ctx, 'heute_anpassen', { datum: nx, minuten: 30, schmerz: 5, regionen: ['knee'] });
ok(ha.ok && ha.vorschlag.vorschau.some(z => /Dauer/.test(z)), 'heute_anpassen: 30 min + Knie · ' + (ha.vorschlag ? ha.vorschlag.vorschau.slice(-2).join(' | ') : ha.grund));
const hn = K.werkzeug(ctx, 'heute_anpassen', { datum: nx });
const dauer = z => +((z.vorschlag.vorschau.find(x => /Dauer/.test(x)) || '').match(/\d+/) || [0])[0];
ok(dauer(ha) <= 35 && dauer(ha) < dauer(hn), 'Engine kürzt auf das Zeitbudget (' + dauer(hn) + ' → ' + dauer(ha) + ' min)');
const td = K.werkzeug(ctx, 'trainingstage', { tage: ['MON', 'WED', 'FRI'] }); ok(td.ok && td.vorschlag.vorschau[0].includes('Mo, Mi, Fr'), 'trainingstage: ' + (td.vorschlag ? td.vorschlag.vorschau.slice(0, 3).join(' | ') : td.grund));
ok(!K.werkzeug(ctx, 'einheitsdauer', { minuten: 50 }).ok, 'einheitsdauer: nur erlaubte Werte');
ok(K.werkzeug(ctx, 'einheitsdauer', { minuten: 45 }).ok, 'einheitsdauer 45');
ok(!K.werkzeug(ctx, 'termin', { datum: E.addDays(HEUTE, 5), art: 'spiel' }).ok, 'termin: Spiel ohne Kickoff-Zeit abgelehnt');
{ let d = E.addDays(HEUTE, -1); while (!E.fieldDayOk(d)) d = E.addDays(d, -1);
  ok(K.werkzeug(ctx, 'feld_eintragen', { datum: d, haerte: 'hart' }).ok, 'feld_eintragen (Mo/Mi/Fr, Härte)');
  let x = E.addDays(HEUTE, -1); while (E.fieldDayOk(x)) x = E.addDays(x, -1);
  ok(!K.werkzeug(ctx, 'feld_eintragen', { datum: x, haerte: 'mittel' }).ok, 'feld_eintragen: kein Feldtraining an anderen Tagen'); }
ok(!K.werkzeug(ctx, 'tag_frei', { datum: '2020-01-01' }).ok, 'tag_frei: Datum in der Vergangenheit abgelehnt');
ok(JSON.stringify(ctx.S) === vorher, 'Vorschläge ändern den Datenstand des Athleten nicht');
ok(K.werkzeug(ctx, 'heute', { datum: nx }).ergebnis.uebungen.length === h.ergebnis.uebungen.length, 'Nach Vorschlägen plant die Engine wieder wie vorher');

// ---- Übernehmen wie in der App: gleiche Aktion auf den echten Daten ----
E.aosSetData(ctx.S); Object.assign(E.REF, ctx.ref);
const r1 = E.aosAktion('tag_frei', { datum: nx }); ok(r1.ok && E.aosTagText(nx).endsWith('frei'), 'Übernehmen: Tag ist danach frei (' + E.aosTagText(nx) + ')');

// ---- Zahlenprüfung ----
ok(!K.zahlenPruefen('Heute 142,5 kg auf der Kniebeuge.', '{"kg":140}').ok, 'Zahlenprüfung erkennt erfundene Last');
ok(K.zahlenPruefen('Heute 140 kg, 3 Sätze.', '{"kg":140}').ok, 'Zahlenprüfung lässt bekannte Zahlen durch');

// ---- Gespräch mit nachgestelltem Modell ----
const ctx2 = K.kontext({ rows, docs: { planer: planOhnePhasenblocks, uebungen: DB }, team: null, planner: null, heute: HEUTE });
const skript = [
  { stop_reason: 'tool_use', content: [{ type: 'text', text: 'Ich schau nach.' }, { type: 'tool_use', id: 't1', name: 'tag_frei', input: { datum: nx } }], usage: { input_tokens: 3000, output_tokens: 80, cache_creation_input_tokens: 3500 } },
  { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Alles klar, der Tag fällt aus. Bestätige unten mit „Übernehmen“.' }], usage: { input_tokens: 4000, output_tokens: 60, cache_read_input_tokens: 3500 } }];
let n = 0; const anfragen = [];
const g = await K.gespraech({ ctx: ctx2, verlauf: [], text: 'Am ' + nx + ' kann ich nicht', cfg: { modell: 'claude-haiku-5-5' }, rufeModell: async b => { anfragen.push(b); return skript[n++]; } });
ok(g.vorschlag && g.vorschlag.aktion === 'tag_frei' && g.werkzeuge.length === 1, 'Gespräch: Werkzeug aufgerufen, Vorschlag entsteht');
ok(anfragen[0].system[1].text.includes('Lagebild') && !JSON.stringify(anfragen[0]).includes('"kg":92'), 'Ans Modell gehen Lagebild und Werkzeuge, keine Körperdaten');
ok(anfragen[1].messages.some(m => Array.isArray(m.content) && m.content.some(c => c.type === 'tool_result')), 'Werkzeugergebnis geht zurück ans Modell');
ok(g.nutzung.usd > 0 && g.nutzung.usd < 0.01, 'Kosten berechnet: ' + g.nutzung.usd.toFixed(5) + ' $');
n = 0; const skript2 = [{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Mach heute 187,5 kg.' }], usage: {} }, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Mach heute 187,5 kg, sicher.' }], usage: {} }];
const g2 = await K.gespraech({ ctx: ctx2, verlauf: [], text: 'wieviel soll ich heben?', cfg: {}, rufeModell: async () => skript2[n++] });
ok(!/187/.test(g2.antwort), 'Erfundene Zahl wird nicht ausgeliefert → „' + g2.antwort + '“');
console.log('Fehler:', fehler); process.exit(fehler ? 1 : 0);
