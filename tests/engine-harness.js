/* AOS · Engine-Vergleich (Roadmap C1): dieselbe Simulation im Browser (index.html) und ohne Browser
   (Server-Modul supabase/functions/_shared/aos-engine.js). Ergebnis muss Zeichen für Zeichen gleich sein.
   Nur Testprofile, keine persönlichen Werte. E = Objekt mit den Engine-Funktionen (siehe tests/engine.mjs bzw. tests/engine.py). */
function aosHarness(E, A) {
  const out = [];
  const strip = o => JSON.parse(JSON.stringify(o, (k, v) => (/^(id|planExId|createdAt|generatedAt|loggedAt|startedAt|endedAt)$/.test(k) ? undefined : v)));
  const pos = (...a) => a.map(([c, w], i) => ({ id: 'p' + i, code: c, name: c, weight: w }));
  A.profiles.forEach((pr, pi) => {
    const S = E.freshData();
    S.profile.positions = pos(...pr.pos); S.profile.trainingDays = pr.days || ['MON', 'TUE', 'THU', 'FRI'];
    if (pr.inj) S.profile.injuries = pr.inj; if (pr.by) S.profile.birthYear = pr.by; if (pr.mob) S.profile.mobility = pr.mob;
    if (pr.exp) S.profile.experience = pr.exp; if (pr.clean != null) S.profile.cleanSafe = pr.clean; if (pr.min) S.profile.sessionMin = pr.min;
    S.bodyweight = [{ id: 'b1', date: '2026-11-10', kg: pr.kg || 90 }];
    if (pr.feld) { const WK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']; let c = A.from, k = 0;   // Kalender-Vermerk Feldtraining (Mo/Mi/Fr abends, Härte)
      while (c <= A.to) { const h = pr.feld[WK[new Date(c + 'T12:00:00Z').getUTCDay()]]; if (h) S.calendar.push({ id: 'f' + (k++), kind: 'field', date: c, time: '', title: '', place: '', haerte: h }); c = E.addDays(c, 1); } }
    (pr.tests || []).forEach((t, i) => S.tests.push(Object.assign({ id: 't' + i, date: '2026-11-12', unit: 'kg', reps: 3 }, t)));
    E.setData(S); E.afterSetData && E.afterSetData();
    E.ensureProfileDefaults();
    E.refSet(JSON.parse(JSON.stringify(A.plan)), A.ex, '', { nut: null, food: null, recipes: null });
    const R = { name: pr.name, blocks: strip(E.getRef().plan.blocks), days: [] };
    let d = A.from, n = 0;
    while (d <= A.to) {
      const due = E.plDue(d);
      if (due && due.tpl) {
        n++;
        const inp = { date: d, readiness: n % 7 === 3 ? 2 : (n % 5 === 0 ? 5 : 3), sleep: null, pain: n % 9 === 4 ? 4 : 0, regions: n % 9 === 4 ? ['knee'] : [],
          avail: n % 6 === 2 ? 45 : null, grip: false, noEquip: [], accept: {}, tpl: due.tpl, loc: E.locDefault(d) };
        const P = E.plBuild(inp);
        R.days.push({ d, tpl: due.tpl, week: due.week, err: P.error || null, est: P.estMin, notes: P.notes, dropped: (P.dropped || []).map(x => x.slot.id + ':' + x.why),
          items: (P.items || []).map(x => [x.dbId, x.sets, x.reps, x.loadKg, x.backoffKg == null ? null : x.backoffKg, x.rpe, x.rest, x.method, x.role, x.note || '', x.reasons]) });
        if (!P.error && P.items.length && n % 8 !== 7) {   // jede 8. Einheit fällt aus, der Rest wird protokolliert
          const s = E.plToSession(P);
          const hard = n % 4 === 1;
          s.log = { form: inp.readiness, durationMin: (P.estMin || 50) + (n % 3) * 5, pain: '', notes: '', loggedAt: d + 'T18:00:00.000Z',
            exercises: s.plan.map(pe => { const tg = E.repTargets(pe); const r = String(pe.rpeTarget || '8').match(/[\d,]+(?=\s*$)/); const rpe = r ? Number(r[0].replace(',', '.')) + (hard ? 1 : 0) : 8;
              const kg = typeof pe.loadKg === 'number' ? pe.loadKg : 40;
              return { planExId: pe.id, name: pe.name, variant: pe.variant, metric: pe.metric || 'kraft', note: '', fast: null,
                sets: Array.from({ length: pe.sets || 1 }, (_, j) => ({ reps: tg[j] != null ? tg[j] : (tg[0] || 5), kg, rpe, time: null, dist: null, height: null })) }; }) };
          s.status = 'absolviert'; S.sessions.push(s);
        }
      }
      d = E.addDays(d, 1);
    }
    R.load = E.loadRatio(A.to); R.deload = E.deloadSignals(); R.learn = strip(E.learn());
    out.push(R);
  });
  return out;
}
if (typeof module !== 'undefined') module.exports = { aosHarness };
