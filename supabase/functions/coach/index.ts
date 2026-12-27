// AOS · Coach-Chat (AOS_DATA/docs/AOS_Coach_Chat_Architektur.md, Roadmap C4–C6): „Engine entscheidet, Chat übersetzt“.
// Läuft bei Supabase (Edge Function). Ablauf: Aufrufer prüfen → Einschalten und Limits prüfen → eigene Daten mit dem
// Token des Athleten laden (Zugriffsregeln greifen) → Engine starten → Sprachmodell mit Werkzeugen → Antwort + Vorschlag
// speichern. Der API-Schlüssel des Sprachmodells liegt nur hier (Secret ANTHROPIC_API_KEY). Keine Texte im Log.
import { kontext, gespraech } from '../_shared/coach-kern.mjs';

const URL = Deno.env.get('SUPABASE_URL')!;
const SECRET = Deno.env.get('AOS_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const LLM_KEY = Deno.env.get('ANTHROPIC_API_KEY') || '';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const srv = (path: string, init: RequestInit = {}) => fetch(URL + path, { ...init, headers: { apikey: SECRET, Authorization: 'Bearer ' + SECRET, 'Content-Type': 'application/json', ...(init.headers || {}) } });
const json = async (r: Response) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (r.url.split('?')[0].split('/').pop() || '')); return r.json(); };
const wien = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date());   // JJJJ-MM-TT

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return out(200, { ok: true });
  if (req.method !== 'POST') return out(405, { error: 'Nur POST' });
  if (!SECRET) return out(500, { error: 'Server-Schlüssel fehlt (Action „Datenbank“ erneut starten)' });
  const t0 = Date.now();
  // ---- Aufrufer ----
  const auth = req.headers.get('authorization') || '';
  const apikey = req.headers.get('apikey') || SECRET;
  const u = await fetch(URL + '/auth/v1/user', { headers: { apikey, Authorization: auth } });
  if (!u.ok) return out(401, { error: 'Nicht angemeldet' });
  const me = await u.json();
  let body: { text?: string } = {};
  try { body = await req.json(); } catch { return out(400, { error: 'Ungültige Anfrage' }); }
  const text = String(body.text || '').trim().slice(0, 2000);
  if (!text) return out(400, { error: 'Leere Nachricht' });
  try {
    const [pr, docsRaw, team, nutzungHeute, nutzungMonat] = await Promise.all([
      srv('/rest/v1/profiles?select=roles,active,planner&id=eq.' + me.id).then(json),
      srv('/rest/v1/ref_docs?select=name,data&name=in.(planer,uebungen,coach_config)').then(json),
      srv('/rest/v1/team_season?select=data&id=eq.1').then(json),
      srv('/rest/v1/coach_nutzung?select=anfragen&athlete_id=eq.' + me.id + '&tag=eq.' + wien()).then(json),
      srv('/rest/v1/coach_nutzung?select=kosten_usd&tag=gte.' + wien().slice(0, 8) + '01').then(json)]);
    const p = pr[0];
    if (!p || !p.active || !(p.roles || []).includes('athlete')) return out(403, { error: 'Nur für Athleten' });
    const D: Record<string, any> = Object.fromEntries(docsRaw.map((d: any) => [d.name, d.data]));
    const cfg = Object.assign({ an: true, modell: 'claude-haiku-5-5', limit_tag: 30, budget_monat_usd: 20, max_tokens: 600 }, D.coach_config || {});
    if (!cfg.an) return out(200, { antwort: 'Der Coach-Chat ist gerade ausgeschaltet. Dein Plan gilt unverändert.', vorschlag: null });
    if (!LLM_KEY) return out(503, { error: 'Coach-Chat noch nicht eingerichtet (API-Schlüssel fehlt)' });
    if ((nutzungHeute[0]?.anfragen || 0) >= cfg.limit_tag) return out(200, { antwort: 'Für heute ist dein Chat-Limit erreicht (' + cfg.limit_tag + ' Nachrichten). Morgen geht es weiter – dein Plan läuft wie gewohnt.', vorschlag: null, limit: true });
    const monat = nutzungMonat.reduce((a: number, r: any) => a + Number(r.kosten_usd || 0), 0);
    if (monat >= cfg.budget_monat_usd) return out(200, { antwort: 'Das Monatsbudget des Coach-Chats ist aufgebraucht. Ab dem Monatsersten geht es weiter – dein Plan läuft wie gewohnt.', vorschlag: null, limit: true });

    // ---- Eigene Daten mit dem Token des Athleten (Zugriffsregeln) ----
    const rows: any[] = [];
    for (let start = 0; ; start += 1000) {
      const r = await fetch(URL + '/rest/v1/records?select=key,data,updated_at,deleted&athlete_id=eq.' + me.id + '&order=key', { headers: { apikey, Authorization: auth, 'Range-Unit': 'items', Range: start + '-' + (start + 999) } });
      const part = await json(r); rows.push(...part); if (part.length < 1000) break;
    }
    const prof = rows.find(r => r.key === 'profile:_');
    if (!prof?.data?.coachChat?.an) return out(403, { error: 'Coach-Chat ist in deinem Profil ausgeschaltet' });
    const verlauf = (await srv('/rest/v1/coach_messages?select=rolle,text&athlete_id=eq.' + me.id + '&order=created_at.desc&limit=10').then(json)).reverse();

    // ---- Engine + Sprachmodell ----
    const ctx = kontext({ rows, docs: D, team: team[0]?.data || null, planner: p.planner, heute: wien() });
    // Anfrage vor dem Modellaufruf zählen (in einem Schritt in der Datenbank): gleichzeitige Anfragen kommen nicht am Tageslimit vorbei
    const frei = await srv('/rest/v1/rpc/coach_anfrage', { method: 'POST', body: JSON.stringify({ a: me.id, grenze: cfg.limit_tag }) }).then(json);
    if (frei !== true) return out(200, { antwort: 'Für heute ist dein Chat-Limit erreicht (' + cfg.limit_tag + ' Nachrichten). Morgen geht es weiter – dein Plan läuft wie gewohnt.', vorschlag: null, limit: true });
    const rufeModell = async (b: unknown) => {
      for (let v = 0; v < 2; v++) {
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': LLM_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(b) });
        if (r.ok) return r.json();
        if (v === 0 && (r.status === 429 || r.status >= 500)) { await new Promise(res => setTimeout(res, 1500)); continue; }
        throw new Error('Sprachmodell HTTP ' + r.status);
      }
    };
    const g = await gespraech({ ctx, verlauf, text, cfg, rufeModell });

    // ---- Speichern (Server) ----
    const ins = (path: string, row: unknown) => srv(path, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) }).then(json).then(r => r[0]);
    await ins('/rest/v1/coach_messages', { athlete_id: me.id, rolle: 'athlet', text });
    let vid: number | null = null;
    if (g.vorschlag) {
      const stand = rows.reduce((a, r) => (r.updated_at > a ? r.updated_at : a), '');
      const v = await ins('/rest/v1/coach_vorschlaege', { athlete_id: me.id, aktion: g.vorschlag.aktion, parameter: g.vorschlag.parameter, vorschau: g.vorschlag.vorschau, begruendungen: g.vorschlag.begruendungen, basis_stand: stand || null });
      vid = v.id;
    }
    const m = await ins('/rest/v1/coach_messages', { athlete_id: me.id, rolle: 'coach', text: g.antwort, werkzeuge: g.werkzeuge.map((w: any) => ({ name: w.name, parameter: w.parameter, ok: w.ok })), vorschlag_id: vid, modell: g.modell });
    if (vid) await srv('/rest/v1/coach_vorschlaege?id=eq.' + vid, { method: 'PATCH', body: JSON.stringify({ message_id: m.id }) });
    await srv('/rest/v1/rpc/coach_zaehlen', { method: 'POST', body: JSON.stringify({ a: me.id, ein: g.nutzung.ein, aus: g.nutzung.aus, usd: Math.round(g.nutzung.usd * 1e5) / 1e5 }) });
    console.log(JSON.stringify({ ms: Date.now() - t0, werkzeuge: g.werkzeuge.map((w: any) => w.name), tokens: [g.nutzung.ein, g.nutzung.aus], vorschlag: !!vid }));
    return out(200, { antwort: g.antwort, vorschlag: g.vorschlag ? Object.assign({ id: vid }, g.vorschlag) : null, nachricht_id: m.id });
  } catch (e) {
    console.log(JSON.stringify({ ms: Date.now() - t0, fehler: String((e as Error).message || e).slice(0, 120) }));
    return out(502, { error: 'Coach gerade nicht erreichbar – dein Plan gilt unverändert.' });
  }
});
