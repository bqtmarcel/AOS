// AOS · Erinnerungen per Push (Roadmap M4.7) – läuft bei Supabase, stündlich ausgelöst von pg_cron (Migration 20261203210000).
// Ersetzt die stündliche GitHub Action im Datenrepo, deren Zeitplan oft nur 1–3× am Tag lief.
// Logik 1:1 aus AOS_DATA/push/erinnerungen.mjs; Versandstatus liegt in der Tabelle push_state statt in push/state.json.
// Schlüssel (VAPID, Aufruf-Geheimnis) liegen im Supabase Vault, nicht im Repo und nicht in Umgebungsvariablen.
// Aufruf nur mit Header x-cron-secret. Body: {} = normaler Lauf · {"test":true} = Test-Nachricht · {"pruefen":true} = nur zählen.
import webpush from 'npm:web-push@3.6.7';
import postgres from 'npm:postgres@3.4.5';

const URL = Deno.env.get('SUPABASE_URL')!;
const SECRET = Deno.env.get('AOS_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const TZ = 'Europe/Vienna';
const LATE_H = 2;                 // verspätete Läufe: bis 2 Std. nach der Uhrzeit noch senden
const KEEP_DAYS = 14;

const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const h = { apikey: SECRET, Authorization: 'Bearer ' + SECRET, 'Content-Type': 'application/json' };
async function get(p: string) { const r = await fetch(URL + p, { headers: h }); if (!r.ok) throw new Error(`Supabase ${p.split('?')[0]}: HTTP ${r.status}`); return r.json(); }

// deno-lint-ignore no-explicit-any
type Any = any;

// Push-Adressen kommen vom Gerät des Athleten. Gesendet wird nur an die echten Push-Dienste der Browser (Apple, Google,
// Mozilla, Microsoft) und an höchstens 10 Geräte je Athlet, damit niemand den Server beliebige Adressen aufrufen lässt.
const PUSH_HOSTS = [/^([a-z0-9-]+\.)*push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
function pushOk(s: Any): boolean {
  if (!s || typeof s.endpoint !== 'string' || !s.keys) return false;
  let u; try { u = new globalThis.URL(s.endpoint); } catch { return false; }
  return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.some((r) => r.test(u.hostname));
}

async function loadAthletes() {
  const profs = (await get('/rest/v1/profiles?select=id,name,roles,active')).filter((p: Any) => p.active && (p.roles || []).includes('athlete'));
  const admin = (await get('/rest/v1/profiles?select=id,roles')).find((p: Any) => (p.roles || []).includes('admin'));
  const pr = await get('/rest/v1/records?select=athlete_id,key,data&deleted=is.false&key=in.(push:_,pushag:_)');
  const res: Any[] = [];
  for (const p of profs) {
    const rec = (key: string) => (pr.find((r: Any) => r.athlete_id === p.id && r.key === key) || {}).data;
    const push = rec('push:_') || {};
    push.subs = (Array.isArray(push.subs) ? push.subs : []).filter(pushOk).slice(-10);
    if (!push.subs.length) continue;
    const rows = await get(`/rest/v1/records?select=key,data&deleted=is.false&athlete_id=eq.${p.id}&key=like.sessions:*`);
    // Versandstatus: Schlüssel des Admins wie bisher (ohne Präfix), alle anderen mit Konto-ID
    res.push({ id: admin && admin.id === p.id ? '' : p.id, name: p.name || '', push, pushAgenda: rec('pushag:_') || {}, sessions: rows.map((r: Any) => r.data) });
  }
  return res;
}

function reviewText(r: Any) {
  const fmt = (n: number) => String(n).replace('.', ',');
  const parts = [`${r.done}${r.planned ? '/' + r.planned : ''} Einheiten`];
  if (r.prs && r.prs.length) parts.push('Bestwerte: ' + r.prs.map((p: Any) => `${p.name} ~${fmt(p.kg)} kg`).join(', '));
  else if (r.tests && r.tests.length) parts.push('Tests: ' + r.tests.join(', '));
  if (r.bw != null) parts.push(`Gewicht Ø ${fmt(r.bw)} kg${r.bwDelta != null ? ' (' + (r.bwDelta > 0 ? '+' : '') + fmt(r.bwDelta) + ')' : ''}`);
  if (r.nutDays) parts.push(`Ernährung ${r.nutHit}/${r.nutDays} Tage komplett`);
  const nx = r.next ? `Nächste Woche: ${r.next} Einheit${r.next === 1 ? '' : 'en'}${r.first ? `, los geht's ${r.first.day} mit ${r.first.tpl}${r.first.wave ? ' (' + r.first.wave + ')' : ''}` : ''}${r.game ? ' · Spiel ' + r.game.slice(8, 10) + '.' + r.game.slice(5, 7) + '.' : ''}.` : 'Nächste Woche ist keine Einheit geplant.';
  return parts.join(' · ') + '. ' + nx;
}

// Geheimnisse aus dem Vault (direkte Datenbankverbindung der Funktion, SUPABASE_DB_URL stellt Supabase bereit)
async function vault(): Promise<Record<string, string>> {
  const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { max: 1, prepare: false });
  try {
    const rows = await sql`select name, decrypted_secret from vault.decrypted_secrets where name in ('aos_cron_secret','aos_vapid_public','aos_vapid_private','aos_vapid_subject')`;
    return Object.fromEntries(rows.map((r: Any) => [r.name, r.decrypted_secret]));
  } finally { await sql.end(); }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return out(405, { error: 'Nur POST' });
  let V: Record<string, string>;
  try { V = await vault(); } catch (e: Any) { return out(500, { error: 'Vault nicht lesbar: ' + e.message }); }
  if (!V.aos_cron_secret || req.headers.get('x-cron-secret') !== V.aos_cron_secret) return out(401, { error: 'Nicht berechtigt' });
  if (!SECRET) return out(500, { error: 'Server-Schlüssel fehlt' });
  let body: Any = {};
  try { body = await req.json(); } catch { /* leerer Aufruf = normaler Lauf */ }
  const test = !!body.test, pruefen = !!body.pruefen;

  const athletes = await loadAthletes();
  if (pruefen) {
    const vapidOk = !!(V.aos_vapid_public && V.aos_vapid_private);
    return out(200, { athletes: athletes.length, devices: athletes.reduce((a, x) => a + (x.push.subs || []).length, 0), vapid: vapidOk });
  }
  webpush.setVapidDetails(V.aos_vapid_subject || 'mailto:admin@example.invalid', V.aos_vapid_public, V.aos_vapid_private);

  const st = await get('/rest/v1/push_state?select=data&id=eq.1');
  const state: Any = (st[0] && st[0].data) || {};
  state.sent = state.sent || {}; state.welcomed = state.welcomed || {}; state.dead = state.dead || {};

  // Datum und Stunde in Wien
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const sunday = parts.weekday === 'Sun';
  const monday = (() => { const d = new Date(today + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 6); return d.toISOString().slice(0, 10); })();

  let changed = false, sentCount = 0, devices = 0, trainDays = 0;
  const live = new Set<string>();
  const log: string[] = [];
  const title = (d: Any) => `Heute: ${d.tpl}${d.name ? ' · ' + d.name : ''}`;
  const sessionDate = (s: Any) => s.plannedDate || (s.log && s.log.loggedAt ? s.log.loggedAt.slice(0, 10) : null) || (s.createdAt || '').slice(0, 10);

  for (const data of athletes) {
    const push = data.push || {};
    (push.subs || []).forEach((s: Any) => s && s.endpoint && live.add(s.endpoint));
    const subs = (push.subs || []).filter((s: Any) => s && s.endpoint && s.keys && !state.dead[s.endpoint]);
    devices += subs.length;
    const pre = data.id ? data.id + '|' : '';
    const on = Object.assign({ morning: true, readiness: true, evening: true, weekly: true }, push.on || {});
    const hours = Object.assign({ morning: 7, readiness: 16, evening: 20, weekly: 19 }, push.hours || {});
    const day = ((data.pushAgenda || {}).days || []).find((d: Any) => d.date === today) || null;
    if (day) trainDays++;
    const todays = (data.sessions || []).filter((s: Any) => sessionDate(s) === today);
    const checkedIn = todays.some((s: Any) => s.planner && s.planner.checkin && s.planner.checkin.readiness != null);
    const logged = todays.some((s: Any) => s.status === 'absolviert' || s.status === 'teilweise');

    const send = async (msg: Any, only?: Any[]) => {
      for (const s of (only || subs)) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(msg), { TTL: 4 * 3600, urgency: 'high', topic: (msg.tag || 'aos').slice(0, 32) });
          sentCount++;
        } catch (e: Any) {
          if (e.statusCode === 404 || e.statusCode === 410) { state.dead[s.endpoint] = new Date().toISOString(); changed = true; log.push(`Abo abgelaufen (${s.device || 'Gerät'})`); }
          else log.push(`Senden fehlgeschlagen (${s.device || 'Gerät'}): HTTP ${e.statusCode || '?'} ${e.body || e.message}`);
        }
      }
    };
    if (test) {
      await send({ title: 'AOS · Test', body: 'Push-Erinnerungen funktionieren. Play hard, finish strong!', tag: 'aos-test', url: '#uebersicht' });
      continue;
    }
    // Neue Geräte: einmalige Bestätigung
    const fresh = subs.filter((s: Any) => !state.welcomed[s.endpoint]);
    if (fresh.length) {
      await send({ title: 'AOS · Erinnerungen aktiv', body: 'Ab jetzt erinnert dich AOS an deine Trainingstage. Play hard, finish strong!', tag: 'aos-welcome', url: '#profil' }, fresh);
      fresh.forEach((s: Any) => { state.welcomed[s.endpoint] = new Date().toISOString(); }); changed = true;
    }
    // Fällige Erinnerungen dieser Stunde
    const due = (k: string) => on[k] && hour >= hours[k] && hour <= hours[k] + LATE_H && !state.sent[`${pre}${today}|${k}`];
    const mark = (k: string) => { state.sent[`${pre}${today}|${k}`] = new Date().toISOString(); changed = true; };
    const morning = due('morning'), readiness = due('readiness'), evening = due('evening');
    const weekly = sunday && due('weekly');
    if (weekly) {
      mark('weekly');
      const r = (data.pushAgenda || {}).review;
      if (r && r.week === monday && subs.length) await send({ title: 'Deine Woche', body: reviewText(r) + ' Play hard, finish strong!', tag: 'aos-weekly', url: '#tests' });
    }
    if (morning) mark('morning');
    if (readiness) mark('readiness');
    if (evening) mark('evening');
    if (day && subs.length) {
      const ready = readiness && !checkedIn && !logged;
      if (morning) {
        const main = day.main && day.main.length ? `Hauptübungen: ${day.main.join(', ')}` : '';
        const dur = day.min ? `ca. ${day.min} min` : '';
        const tail = ready ? 'Jetzt Readiness-Check machen – dann stehen deine Lasten fest.' : 'Lasten bekommst du nach dem Readiness-Check.';
        await send({ title: title(day), body: [main, dur].filter(Boolean).join(' · ') + (main || dur ? '. ' : '') + tail, tag: 'aos-morning', url: '#training' });
      } else if (ready) {
        await send({ title: 'Readiness-Check', body: `${day.tpl}${day.name ? ' · ' + day.name : ''} steht an. Trag kurz deine Tagesform ein – AOS stellt dann die Einheit zusammen.`, tag: 'aos-readiness', url: '#training' });
      }
      if (evening && !logged) {
        await send({ title: 'Protokoll noch offen', body: `${day.tpl}${day.name ? ' · ' + day.name : ''} ist für heute noch nicht eingetragen. Finish strong!`, tag: 'aos-evening', url: '#training' });
      }
    }
  }

  if (!test) {
    // Alte Einträge entfernen
    const cut = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
    for (const k of Object.keys(state.sent)) { const d = (k.match(/\d{4}-\d{2}-\d{2}/) || [''])[0]; if (d < cut) { delete state.sent[k]; changed = true; } }
    for (const m of [state.welcomed, state.dead]) for (const k of Object.keys(m)) if (!live.has(k)) { delete m[k]; changed = true; }
    if (changed) {
      const r = await fetch(URL + '/rest/v1/push_state?on_conflict=id', { method: 'POST', headers: { ...h, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ id: 1, data: state, updated_at: new Date().toISOString() }) });
      if (!r.ok) log.push('Versandstatus nicht gespeichert: HTTP ' + r.status);
    }
  }
  const summary = `${today} ${String(hour).padStart(2, '0')}:00 Wien · ${athletes.length} Athlet(en) · ${devices} Gerät(e) · Trainingstag bei ${trainDays} · gesendet: ${sentCount}`;
  console.log(summary); log.forEach((l) => console.log(l));
  return out(200, { summary, log });
});
