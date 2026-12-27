// Supabase-Funktion „coach“ ohne Netz testen: Deno, Supabase-REST und Sprachmodell nachgestellt.
// Prüft Anmeldung, Einschalten, Limits, Laden mit dem Token des Athleten, Speichern von Nachricht/Vorschlag/Verbrauch.
// Aufruf: node --experimental-strip-types tests/coach-funktion.mjs <Pfad zu AOS_Uebungsdatenbank.json>
import fs from 'node:fs';
const E = await import('../supabase/functions/_shared/aos-engine.mjs');
const DB = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const F = JSON.parse(fs.readFileSync(new URL('./engine-faelle.json', import.meta.url), 'utf8'));
let fehler = 0; const ok = (b, m) => { console.log((b ? 'OK  ' : 'FEHLER ') + m); if (!b) fehler++; };

// Testathlet als Datensätze
const S = E.freshData(); S.profile.positions = [{ id: 'p0', code: 'WR', name: 'WR', weight: 100 }]; S.profile.coachChat = { an: true, seit: '2027-01-01' };
const rows = [...E.syncRecords(S)].map(([key, data]) => ({ key, data, updated_at: '2027-01-11T10:00:00Z', deleted: false }));
const state = { chatAn: true, heute: 0, monatUsd: 0, gespeichert: [], llm: 0, recordsAuth: null, cfg: { an: true, modell: 'claude-haiku-5-5', limit_tag: 30, budget_monat_usd: 20 } };
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const h = init.headers || {}; const m = init.method || 'GET';
  if (url.includes('/auth/v1/user')) return h.Authorization === 'Bearer gut' ? J({ id: 'u1' }) : J({}, 401);
  if (url.includes('/rest/v1/profiles')) return J([{ roles: ['athlete'], active: true, planner: null }]);
  if (url.includes('/rest/v1/ref_docs')) return J([{ name: 'planer', data: F.plan }, { name: 'uebungen', data: DB }, { name: 'coach_config', data: state.cfg }]);
  if (url.includes('/rest/v1/team_season')) return J([{ data: null }]);
  if (url.includes('/rest/v1/coach_nutzung') && url.includes('athlete_id')) return J(state.heute ? [{ anfragen: state.heute }] : []);
  if (url.includes('/rest/v1/coach_nutzung')) return J([{ kosten_usd: state.monatUsd }]);
  if (url.includes('/rest/v1/records')) { state.recordsAuth = h.Authorization; const r = JSON.parse(JSON.stringify(rows)); if (!state.chatAn) r.find(x => x.key === 'profile:_').data.coachChat = { an: false }; return J(r); }
  if (url.includes('/rest/v1/coach_messages') && m === 'GET') return J([]);
  if (url.includes('/rest/v1/rpc/coach_anfrage')) { state.reserviert = JSON.parse(init.body); return J(state.frei !== false); }
  if (url.includes('/rest/v1/rpc/coach_zaehlen')) { state.gespeichert.push(['zaehlen', '', JSON.parse(init.body)]); return J(null); }
  if (url.includes('/rest/v1/coach_')) { const b = JSON.parse(init.body); state.gespeichert.push([url.split('/rest/v1/')[1].split('?')[0], m, b]); return J([Object.assign({ id: state.gespeichert.length }, b)]); }
  if (url.includes('api.anthropic.com')) { state.llm++; const b = JSON.parse(init.body);
    ok(h['x-api-key'] === 'llm-test' && !JSON.stringify(b).includes('coachChat'), 'Modellaufruf mit Schlüssel, ohne Profil-Rohdaten');
    if (state.llm === 1) return J({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'einheitsdauer', input: { minuten: 45 } }], usage: { input_tokens: 4000, output_tokens: 50 } });
    return J({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ab jetzt plant AOS mit 45 Minuten pro Einheit – bestätige unten mit „Übernehmen“.' }], usage: { input_tokens: 5000, output_tokens: 40 } }); }
  return J({ error: 'unerwartet ' + url }, 500);
};
let handler = null;
const ENV = { SUPABASE_URL: 'https://x.supabase.co', AOS_SECRET_KEY: 'geheim', ANTHROPIC_API_KEY: 'llm-test' };
globalThis.Deno = { env: { get: k => ENV[k] }, serve: f => { handler = f; } };
await import('../supabase/functions/coach/index.ts');
const call = (auth, body) => handler(new Request('https://x/functions/v1/coach', { method: 'POST', headers: { authorization: auth, apikey: 'pub', 'content-type': 'application/json' }, body: JSON.stringify(body) }));

let r = await call('Bearer schlecht', { text: 'hallo' }); ok(r.status === 401, 'Ohne Anmeldung: 401');
state.chatAn = false; r = await call('Bearer gut', { text: 'hallo' }); ok(r.status === 403, 'Chat im Profil aus: 403');
state.chatAn = true; state.heute = 30; r = await call('Bearer gut', { text: 'hallo' }); let j = await r.json(); ok(j.limit && state.llm === 0, 'Tageslimit: kein Modellaufruf');
state.heute = 0; state.monatUsd = 25; r = await call('Bearer gut', { text: 'hallo' }); j = await r.json(); ok(j.limit && state.llm === 0, 'Monatsbudget: kein Modellaufruf');
state.monatUsd = 0; state.frei = false; r = await call('Bearer gut', { text: 'hallo' }); j = await r.json(); ok(j.limit && state.llm === 0 && state.reserviert.grenze === 30, 'Gleichzeitige Anfragen: Datenbank lehnt ab, kein Modellaufruf');
state.frei = true; r = await call('Bearer gut', { text: 'Ich hab ab jetzt nur noch eine Dreiviertelstunde' }); j = await r.json();
ok(r.status === 200 && j.vorschlag && j.vorschlag.aktion === 'einheitsdauer' && j.vorschlag.id, 'Antwort mit Vorschlag · ' + j.antwort);
ok(state.recordsAuth === 'Bearer gut', 'Daten mit dem Token des Athleten geladen (Zugriffsregeln greifen)');
const art = state.gespeichert.map(x => x[0] + (x[1] ? ':' + x[1] : ''));
ok(art.join(',') === 'coach_messages:POST,coach_vorschlaege:POST,coach_messages:POST,coach_vorschlaege:PATCH,zaehlen', 'Gespeichert: Frage, Vorschlag, Antwort, Verknüpfung, Verbrauch · ' + art.join(','));
ok(state.gespeichert[4][2].usd > 0 && state.gespeichert[4][2].ein === 9000, 'Verbrauch gezählt: ' + JSON.stringify(state.gespeichert[4][2]));
state.cfg.an = false; r = await call('Bearer gut', { text: 'hallo' }); j = await r.json(); ok(/ausgeschaltet/.test(j.antwort), 'Admin schaltet den Chat aus');
console.log('Fehler:', fehler); process.exit(fehler ? 1 : 0);
