// ERZEUGT von tools/engine-gen.py aus engine/aos-engine.js – nicht von Hand ändern.
// Platzhalter: Auf dem Server speichert die Engine nichts selbst (die App übernimmt Vorschläge über den Abgleich).
let __TODAY = null;
function save(){}
function pushAgendaUpdate(){ return false; }
/* AOS · Engine (interner Strength Coach) – Roadmap C1, Coach-Chat-Architektur (AOS_DATA/docs/AOS_Coach_Chat_Architektur.md 4).
   Läuft in der App (vor dem App-Skript geladen, gleiche globale Namen wie bisher) und unverändert auf dem Server:
   tools/engine-gen.py erzeugt daraus supabase/functions/_shared/aos-engine.js für die Supabase-Funktion „coach“.
   Regeln: keine Oberfläche, kein document/window/localStorage beim Laden; Speichern (save) und Push-Vorschau ruft die App bereit.
   Zeilen 1:1 aus index.html verschoben (19.12.2026), Vergleich: tests/engine.py ↔ tests/engine.mjs. Keine persönlichen Werte. */
'use strict';
const SCHEMA_VERSION = 3;
const SEED_TIME = '1970-01-01T00:00:00.000Z'; /* Ausgangsdaten gelten als "nie geändert" */
function slug(s){ return String(s).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }
const WD = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const WD_LONG = ['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const STATUS_LABEL = {geplant:'geplant', absolviert:'absolviert', teilweise:'teilweise absolviert', ausgelassen:'ausgelassen'};
function uid(p){ return (p||'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2,7); }
function pad(n){ return String(n).padStart(2,'0'); }
function isoOf(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function todayISO(){ return __TODAY || isoOf(new Date()); }
function parseISO(s){ if(!s) return null; const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d); }
function addDays(iso,n){ const d=parseISO(iso); d.setDate(d.getDate()+n); return isoOf(d); }
function mondayOf(iso){ const d=parseISO(iso); const wd=(d.getDay()+6)%7; d.setDate(d.getDate()-wd); return isoOf(d); }
function weekdayOf(iso){ return parseISO(iso).getDay(); }
function fmtDate(iso){ if(!iso) return '—'; const d=parseISO(iso); return pad(d.getDate())+'.'+pad(d.getMonth()+1)+'.'+d.getFullYear(); }
function daysBetween(a,b){ return Math.round((parseISO(b)-parseISO(a))/86400000); }
/* Zahlen mit Komma oder Punkt; leer => null (niemals schätzen) */
function num(v){ if(v===null||v===undefined) return null; const s=String(v).trim().replace(',','.'); if(s==='') return null; const n=Number(s); return isFinite(n)?n:null; }
function fmtNum(n){ if(n===null||n===undefined||n==='') return ''; return String(Math.round(n*100)/100).replace('.',','); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }

/* ---------- Ausgangsdaten ----------
   Bewusst neutral: Dieses Repo ist öffentlich. Persönliche Werte liegen je Athlet in Supabase
   und kommen beim ersten Abgleich auf das Gerät. */
function seedData(){
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: { createdAt: now, updatedAt: now, app:'AOS – Athlete Operating System' },
    profile: { name:'', birthYear:null, heightCm:null, targetWeightKg:null, positions:[], locations:[], trainingDays:['MON','TUE','THU','FRI'], sessionMin:60, experience:'fortgeschritten', cleanSafe:false, planEngine:'gruppen', planEngineSince:'' },
    goals: [], tests: [], bodyweight: [], blocks: [], sessions: [],
    unavailable: [], suggestionDecisions: {}, calendar: [],
    nutrition: defaultNutrition(),
    push: pushDefaults(), pushAgenda: { from:'', days:[] },
    settings: { seededAt: now }
  };
}
/* Neue Geräte bekommen ältere Zeitstempel als alles in Supabase: Beim ersten Abgleich gewinnt immer der gespeicherte Stand. */
const FRESH_TIME = '0000-01-01T00:00:00.000Z';
function freshData(){ const d=seedData(); syncStampAll(d, FRESH_TIME); return migrate(d); }   // migrate ergänzt u. a. die Standard-Trainingsorte

/* ---------- Speicher ---------- */
let S = null;
function migrate(d){
  // Platz für künftige Schema-Änderungen; fehlende Bereiche ergänzen statt Daten zu verwerfen
  d.unavailable = d.unavailable || [];
  d.fieldLogs = Array.isArray(d.fieldLogs) ? d.fieldLogs : [];
  d.calendar = Array.isArray(d.calendar) ? d.calendar : [];   // Kalender: Spieltage (Kickoff) und wichtige Termine   // Feldtraining (Football, Team): ein Eintrag pro Tag
  d.suggestionDecisions = d.suggestionDecisions || {};
  // Einheiten: Zwischenstand (draft) einer laufenden Einheit und getrennt gespeicherte Aufwärmsätze (warmup) – beides optional
  (d.sessions||[]).forEach(s=>{ if(s.draft!=null && (typeof s.draft!=='object' || !Array.isArray(s.draft.exercises))) delete s.draft;
    if(s.log && Array.isArray(s.log.exercises)) s.log.exercises.forEach(e=>{ if(e.warmup!=null && !Array.isArray(e.warmup)) delete e.warmup;
      (e.sets||[]).forEach(x=>{ if(x && x.rs!=null && !(typeof x.rs==='number' && x.rs>=0)) delete x.rs; }); }); });   // rs = gemessene Pause vor dem Satz (s)
  d.push = pushNormalize(d.push);   // Erinnerungen (Push): Einstellungen und Push-Abos der Geräte
  if(!d.pushAgenda || !Array.isArray(d.pushAgenda.days)) d.pushAgenda = { from:'', days:[] };   // vorberechnete Trainingstage für den Versand
  if(!d.nutrition || !Array.isArray(d.nutrition.items)) d.nutrition = defaultNutrition();
  const n=d.nutrition; n.combos=n.combos||[]; n.meals=n.meals||[]; n.templates=Array.isArray(n.templates)?n.templates:[]; n.dayOverrides=n.dayOverrides||{}; n.constraints=n.constraints||''; n.guides=n.guides||defaultNutrition().guides;
  Object.keys(n.dayOverrides).forEach(k=>{ if(typeof n.dayOverrides[k]!=='object' || n.dayOverrides[k]===null) n.dayOverrides[k]={}; });   // alte Tagesarten (Text) → neues Format
  d.settings = d.settings || {};
  (d.tests||[]).forEach(t=>{ if(t.name==='High-Bar Squatü') t.name='High-Bar Squat'; });   // Tippfehler aus der Ersterfassung
  // Trainingsorte: Public Gym, Home Gym, Feld (Name frei, Ausstattung als Freitext, Standard-Wochentage)
  d.profile.locations = Array.isArray(d.profile.locations) ? d.profile.locations : [];
  const L=d.profile.locations, has=id=>L.some(l=>l.id===id);
  if(!has('loc-public')) L.push({ id:'loc-public', name:'Public Gym', note:'', source:'standard' });
  if(!has('loc-own')) L.push({ id:'loc-own', name:'Home Gym', note:'', source:'standard' });
  if(!has('loc-field')){ L.push({ id:'loc-field', name:'Feld', note:'', source:'standard' });
    const rank={ 'loc-public':0, 'loc-own':1, 'loc-field':2 }; L.sort((a,b)=>(rank[a.id]??9)-(rank[b.id]??9)); }
  L.forEach(l=>{ if(l.id==='loc-own' && l.name==='Eigenes Gym') l.name='Home Gym'; if(typeof l.text!=='string') l.text=''; if(!Array.isArray(l.days)) l.days=[]; });
  // Zeit pro Einheit legt jeder Athlet selbst fest (Onboarding/Profil). Altdaten ohne Angabe behalten die bisherige Grenze von 70 min.
  if(!(+d.profile.sessionMin>=30 && +d.profile.sessionMin<=120)) d.profile.sessionMin = 70;
  if(d.profile.exPrefs!=null && !Array.isArray(d.profile.exPrefs)) delete d.profile.exPrefs;   // Vorlieben aus dem eigenen Trainingssystem (6.4)
  if(d.profile.imported!=null && typeof d.profile.imported!=='object') delete d.profile.imported;
  d.blocks = Array.isArray(d.blocks) ? d.blocks : [];   // nur noch leerer Platzhalter (W3), Pläne erzeugt der Sessionplaner
  if(!d.sync) syncMigrateLegacy(d);
  cleanupLegacy(d);
  d.schemaVersion = SCHEMA_VERSION;
  return d;
}
/* Altdaten der früheren, von Hand geführten Planverwaltung entfernen . Entfernte Datensätze bekommen eine
   Löschmarke, damit sie beim Abgleich nicht zurückkommen. Idempotent. */
function cleanupLegacy(d){
  const sy=d.sync; if(!sy) return; sy.stamps=sy.stamps||{}; sy.tombstones=sy.tombstones||{}; const now=new Date().toISOString();
  const tomb=k=>{ sy.tombstones[k]=now; delete sy.stamps[k]; };
  (d.blocks||[]).forEach(b=>tomb('blocks:'+b.id)); d.blocks=[];                         // alte Blöcke, Trainingstage, Änderungsprotokoll
  (d.unavailable||[]).forEach(x=>tomb('unavail:'+x)); d.unavailable=[];                 // alte „nicht verfügbar“-Tage (ersetzt durch Tag frei im Plan)
  Object.keys(d.suggestionDecisions||{}).forEach(k=>{ if(/^(deload|plan)\|/.test(k)){ tomb('decision:'+k); delete d.suggestionDecisions[k]; } });
  // Profil: Altfelder still entfernen, ohne den Zeitstempel zu erneuern – sonst überschreibt beim Abgleich die
  // frisch bereinigte (ältere) Fassung aus Supabase neuere Eingaben dieses Geräts (z. B. Ausstattung der Orte)
  const p=d.profile||{};
  ['positionHistory','age'].forEach(f=>{ if(f in p) delete p[f]; });
  // alte Ausstattungsliste wurde nie ausgewertet – maßgeblich ist der Freitext (eine positive Liste würde dort alles andere ausschließen)
  (p.locations||[]).forEach(l=>{ if('equipment' in l) delete l.equipment; });
}
function validateData(d){
  const errors=[];
  if(!d || typeof d!=='object') return {ok:false, errors:['Die Datei enthält kein JSON-Objekt.']};
  if(typeof d.schemaVersion!=='number') errors.push('Feld „schemaVersion“ fehlt – das ist vermutlich keine AOS-Sicherung.');
  else if(d.schemaVersion>SCHEMA_VERSION) errors.push('Die Sicherung stammt aus einer neueren AOS-Version ('+d.schemaVersion+').');
  if(!d.profile || typeof d.profile!=='object') errors.push('Bereich „profile“ fehlt.');
  else if(!Array.isArray(d.profile.positions)) errors.push('Positionsliste fehlt im Profil.');
  ['goals','tests','bodyweight','blocks','sessions'].forEach(k=>{ if(!Array.isArray(d[k])) errors.push('Bereich „'+k+'“ fehlt oder ist keine Liste.'); });
  if(Array.isArray(d.blocks)) d.blocks.forEach((b,i)=>{ if(!b||!b.id||!Array.isArray(b.days)) errors.push('Trainingsblock '+(i+1)+' ist unvollständig.'); });
  if(Array.isArray(d.sessions)) d.sessions.forEach((s,i)=>{ if(!s||!s.id||!STATUS_LABEL[s.status]) errors.push('Einheit '+(i+1)+' hat keinen gültigen Status.'); });
  return {ok: errors.length===0, errors};
}

/* ---------- Trainingsorte: Freitext → Regeln ----------
   Leer = keine Auswirkung. Genannte Geräte = am Ort vorhanden (andere Geräte dann nicht).
   „kein/keine/ohne/nicht …“ schließt Geräte oder Bewegungen aus (z. B. „keine Sprünge oder Überkopf“). */
const LOC_EQ = {
  barbell:['langhantel','hantelstange','barbell','lh'], rack:['rack','power rack','squat rack','kniebeugenständer','ständer','käfig'],
  bench:['bank','flachbank','hantelbank','schrägbank'], dumbbell:['kurzhantel','dumbbell','kh'], kettlebell:['kettlebell','kb'],
  medball:['medizinball','medball','slamball'], trap_bar:['trap bar','trapbar','hex bar','hexbar'], ssb:['ssb','safety squat','safety bar'],
  landmine:['landmine'], cable:['kabelzug','kabel','seilzug','cable'], pull_up_bar:['klimmzug','pull-up','pullup'], dip_bars:['dipbarren','dip-barren','barren','dips'],
  box:['box','kasten','plyobox'], belt_squat:['belt squat','beltsquat'], leg_curl:['beinbeuger','leg curl'], lat_pulldown:['latzug','lat pulldown'],
  shoulder_press_machine:['schulterpresse'], adductor_machine:['adduktor'], back_extension_bench:['hyperextension','rückenstrecker','back extension'],
  band:['widerstandsband','bänder','band'], dip_belt:['dipgürtel','gewichtsgürtel'], plate:['hantelscheibe','scheiben'], cones:['hütchen','cones','pylonen'],
  field:['feld','rasen','kunstrasen','sprintstrecke','laufbahn'] };
const LOC_MOVE = {
  jump:{ label:'Sprünge', words:['sprung','sprünge','springen','jump','plyo','hüpf','hops'], test:e=>['jump','jump_loaded'].includes(e.pattern) },
  overhead:{ label:'Überkopf', words:['überkopf','ueberkopf','über kopf','overhead'], test:e=>e.pattern==='vertical_push' || e.id==='mb_slam' },
  sprint:{ label:'Sprints', words:['sprint','laufen','läufe'], test:e=>['sprint','cod'].includes(e.pattern) },
  throw:{ label:'Würfe', words:['wurf','würfe','werfen','throw','slam'], test:e=>e.pattern==='throw' },
  olympic:{ label:'Olympisches Heben', words:['olymp','umsetzen','clean','reißen','snatch'], test:e=>e.pattern==='olympic' } };
const LOC_ALWAYS = ['floor_space','wall','step','foot_anchor'];
const EQ_NAME = { barbell:'Langhantel', rack:'Rack', bench:'Bank', dumbbell:'Kurzhanteln', kettlebell:'Kettlebell', medball:'Medizinball', trap_bar:'Trap Bar', ssb:'SSB',
  landmine:'Landmine', cable:'Kabelzug', pull_up_bar:'Klimmzugstange', dip_bars:'Dip-Barren', box:'Box', belt_squat:'Belt Squat', leg_curl:'Beinbeuger-Maschine', lat_pulldown:'Latzug',
  shoulder_press_machine:'Schulterpresse', adductor_machine:'Adduktoren-Maschine', back_extension_bench:'Hyperextension', band:'Band', dip_belt:'Dipgürtel', plate:'Hantelscheiben', cones:'Hütchen', field:'Feld/Rasen' };
function locWordPos(clause, w){ const src = w.length<=3 ? '(^|[^a-zäöüß])'+w+'(?=$|[^a-zäöüß])' : '(^|[^a-zäöüß])'+w.replace(/[-\s]/g,'[-\\s]?');
  const m=new RegExp(src).exec(clause); return m ? m.index+m[1].length : -1; }
function locParse(text){
  const r={ empty:true, have:[], noEq:[], noMove:[] }; const t=String(text||'').toLowerCase().trim(); if(!t) return r; r.empty=false;
  // Satzteile; ein „kein/keine/ohne/nicht …“ gilt für alles danach im selben Satzteil („keine Sprünge oder Überkopf“)
  t.split(/[,;\n.\/+]|\s[–-]\s|\bund\b|\bsowie\b/).forEach(raw=>{ const c=' '+raw.trim()+' '; if(!raw.trim()) return;
    const nm=/(^|[^a-zäöüß])(kein|keine|keinen|keiner|ohne|nicht|kaum)(?=[^a-zäöüß]|$)/.exec(c); const negAt=nm?nm.index:-1;
    const isNeg=pos=> negAt>=0 && (pos>negAt || /\b(nicht|geht nicht|nicht möglich)\b/.test(c.slice(pos)));
    Object.entries(LOC_MOVE).forEach(([k,m])=>{ const ps=m.words.map(w=>locWordPos(c,w)).filter(x=>x>=0); if(ps.length && isNeg(Math.min(...ps))) r.noMove.push(k); });
    Object.entries(LOC_EQ).forEach(([k,ws])=>{ const ps=ws.map(w=>locWordPos(c,w)).filter(x=>x>=0); if(ps.length) (isNeg(Math.min(...ps))?r.noEq:r.have).push(k); }); });
  r.noMove=[...new Set(r.noMove)]; r.noEq=[...new Set(r.noEq)]; r.have=[...new Set(r.have)].filter(k=>!r.noEq.includes(k));
  return r; }
function locSummary(l){ const r=locParse(l.text); if(r.empty) return 'Leer – keine Einschränkung, alle Übungen möglich.';
  const out=[]; if(r.have.length) out.push('vorhanden: '+r.have.map(k=>EQ_NAME[k]).join(', ')+' (andere Geräte werden hier nicht geplant)');
  if(r.noEq.length) out.push('nicht vorhanden: '+r.noEq.map(k=>EQ_NAME[k]).join(', '));
  if(r.noMove.length) out.push('nicht möglich: '+r.noMove.map(k=>LOC_MOVE[k].label).join(', '));
  return out.length ? out.join(' · ') : 'Nichts erkannt – Text hat keine Auswirkung. Nenne Geräte (z. B. Langhantel, Rack, Kurzhanteln) oder „keine Sprünge“.'; }
/* Warum ist Übung e am Ort nicht möglich? null = möglich */
function locBlocks(e, r){ if(!r || r.empty) return null;
  for(const k of r.noMove) if(LOC_MOVE[k].test(e)) return LOC_MOVE[k].label+' nicht möglich';
  const eq=e.equipment||[]; const bad=eq.filter(q=>r.noEq.includes(q)); if(bad.length) return bad.map(q=>EQ_NAME[q]||q).join(', ')+' nicht vorhanden';
  if(r.have.length){ const ok=new Set(r.have.concat(LOC_ALWAYS)); if(r.have.includes('barbell')) ok.add('plate');
    const miss=eq.filter(q=>!ok.has(q)); if(miss.length) return miss.map(q=>EQ_NAME[q]||q).join(', ')+' nicht vorhanden'; }
  return null; }
function locDefault(date){ const L=S.profile.locations||[]; const wd=weekdayOf(date);
  const byDay=L.find(l=>(l.days||[]).includes(wd)); if(byDay) return byDay.id;
  const last=S.settings.lastLocId; if(last && L.some(l=>l.id===last)) return last; return L[0]?L[0].id:null; }
function locById(id){ return S.profile.locations.find(l=>l.id===id)||null; }
function exTitle(ex){ return ex.name + (ex.variant?' ('+ex.variant+')':''); }
function repMin(reps){ if(reps==null) return null; const m=String(reps).match(/\d+/); return m?Number(m[0]):null; }

/* ---------- Ernährung: Ausgangs-Bausteine (anpassbar, ohne Mengen- oder Kalorienangaben) ---------- */
function defaultNutrition(){
  const L={
    protein:['Hühnerbrust','Putenfleisch','Mageres Rindfleisch','Lachs','Thunfisch','Eier','Magertopfen','Skyr','Griechisches Joghurt','Hüttenkäse','Tofu','Linsen','Kichererbsen','Proteinpulver'],
    carb:['Haferflocken','Reis','Nudeln','Kartoffeln','Süßkartoffeln','Vollkornbrot','Semmel','Couscous','Quinoa','Wraps'],
    veg:['Banane','Äpfel','Beeren','Orangen','Brokkoli','Paprika','Karotten','Spinat','Tomaten','Gurke','Blattsalat','Tiefkühlgemüse'],
    fat:['Olivenöl','Nüsse','Erdnussbutter','Avocado','Käse','Lein- oder Chiasamen'],
    snack:['Reiswaffeln','Müsliriegel','Trockenfrüchte','Joghurt mit Obst','Kakao / Schokomilch','Brot mit Aufstrich']
  };
  const items=[]; Object.keys(L).forEach(cat=>L[cat].forEach(name=>items.push({id:'seed-food-'+cat+'-'+slug(name),name,cat,pref:'neutral',tags:[],source:'ausgangsdaten'})));
  return {
    status:'aktiv', items, combos:[], meals:[], templates:[], dayOverrides:{}, constraints:'',
    guides:{
      'Trainingstag':'Mahlzeiten aus Protein-, Kohlenhydrat- und Obst-/Gemüsebausteinen zusammenstellen. Vor dem Training etwas, das du gut verträgst; danach eine Mahlzeit mit Protein und Kohlenhydraten. Ausreichend trinken.',
      'Ruhetag':'Dieselben Bausteine, Kohlenhydrate eher nach Hunger und Appetit. Ein guter Tag für Gemüse, Obst und in Ruhe gekochte Mahlzeiten.',
      'Spieltag':'Bewährtes essen und nichts Neues ausprobieren. Die letzte größere Mahlzeit mit genug Abstand zum Kick-off; danach Protein und Kohlenhydrate zur Erholung.'
    },
    guidesSource:'ausgangsdaten'
  };
}

/* ===== AOS – Änderungsverfolgung & Zusammenführen =====
   Jeder Eintrag (Einheit, Test, Mahlzeit …) ist ein "Datensatz" mit Schlüssel <bereich>:<id>.
   AOS merkt sich pro Datensatz, wann er zuletzt geändert (stamps) oder gelöscht (tombstones) wurde.
   Beim Zusammenführen gewinnt pro Datensatz die jüngste Änderung bzw. Löschung. */

const SYNC_ARRAYS = [
  ['goals','Ziele', d=>d.goals, (d,v)=>d.goals=v],
  ['tests','Testergebnisse', d=>d.tests, (d,v)=>d.tests=v],
  ['bodyweight','Körpergewichtsmessungen', d=>d.bodyweight, (d,v)=>d.bodyweight=v],
  ['blocks','Trainingsblöcke (inkl. Trainingstage & Übungen)', d=>d.blocks, (d,v)=>d.blocks=v],
  ['sessions','Trainingseinheiten', d=>d.sessions, (d,v)=>d.sessions=v],
  ['food','Ernährungsbausteine', d=>d.nutrition.items, (d,v)=>d.nutrition.items=v],
  ['combo','Ernährungskombinationen', d=>d.nutrition.combos, (d,v)=>d.nutrition.combos=v],
  ['mtpl','Gespeicherte Mahlzeiten', d=>d.nutrition.templates, (d,v)=>d.nutrition.templates=v],
  ['meal','Mahlzeiten', d=>d.nutrition.meals, (d,v)=>d.nutrition.meals=v],
  ['field','Feldtraining', d=>d.fieldLogs, (d,v)=>d.fieldLogs=v],
  ['cal','Kalender', d=>d.calendar, (d,v)=>d.calendar=v]
];

function syncRecords(d){
  const m=new Map();
  SYNC_ARRAYS.forEach(([c,,get])=>(get(d)||[]).forEach(r=>m.set(c+':'+r.id, r)));
  m.set('profile:_', d.profile);
  if(d.push) m.set('push:_', d.push);
  if(d.pushAgenda) m.set('pushag:_', d.pushAgenda);
  const n=d.nutrition; m.set('nutset:_', {guides:n.guides, guidesSource:n.guidesSource||'', constraints:n.constraints||''});
  (d.unavailable||[]).forEach(x=>m.set('unavail:'+x, true));
  Object.entries(d.suggestionDecisions||{}).forEach(([k,v])=>m.set('decision:'+k, v));
  Object.entries(n.dayOverrides||{}).forEach(([k,v])=>m.set('dayov:'+k, v));
  return m;
}
function applyRecords(d, m){
  SYNC_ARRAYS.forEach(([c,,,set])=>set(d, [...m].filter(([k])=>k.startsWith(c+':')).map(([,v])=>v)));
  if(m.has('profile:_')) d.profile=m.get('profile:_');
  if(m.has('push:_')) d.push=pushNormalize(m.get('push:_'));
  if(m.has('pushag:_')) d.pushAgenda=m.get('pushag:_');
  if(m.has('nutset:_')){ const x=m.get('nutset:_'); d.nutrition.guides=x.guides; d.nutrition.guidesSource=x.guidesSource; d.nutrition.constraints=x.constraints; }
  d.unavailable=[...m.keys()].filter(k=>k.startsWith('unavail:')).map(k=>k.slice(8)).sort();
  d.suggestionDecisions=Object.fromEntries([...m].filter(([k])=>k.startsWith('decision:')).map(([k,v])=>[k.slice(9),v]));
  d.nutrition.dayOverrides=Object.fromEntries([...m].filter(([k])=>k.startsWith('dayov:')).map(([k,v])=>[k.slice(6),v]));
}
function newDeviceId(){ return 'dev-'+Math.random().toString(36).slice(2,10); }
function syncStampAll(d, at){
  d.sync = d.sync || { stamps:{}, tombstones:{}, deviceId:newDeviceId() };
  syncRecords(d).forEach((v,k)=>{ d.sync.stamps[k]=at; });
}

/* Ältere Daten (vor Version 3): Ausgangsdaten auf feste IDs umstellen, damit sie geräteübergreifend gleich sind */
function syncMigrateLegacy(d){
  const seed=seedData(); const remap={};
  const SRC='ausgangsdaten';
  d.tests.forEach(t=>{ if(t.source===SRC){ const nid='seed-test-'+slug(t.name)+'-'+(t.value==null?'x':t.value); if(seed.tests.some(x=>x.id===nid) && !d.tests.some(x=>x.id===nid)){ t.id=nid; } } });
  d.goals.forEach(g=>{ if(g.source===SRC){ const nid='seed-goal-'+slug(g.name); if(seed.goals.some(x=>x.id===nid) && !d.goals.some(x=>x.id===nid)) g.id=nid; } });
  const bw=d.bodyweight.find(x=>x.source===SRC); if(bw && !d.bodyweight.some(x=>x.id==='seed-bw-1')) bw.id='seed-bw-1';
  const b=d.blocks.find(x=>x.source===SRC);
  if(b && !d.blocks.some(x=>x.id==='seed-block-1')){
    remap[b.id]='seed-block-1'; b.id='seed-block-1';
    b.days.slice(0,4).forEach((day,i)=>{ const nid='seed-block-1-day-'+(i+1); remap[day.id]=nid; day.id=nid; });
  }
  d.sessions.forEach(s=>{ if(remap[s.blockId]) s.blockId=remap[s.blockId]; if(remap[s.dayId]) s.dayId=remap[s.dayId]; });
  const fr={};
  d.nutrition.items.forEach(f=>{ if(f.source===SRC){ const nid='seed-food-'+f.cat+'-'+slug(f.name); if(!d.nutrition.items.some(x=>x.id===nid)){ fr[f.id]=nid; f.id=nid; } } });
  const rm=a=>a.map(i=>fr[i]||i);
  d.nutrition.meals.forEach(m=>m.items=rm(m.items)); d.nutrition.combos.forEach(c=>c.items=rm(c.items));
  d.profile.positions.forEach(p=>{ if(p.code==='RB'&&!p.id.startsWith('seed')) p.id='seed-pos-rb'; if(p.code==='DE'&&!p.id.startsWith('seed')) p.id='seed-pos-de'; });
  // Zeitstempel: unveränderte Ausgangsdaten gelten als "nie geändert", alles andere als zuletzt gespeichert
  const norm=v=>JSON.stringify(v,(k,x)=>(k==='id'||k==='createdAt'||k==='replacedAt'||k==='version')?undefined:x);
  const sr=syncRecords(seed); const at=(d.meta&&d.meta.updatedAt)||new Date().toISOString();
  d.sync={ stamps:{}, tombstones:{}, deviceId:newDeviceId() };
  const same=new Map();
  syncRecords(d).forEach((v,k)=>{ const eq=sr.has(k) && norm(sr.get(k))===norm(v); if(eq) same.set(k, sr.get(k)); d.sync.stamps[k] = eq ? SEED_TIME : at; });
  // unveränderte Ausgangsdaten exakt auf den Standardstand bringen (gleiche IDs/Zeitfelder auf allen Geräten)
  if(same.size){ const m=syncRecords(d); same.forEach((v,k)=>m.set(k, clone(v))); applyRecords(d, m); }
}

/* ===== AOS – Hilfsfunktionen für protokollierte Einheiten ===== */
function sessionDate(s){ return s.plannedDate || (s.log && s.log.loggedAt ? s.log.loggedAt.slice(0,10) : null) || s.createdAt.slice(0,10); }
function loggedSessions(){ return S.sessions.filter(s=>(s.status==='absolviert'||s.status==='teilweise') && s.log).sort((a,b)=>sessionDate(a)<sessionDate(b)?-1:1); }

/* Ernährungsbereich vorerst deaktiviert (Dez. 2026): Code und gespeicherte Daten bleiben erhalten, nur Navigation, Ansicht und Anzeigen sind aus.
   Zum Wiedereinschalten NUTRITION_ON auf true setzen (und 'ernaehrung' in tests/smoke.py wieder in VIEWS aufnehmen). */
const NUTRITION_ON = false;
function exDb(e, pe){ if(typeof REF==='undefined' || !REF.exMap) return null; const id=pe&&pe.planner&&pe.planner.dbId;
  return (id&&REF.exMap[id]) || ((REF.ex&&REF.ex.exercises)||[]).find(x=>x.name_de===(e&&e.name)) || null; }
function restRange(pe){ const m=String((pe&&pe.rest)||'').match(/(\d+)(?:\s*[–-]\s*(\d+))?/); if(!m) return [90,90]; const a=+m[1], b=m[2]?+m[2]:a; return [a,b]; }
const REF = { plan:null, ex:null, exMap:{}, nut:null, food:null, recipes:null, at:null, error:'', nutError:'', loading:false };
/* ---------- Gelernte Muster aus Trainingssystemen (AOS_DATA/planner/plan.json → rules.gelernte_muster, Sessionplaner 18) ----------
   Hochgeladene Programme sind Lernmaterial: Die Muster wirken als Spannen und Optionen innerhalb der festen AOS-Regeln; ohne aktive Regel plant AOS wie bisher. */
function GM(k){ const g=(typeof REF!=='undefined'&&REF.plan&&REF.plan.rules&&REF.plan.rules.gelernte_muster)||{}; const r=g[k]; return r&&r.aktiv?r:null; }
/* Abwägung (Sessionplaner 18.1): Alle Muster sind optional. Eine Regel greift nur, wenn sie zu Positionsgruppe, Erfahrung, Phase und Tagesform passt;
   je Einheit begrenzt ein Budget die zusätzlichen Belastungsreize (gmBudget in plBuild). */
function gmMeta(){ const g=(typeof REF!=='undefined'&&REF.plan&&REF.plan.rules&&REF.plan.rules.gelernte_muster)||{}; return g.abwaegung||{}; }
function gmFit(r){ const w=r&&r.gruppen_passung; if(!w) return 1; const m=(typeof S!=='undefined'&&S&&S.profile)?groupMix():[]; if(!m.length) return 1;
  return m.reduce((a,g)=>a+g.share/100*(w[g.group]!=null?w[g.group]:1),0); }
function gmUse(k, o){ const r=GM(k); if(!r) return null; o=o||{}; const M=gmMeta();
  const exp=(typeof S!=='undefined'&&S&&S.profile&&S.profile.experience)||'fortgeschritten';
  if(r.erfahrung && !r.erfahrung.includes(exp)) return null;
  if(gmFit(r) < (r.passung_min!=null?r.passung_min:(M.passung_min!=null?M.passung_min:0.5))) return null;
  if(o.phase && r.phasen && !r.phasen.includes(o.phase)) return null;
  if(o.readiness!=null && r.readiness_min!=null && o.readiness<r.readiness_min) return null;
  return r; }
const GM_SPEED=['speed_box_squat','speed_bench_band'], GM_ROM=['board_press','block_pull','box_front_squat'];
function gmOff(id){ return (GM_SPEED.includes(id)&&!gmUse('R5_speed_strength')) || (GM_ROM.includes(id)&&!gmUse('R6_teil_rom')); }
const GM_BACKOFF_WT={ build_heavy:'A2', peak:'H', peak_test:'DT' };
function refSet(plan, ex, at, more){ REF.plan=plan; REF.ex=ex; REF.at=at; REF.exMap={}; ((ex&&ex.exercises)||[]).forEach(e=>{ REF.exMap[e.id]=e; });
  try{ apGenerate(REF.plan); }catch(e){ console.warn('Automatische Blockplanung fehlgeschlagen', e); }
  try{ plDropStale(); }catch(e){}
  if(typeof S!=='undefined' && S && pushAgendaUpdate()) save(true);
  if(more){ REF.nut=more.nut||null; REF.food=more.food||null; REF.recipes=more.recipes||null; } }
/* Gespeicherte, noch nicht begonnene Einheiten eines Blocks, den es im Plan nicht mehr gibt (z. B. fester Block → automatisch), verwerfen */
function plDropStale(){ if(typeof S==='undefined' || !S || !REF.plan || !(REF.plan.blocks||[]).length) return;
  const ids=new Set(REF.plan.blocks.map(b=>b.id)); const n=S.sessions.length;
  S.sessions=S.sessions.filter(x=>!(x.status==='geplant' && !x.log && x.planner && x.planner.blockId && !ids.has(x.planner.blockId)));
  if(S.sessions.length<n) save(true); }
const POS_GROUP={ C:'OL', G:'OL', T:'OL', DE:'DL', DT:'DL', NT:'DL', MLB:'LB', ILB:'LB', OLB:'LB', TE:'TE', FB:'TE', RB:'RB', WR:'WR', CB:'DB', S:'DB', QB:'QB' };
const GROUP_NAME={ OL:'Offensive Line', DL:'Defensive Line', LB:'Linebacker', TE:'Tight End', RB:'Running Back', WR:'Wide Receiver', DB:'Defensive Back', QB:'Quarterback' };
/* Richtwerte je Positionsgruppe (Trainingspfade 2.0, Vorschlag): Kraft als e1RM relativ zum Körpergewicht, Broad Jump in cm */
/* Richtwerte je Positionsgruppe (e1RM/KG, Broad Jump cm) – Quelle: AOS_Trainingspfade.json → ziele_richtwerte (Abgleich mit Football-Normen 03.12.2026) */
const GOAL_STD={ OL:{squat:1.6,bench:1.2,hinge:2.0,broad:235}, DL:{squat:1.7,bench:1.25,hinge:2.1,broad:255}, LB:{squat:1.8,bench:1.3,hinge:2.2,broad:270},
  TE:{squat:1.7,bench:1.25,hinge:2.1,broad:265}, RB:{squat:1.8,bench:1.25,hinge:2.2,broad:285}, WR:{squat:1.5,bench:1.1,hinge:1.9,broad:295},
  DB:{squat:1.6,bench:1.1,hinge:2.0,broad:295}, QB:{squat:1.5,bench:1.0,hinge:1.9,broad:260} };
const STD_LIFTS=[ ['squat','Kniebeuge','high_bar_squat',['kniebeuge','squat']], ['bench','Bankdrücken','bench_press',['bankdrücken','bench']],
  ['hinge','Kreuzheben','trap_bar_deadlift',['kreuzheben','deadlift']], ['broad','Broad Jump','broad_jump',['broad','weitsprung']] ];
const DAY_KEYS=['MON','TUE','WED','THU','FRI','SAT','SUN'];
const LEGACY_TRAINING_DAYS=['MON','WED','THU','FRI'];    // fester Wochenplan bis Version M2: gilt für bestehende Profile ohne eigene Angabe
function posMix(){ const P=((S&&S.profile&&S.profile.positions)||[]).filter(p=>POS_GROUP[p.code]); const tot=P.reduce((a,p)=>a+(+p.weight||0),0)||P.length;
  return P.map(p=>({ code:p.code, name:p.name, group:POS_GROUP[p.code], share:Math.round(((+p.weight||0)||(100/P.length))/tot*100) })).sort((a,b)=>b.share-a.share); }
function groupMix(){ const m={}; posMix().forEach(p=>{ m[p.group]=(m[p.group]||0)+p.share; }); return Object.entries(m).map(([group,share])=>({ group, share })).sort((a,b)=>b.share-a.share); }
function trainingDays(){ const d=S&&S.profile&&S.profile.trainingDays; return Array.isArray(d)&&d.length ? DAY_KEYS.filter(k=>d.includes(k)) : LEGACY_TRAINING_DAYS.slice(); }
/* Wochenplan aus den Trainingstagen: Einheiten D1–D4 der Reihe nach; bei weniger Tagen verteilt AOS den Wochenumfang (plWeekPlan) */
function schedFromDays(ids){ const out={}; trainingDays().slice(0, ids.length).forEach((d,i)=>{ out[d]=ids[i]; }); return out; }
/* Einmalig ergänzen (mit Zeitstempel, damit alle Geräte denselben Stand bekommen). Bestand: bisheriger fester Wochenplan bleibt. */
function ensureProfileDefaults(){ if(!S||!S.profile) return; const p=S.profile; let ch=false;
  if(!Array.isArray(p.trainingDays)){ p.trainingDays=LEGACY_TRAINING_DAYS.slice(); ch=true; }   // neue Profile haben die Tage schon aus seedData()
  if(!Array.isArray(p.positions)){ p.positions=[]; ch=true; }
  // Bestand plant mit den bisherigen Vorlagen weiter, bis der Athlet umstellt; Erfahrung/Umsetzen wie bisher angenommen
  if(!p.planEngine){ p.planEngine='klassisch'; p.planEngineSince=''; ch=true; }
  if(!p.experience){ p.experience='fortgeschritten'; ch=true; }
  if(typeof p.cleanSafe!=='boolean'){ p.cleanSafe=true; ch=true; }
  if(ch) save(true); }
function bwNow(){ const L=(S.bodyweight||[]).filter(b=>b.kg!=null&&b.date).sort((a,b)=>a.date<b.date?-1:1); if(!L.length) return null;
  const last=L[L.length-1].date; const w=L.filter(b=>daysBetween(b.date,last)<7); return w.reduce((a,b)=>a+b.kg,0)/w.length; }
function goalLiftKey(g){ const s=((g.name||'')+' '+(g.testName||'')).toLowerCase(); const l=STD_LIFTS.find(([,,,w])=>w.some(x=>s.includes(x))); return l?l[0]:null; }
/* Richtwerte der eigenen Positionsgruppe(n) für alles, wofür der Athlet kein eigenes Ziel gesetzt hat */
function stdGoals(){ const gm=groupMix(); const bw=bwNow(); if(!gm.length) return [];
  const own=new Set((S.goals||[]).filter(g=>g.status==='aktiv').map(goalLiftKey).filter(Boolean));
  const tot=gm.reduce((a,g)=>a+g.share,0)||1; const val=k=>gm.reduce((a,g)=>a+(GOAL_STD[g.group]||{})[k]*g.share,0)/tot;
  const label=gm.map(g=>g.group+(gm.length>1?' '+g.share+' %':'')).join(' / ');
  return STD_LIFTS.filter(([k])=>!own.has(k)).map(([k,name,ex])=>{
    const tn=(typeof REF!=='undefined'&&REF.exMap&&REF.exMap[ex]&&REF.exMap[ex].name_de)||name;
    if(k==='broad') return { id:'std-'+k, name, target:Math.round(val(k)/5)*5, unit:'cm', testName:tn, status:'aktiv', source:'richtwert', group:label };
    if(!bw) return null; return { id:'std-'+k, name, target:Math.round(bw*val(k)/2.5)*2.5, unit:'kg', testName:tn, status:'aktiv', source:'richtwert', group:label, rel:Math.round(val(k)*100)/100 };
  }).filter(Boolean); }
function activeGoals(){ return (S.goals||[]).filter(g=>g.status==='aktiv').concat(stdGoals()); }
/* ---------- Referenzen: Combine, Normwerte, Sprint- und Sprungprofil (Sessionplaner 19) ----------
   Grundsatz: Daten von Profis und Leistungssportlern nie 1:1. Nie als Ziel, Vergleich nur mit Niveau-Abgleich,
   Profil-Form ja, absolute Werte nur niveaugleich, Planwirkung nur über die Reihenfolge der Kandidaten.
   Daten und Faktoren: planner/plan.json → rules.referenzen (privates Datenrepo). */
/* Anforderungsprofil (AOS_Anforderungsprofil.json, Sessionplaner 20): Laufschwellen, Spielabstand, Spielrhythmus – Standardwerte, falls plan.json sie nicht enthält */
function apReq(){ const r=(typeof REF!=='undefined' && REF.plan && REF.plan.rules && REF.plan.rules.anforderungsprofil) || {};
  return { schnell:(r.laufschwellen||{}).schnell_anteil_vmax||0.85, schwerH:(r.spielabstand||{}).schwer_h||48, hartH:(r.spielabstand||{}).hart_h||72,
    rh:Object.assign({ belastung_s:[5,6], pause_s:[30,55], sprints_pro_serie:{ P4:5, P5:6, IN:5 }, serien:{ P4:2, P5:1, IN:1 }, serienpause_s:180, meter_je_sprint:20 }, r.spielrhythmus||{}) }; }
function sprintThrTxt(){ const f=apReq().schnell; const sp=sprintProfile(); const pct=Math.round(f*100);
  if(sp && !sp.old && !sp.unsure && sp.MSS) return 'Schneller Lauf heißt für dich ab '+pct+' % deiner Höchstgeschwindigkeit: ab '+fmtNum(Math.round(sp.MSS*f*36)/10)+' km/h (Maximum '+fmtNum(Math.round(sp.MSS*36)/10)+' km/h, Sprinttest '+fmtDate(sp.test.date)+').';
  return 'Jeder Lauf mit vollem Tempo. Mit einem Sprinttest (mind. 3 Zwischenzeiten) rechnet AOS deine persönliche Schwelle für schnelle Läufe ('+pct+' % deiner Höchstgeschwindigkeit).'; }
function refCfg(){ return (typeof REF!=='undefined' && REF.plan && REF.plan.rules && REF.plan.rules.referenzen) || null; }
function refTestVal(t, def){ if(!t || t.value==null) return null; const u=(t.unit||'').trim().toLowerCase();
  if(def.unit==='cm') return u==='m' ? t.value*100 : (u===''||u==='cm' ? t.value : null);
  return (u===''||u==='s'||u==='sek') ? t.value : null; }
function sprintDist(MSS, tau, t){ return MSS*(t+tau*Math.exp(-t/tau))-MSS*tau; }
function sprintTime(MSS, tau, d){ let lo=0, hi=30; for(let i=0;i<60;i++){ const m=(lo+hi)/2; if(sprintDist(MSS,tau,m)<d) lo=m; else hi=m; } return (lo+hi)/2; }
function sprintFit(sp){ if(!sp || sp.length<2) return null; let best=null;
  const err=(M,T)=>sp.reduce((a,x)=>{ const e=sprintTime(M,T,x.m)-x.s; return a+e*e; },0);
  for(let M=5;M<=12.001;M+=0.25) for(let T=0.4;T<=2.5;T+=0.05){ const e=err(M,T); if(!best||e<best.e) best={ M, T, e }; }
  let st=[0.125,0.025]; for(let k=0;k<4;k++){ const b0=best; for(let M=b0.M-2*st[0];M<=b0.M+2*st[0];M+=st[0]/2) for(let T=b0.T-2*st[1];T<=b0.T+2*st[1];T+=st[1]/2){ if(M<=0||T<=0.1) continue; const e=err(M,T); if(e<best.e) best={ M, T, e }; } st=st.map(x=>x/2); }
  const MSS=best.M, tau=best.T, MAC=MSS/tau; const rmse=Math.sqrt(best.e/sp.length);
  return { MSS, tau, MAC, F0:MAC, V0:MSS, Pmax:MAC*MSS/4, form:MAC/MSS, rmse, n:sp.length }; }
function sprintProfile(){ const R=refCfg(); const C=(R&&R.profile&&R.profile.sprint)||{ min_zeiten:3, tage:56, form_band:[0.76,1.03] };
  const L=(S.tests||[]).filter(t=>t.date && Array.isArray(t.splits) && t.splits.length>=(C.min_zeiten||3)).sort((a,b)=>a.date<b.date?1:-1); const t=L[0]; if(!t) return null;
  if(daysBetween(t.date, todayISO())>(C.tage||56)) return { old:true, test:t };
  const f=sprintFit(t.splits); if(!f) return null; const band=C.form_band||[0.76,1.03];
  const typ = f.form<band[0] ? 'kraft' : f.form>band[1] ? 'tempo' : 'ausgewogen';
  return Object.assign(f, { test:t, typ, band, unsure:f.rmse>0.06 }); }
/* ---- Sprungprofil (Samozino): F = m·g·(h/hpo + 1), v = √(2gh)/2 je Last, Gerade F(v) → F0, V0 (je kg Körpergewicht) ---- */
function hpoM(){ const R=refCfg(); const C=(R&&R.profile&&R.profile.sprung)||{}; const p=S.profile||{};
  if(p.hpoCm>0) return { m:p.hpoCm/100, est:false }; if(p.heightCm>0) return { m:Math.round(p.heightCm*(C.hpo_faktor||0.22))/100, est:true }; return { m:C.hpo_standard_m||0.4, est:true }; }
function jumpProfile(){ const R=refCfg(); const C=(R&&R.profile&&R.profile.sprung)||{ min_lasten:2, tage:28, form_band:[7.7,10.5] };
  const J=(S.tests||[]).filter(t=>t.date && t.value!=null && /squat\s*jump|\bsj\b|cmj|countermovement/i.test(t.name||'') && refTestVal(t,{unit:'cm'})!=null).sort((a,b)=>a.date<b.date?1:-1);
  if(!J.length) return null; const last=J[0].date; const W=J.filter(t=>daysBetween(t.date,last)<=(C.tage||28));
  const best={}; W.forEach(t=>{ const l=+(t.loadKg||0); const h=refTestVal(t,{unit:'cm'})/100; if(!best[l]||h>best[l]) best[l]=h; });
  const loads=Object.keys(best).map(Number); if(loads.length<(C.min_lasten||2)) return { few:true, n:loads.length };
  const bw=bwNow(); if(!bw) return { nobw:true }; const H=hpoM(); const g=9.81;
  const P=loads.map(l=>{ const h=best[l], m=bw+l; return { l, h, F:m*g*(h/H.m+1)/bw, v:Math.sqrt(2*g*h)/2 }; });
  const n=P.length, mx=P.reduce((a,p)=>a+p.v,0)/n, my=P.reduce((a,p)=>a+p.F,0)/n; let sxy=0, sxx=0; P.forEach(p=>{ sxy+=(p.v-mx)*(p.F-my); sxx+=(p.v-mx)*(p.v-mx); });
  if(!(sxx>0)) return null; const b=sxy/sxx, a=my-b*mx; if(!(b<0) || !(a>0)) return { bad:true };
  const F0=a, V0=-a/b, band=C.form_band||[7.7,10.5]; const form=F0/V0;
  return { F0, V0, Pmax:F0*V0/4, form, band, typ:form<band[0]?'tempo':form>band[1]?'kraft':'ausgewogen', hpo:H, points:P, date:last };
}
/* Profil-Form → Reihenfolge der Kandidaten (nur Vorlieben, nie Last/Umfang); Text für die Planung */
function refProfilePrefs(){ const R=refCfg(); const B=(R&&R.profile&&R.profile.bevorzugt)||null; if(!B) return null;
  const sp=sprintProfile(), jp=jumpProfile(); const pref={}; const txt=[];
  const add=o=>Object.entries(o||{}).forEach(([t,l])=>{ pref[t]=(pref[t]||[]).concat(l.filter(id=>!(pref[t]||[]).includes(id))); });
  if(sp && !sp.old && !sp.unsure){ if(sp.typ==='kraft'){ add(B.sprint_kraft); txt.push('Sprintprofil: Antritt ausbaufähig → Schlitten, Starts und horizontale Sprünge zuerst'); }
    else if(sp.typ==='tempo'){ add(B.sprint_tempo); txt.push('Sprintprofil: Endgeschwindigkeit ausbaufähig → fliegende Sprints und reaktive Sprünge zuerst'); } }
  if(jp && jp.typ && jp.typ!=='ausgewogen'){ if(jp.typ==='tempo'){ add(B.sprung_kraft); txt.push('Sprungprofil: Kraft ausbaufähig → schwere Sprünge und Umsetzen zuerst'); }
    else { add(B.sprung_tempo); txt.push('Sprungprofil: Schnelligkeit ausbaufähig → leichte, reaktive Sprünge zuerst'); } }
  return Object.keys(pref).length ? { pref, txt } : null; }
/* Wiedereinstieg nach mind. 14 Tagen Pause (CSCCa/NSCA): Woche 1/2 nach der ersten Einheit danach */
function returnMode(date){ const R=refCfg(); const W=R&&R.wiedereinstieg; if(!W) return null; const gap=W.tage_pause||14;
  const d=loggedSessions().map(sessionDate).filter(x=>x && x<date); if(!d.length) return null;
  const U=[...new Set(d)].sort(); let start=null;
  if(daysBetween(U[U.length-1], date)>=gap) start=date;
  else for(let i=U.length-1;i>0;i--){ if(daysBetween(U[i-1],U[i])>=gap){ start=U[i]; break; } if(daysBetween(U[i],date)>=14) break; }
  if(!start) return null; const days=daysBetween(start,date); if(days>=14) return null;
  const wk=days<7?1:2; return Object.assign({ week:wk, start }, (W.woche||{})[wk]||{}); }
/* ===== AOS – Automatische Blockplanung (interner Strength Coach) =====
   Für jede Phase ohne eigenen Block in plan.json stellt AOS den Block selbst zusammen – ohne Entscheidung des Athleten:
   - Übungen: Hauptübungen bleiben (3.9), alles andere rotiert innerhalb des Bewegungsmusters (nicht im direkt vorherigen Block),
     Power und Sprünge folgen der Phase (allgemein → spezifisch). Nur Übungen aus der Datenbank, keine Maschinen.
   - Dosierung und RPE je Phase und Wochenwelle (3.2, 3.3, 3.5). Entlastungswoche über Weihnachten, sonst am Blockende.
   - Schwerpunkt aus den Zielen: Die Hauptübung, die am weitesten vom Ziel entfernt ist (geschätztes 1RM vor Blockbeginn), bekommt +1 Satz.
   - Lasten ergeben sich zur Laufzeit aus den Protokollen (Wochenwelle über das geschätzte 1RM, 6.4). */
const AP_PROFILE={
  P1:{ name:'Foundation', cap:7.5, contacts:[30,50], assist:[3,'6–8',[6,8]], powRpe:'≤ 6',
    main:{E:[3,5,6.5],A:[3,5,7],H:[3,5,7.5]}, hinge:{E:[3,4,6.5],A:[3,4,7],H:[3,4,7.5]},
    pull:{E:[4,'4'],A:[4,'5'],H:[4,'5']}, oly:[5,'2'], jump:[3,'3'], goal:'Wiedereinstieg: Technik, Grundkraft und Belastbarkeit',
    notes:['Startlasten aus deinen Tests (älter als 3 Wochen: −5 %). Satz über RPE 7,5 → restliche Sätze −5 %.','Power locker halten.'] },
  P2:{ name:'Max Strength', cap:8, contacts:[40,60], assist:[3,'6–8',[6,8]], powRpe:'≤ 7',
    main:{E:[5,5,7],A:[5,4,7.5],A2:[5,3,8],H:[4,3,8],D:[3,4,7]}, hinge:{E:[3,4,7],A:[3,3,7.5],A2:[3,2,8],H:[3,2,8],D:[2,3,7]},
    pull:{E:[4,'5'],A:[5,'5'],A2:[5,'5'],H:[5,'5'],D:[3,'4']}, oly:[5,'2'], jump:[3,'3'], goal:'Maximalkraft' },
  P3:{ name:'Strength → Power', cap:8, contacts:[50,80], assist:[3,'5–6',[5,6]], powRpe:'≤ 7',
    main:{E:[4,3,7.5],A:[4,3,8],A2:[4,2,8],H:[4,2,8],D:[2,2,8]}, hinge:{E:[3,3,7.5],A:[3,2,8],A2:[3,2,8],H:[3,2,8],D:[2,2,8]},
    pull:{E:[4,'6'],A:[4,'6'],A2:[5,'6'],H:[5,'6'],D:[3,'5']}, oly:[5,'2'], jump:[4,'3'], goal:'Kraft in Explosivität übertragen' },
  P4:{ name:'Position Power / Speed', cap:8, contacts:[40,70], assist:[2,'5–6',[5,6]], powRpe:'≤ 7',
    main:{E:[3,3,7.5],A:[3,2,8],A2:[3,2,8],H:[3,2,8],D:[2,2,7.5]}, hinge:{E:[2,3,7.5],A:[2,2,8],A2:[2,2,8],H:[2,2,8],D:[2,2,7.5]},
    pull:{E:[3,'5'],A:[3,'6'],A2:[3,'6'],H:[3,'6'],D:[2,'5']}, oly:[4,'2'], jump:[4,'3'], goal:'Schnelligkeit und positionsspezifische Power' },
  P5:{ name:'Peak', cap:7.5, contacts:[20,40], assist:[2,'5',[5,5]], powRpe:'≤ 6',
    main:{V30:[3,2,7.5],V50:[2,2,7.5]}, hinge:{V30:[2,2,7.5],V50:[1,2,7.5]},
    pull:{V30:[2,'5'],V50:[2,'4']}, oly:[3,'2'], jump:[2,'3'], goal:'Frische zum Saisonstart' }
};
AP_PROFILE.IN={ name:'In-Season', cap:7.5, contacts:[20,40], assist:[2,'5–6',[5,6]], powRpe:'≤ 6',
  main:{M:[2,3,7.5],B:[3,3,7.5]}, hinge:{M:[2,3,7.5],B:[2,3,7.5]}, pull:{M:[2,'5'],B:[3,'5']}, oly:[3,'2'], jump:[2,'3'], goal:'Kraft und Schnelligkeit erhalten, frisch zum Spiel' };
const AP_SLOTS_IN={
  IN1:{ name:'Kraft erhalten', group:'full', time:45, slots:[
    { k:'jumpH', role:'power', prio:2, rot:false, pool:['broad_jump','countermovement_jump'] },
    { k:'squat', role:'main', prio:1, main:'main', pool:['high_bar_squat','ssb_squat'] },
    { k:'bench', role:'main', prio:1, main:'main', pool:['bench_press'] },
    { k:'hinge', role:'main', prio:2, main:'hinge', pool:['trap_bar_deadlift'] },
    { k:'pull', role:'main', prio:1, main:'pull', pool:['pull_up','chin_up'] },
    { k:'ham', role:'assistance', prio:3, rot:false, pool:['nordic_hamstring','db_single_leg_rdl'] } ] },
  IN2:{ name:'Power erhalten', group:'full', time:40, slots:[
    { k:'oly', role:'power', prio:1, rot:false, pool:['hang_power_clean','hang_power_clean_bk'] },
    { k:'lateral', role:'power', prio:2, rot:false, pool:['lateral_bound','countermovement_jump'] },
    { k:'press', role:'power', prio:1, rot:false, pool:['landmine_push_press','db_push_press_single_arm'] },
    { k:'row', role:'assistance', prio:2, rot:false, pool:['db_row','chest_supported_db_row'] },
    { k:'add', role:'assistance', prio:2, rot:false, pool:['copenhagen_plank'] },
    { k:'prehab', role:'optional', prio:3, rot:false, pool:['neck_plate_isometric','db_lateral_raise'] } ] }
};
const AP_WAVE_LABEL={ M:'Saison: Kraft erhalten', B:'spielfreie Woche',  E:'Einstieg', A:'Aufbau', A2:'Aufbau schwer', H:'höchste Belastung + Top-Sets', D:'Entlastung', DT:'Entlastung + Tests', V30:'Volumen −30 %', V50:'Spielwoche: Volumen −50 %' };
/* Übungspools je Slot; je Phase eigene Reihenfolge für Power und Sprünge. Wahl: erste passende, zulässige Übung ohne Maschine. */
const AP_SLOTS={
  D1:{ name:'Lower Force + Acceleration', group:'lower', time:60, slots:[
    { k:'jumpH', role:'power', prio:1, rot:false, pool:{P1:['broad_jump','box_jump'],P2:['trap_bar_jump','countermovement_jump'],P3:['trap_bar_jump','single_leg_broad_jump'],P4:['single_leg_broad_jump','broad_jump'],P5:['broad_jump','countermovement_jump']} },
    { k:'squat', role:'main', prio:1, main:'main', pool:{P1:['high_bar_squat','ssb_squat'],P2:['high_bar_squat','ssb_squat'],P3:['pause_squat','high_bar_squat'],P4:['box_squat','high_bar_squat'],P5:['high_bar_squat','ssb_squat']} },
    { k:'hinge', role:'main', prio:1, main:'hinge', pool:{P1:['trap_bar_deadlift'],P2:['trap_bar_deadlift'],P3:['conventional_deadlift','trap_bar_deadlift'],P4:['trap_bar_deadlift'],P5:['trap_bar_deadlift']} },
    { k:'lunge', role:'assistance', prio:2, pool:['bulgarian_split_squat','walking_lunge','reverse_lunge','high_step_up','lateral_lunge'] },
    { k:'ham', role:'assistance', prio:2, pool:['nordic_hamstring','db_single_leg_rdl','romanian_deadlift','back_extension_45'] },
    { k:'core', role:'assistance', prio:3, pool:['dead_bug','bb_rollout','hanging_knee_raise','side_plank'] } ] },
  D2:{ name:'Upper Strength + Contact', group:'upper', time:58, slots:[
    { k:'throw', role:'power', prio:2, pool:['mb_chest_pass','mb_split_stance_punch','explosive_push_up','mb_slam'] },
    { k:'bench', role:'main', prio:1, main:'main', pool:{P1:['bench_press'],P2:['bench_press'],P3:['pause_bench','bench_press'],P4:['bench_press'],P5:['bench_press']} },
    { k:'pull', role:'main', prio:1, main:'pull', pool:{P1:['pull_up','chin_up'],P2:['pull_up','chin_up'],P3:['chin_up','pull_up'],P4:['pull_up','chin_up'],P5:['pull_up','chin_up']} },
    { k:'row', role:'assistance', prio:2, pool:['db_row','pendlay_row','chest_supported_db_row','inverted_row'] },
    { k:'carry', role:'assistance', prio:3, pool:['farmer_carry','suitcase_carry','kb_front_rack_carry','farmer_hold'] },
    { k:'scap', role:'optional', prio:3, pool:['prone_ytw','db_reverse_fly','band_pull_apart'] } ] },
  D3:{ name:'Lower Power + Unilateral', group:'lower', time:58, slots:[
    { k:'jumpV', role:'power', prio:2, rot:false, pool:{P1:['box_jump','countermovement_jump'],P2:['split_jump','countermovement_jump'],P3:['pogo_jumps','single_leg_broad_jump'],P4:['depth_jump','box_jump'],P5:['countermovement_jump','pogo_jumps']} },
    { k:'lateral', role:'power', prio:1, rot:false, pool:{P1:['lateral_bound','skater_hop'],P2:['skater_hop','lateral_bound'],P3:['lateral_bound','skater_hop'],P4:['lateral_bound','skater_hop'],P5:['lateral_bound']} },
    { k:'oly', role:'power', prio:1, rot:false, pool:{P1:['hang_power_clean','hang_power_clean_bk'],P2:['hang_power_clean','hang_power_clean_bk'],P3:['power_clean','hang_power_clean_bk'],P4:['hang_power_clean_bk','hang_power_clean'],P5:['hang_power_clean','hang_power_clean_bk']} },
    { k:'squat2', role:'main', prio:3, second:true, var:true, pool:{P1:['front_squat','ssb_squat','box_squat','high_bar_squat'],P2:['front_squat','ssb_squat','box_squat','high_bar_squat'],P3:['box_front_squat','front_squat','ssb_squat','box_squat','high_bar_squat'],P4:['speed_box_squat','front_squat','ssb_squat','box_squat','high_bar_squat']}, skip:['P5'] },   // P3 Teil-ROM (R6), P4 Speed Strength (R5)
    { k:'lunge2', role:'assistance', prio:3, pool:['high_step_up','lateral_lunge','reverse_lunge','walking_lunge'] },
    { k:'add', role:'assistance', prio:2, rot:false, pool:['copenhagen_plank'] } ] },
  D4:{ name:'Upper Power + Hand Fight', group:'upper', time:55, slots:[
    { k:'rot', role:'power', prio:2, pool:['mb_rotational_throw','landmine_rotation','mb_slam'] },
    { k:'expl', role:'power', prio:3, pool:['explosive_push_up','mb_slam','mb_chest_pass'], skip:['P5'] },
    { k:'press', role:'power', prio:1, rot:false, pool:{P1:['landmine_push_press','db_push_press_single_arm'],P2:['bb_push_press','db_push_press_single_arm'],P3:['bb_push_press','landmine_push_press'],P4:['landmine_push_press','db_push_press_single_arm'],P5:['landmine_push_press','db_push_press_single_arm']} },
    { k:'ohp', role:'main', prio:1, second:true, var:true, pool:{P1:['db_overhead_press','incline_bb_bench','landmine_press','close_grip_bench','floor_press','incline_db_press'],P2:['db_overhead_press','incline_bb_bench','landmine_press','close_grip_bench','floor_press','incline_db_press'],P3:['board_press','floor_press','db_overhead_press','incline_bb_bench','landmine_press','close_grip_bench','floor_press','incline_db_press'],P4:['speed_bench_band','db_overhead_press','incline_bb_bench','landmine_press','close_grip_bench','floor_press','incline_db_press'],P5:['db_overhead_press','landmine_press','incline_db_press']} },   // P3 Teil-ROM (R6), P4 Speed Strength (R5)
    { k:'pull2', role:'assistance', prio:3, pool:['inverted_row','chin_up','pull_up'] },
    { k:'olyPull', role:'power', prio:2, rot:false, pull:true, pool:{P2:['clean_pull','hang_high_pull'],P3:['high_pull','hang_high_pull'],P4:['hang_high_pull','high_pull']}, skip:['P1','P5'], grip:true },
    { k:'shrug', role:'assistance', prio:3, pool:['trap_bar_shrug','db_shrug'], grip:true, skip:['P2','P3','P4','P5'] },
    { k:'prehab', role:'optional', prio:3, pool:['db_lateral_raise','neck_plate_isometric','db_hammer_curl'] } ] }
};
function apWeekTypes(phaseId, start, weeks){
  if(phaseId==='IN'){ const g=apGames(); return Array.from({length:weeks},(_,w)=>{ const m=addDays(start,w*7); return g.some(d=>d>=m&&d<=addDays(m,6))?'M':'B'; }); }
  if(phaseId==='P5') return weeks>=2 ? Array(weeks-1).fill('V30').concat(['V50']) : ['V50'];
  if(weeks<=1) return ['H']; if(weeks===2) return ['A','H']; if(weeks===3) return ['E','A','H'];
  let xmas=-1; for(let w=0;w<weeks;w++){ const m=addDays(start,w*7); const y=m.slice(0,4); if(m<=y+'-12-24' && addDays(m,6)>=y+'-12-24') xmas=w; }
  if(xmas>0 && xmas<weeks-1){ const t=Array(weeks).fill('A'); t[0]='E'; t[xmas]='D'; t[weeks-1]='H'; for(let i=xmas+1;i<weeks-1;i++) t[i]='A2'; if(xmas>1) t[1]='A'; return t; }
  const t=['E','A']; while(t.length<weeks-1) t.push('A2'); t.push('DT'); return t;  // 4 Wochen: E, A, A2, Entlastung + Tests
}
function apUsedIn(block){ const s=new Set(); (block&&block.templates||[]).forEach(t=>t.slots.forEach(x=>s.add(x.candidates[0]))); return s; }
function apPick(spec, phaseId, prevUsed, taken){
  const pool=Array.isArray(spec.pool)?spec.pool:(spec.pool[phaseId]||[]);
  const ok=id=>{ const e=REF.exMap[id]; if(!e || (e.selection_penalty||0)>0 || /snatch/.test(id) || gmOff(id)) return false;   // keine Reißen-Varianten
    if(spec.main) return true;
    if(e.phases && !e.phases.includes(phaseId)) return false; if((e.equipment_check||[]).length) return false; return true; };
  const free=pool.filter(id=>ok(id) && !taken.has(id));
  let pick;
  if(spec.main) pick=free[0];
  else if(spec.var) pick=free.find(id=>!prevUsed.has(id)) || free[0];
  else if(spec.rot===false) pick=free[0];
  else pick=free.find(id=>!prevUsed.has(id)) || free[0];    // Rotation: nicht im direkt vorherigen Block
  if(!pick) return null;
  const alts=free.filter(id=>id!==pick).slice(0,1);
  return [pick].concat(alts);
}
function apSlotDose(spec, ex, P, wt, emph){
  const uni=!!ex.unilateral, S_=uni?'/S':''; const D=(wt==='D'||wt==='DT'); const pf=wt==='V30'?0.7:wt==='V50'?0.5:1;
  const fit=n=>Math.max(1, Math.round(n*pf));
  if(spec.main==='main'||spec.main==='hinge'){ const t=(spec.main==='main'?P.main:P.hinge)[wt==='DT'?'D':wt]; let sets=t[0]; if(emph && !D && wt[0]!=='V') sets=Math.min(6,sets+1); return { dose:[sets,String(t[1])], rpe:t[2] }; }
  if(spec.main==='pull'){ const t=P.pull[wt==='DT'?'D':wt]; return { dose:[t[0],t[1]] }; }
  const m=(ex.progression||[])[0];
  // Wiedereinstieg (P1): Einstiegswoche 1 Satz weniger bei Ergänzung/Power, Nordics nur wenige Wdh
  if(P===AP_PROFILE.P1 && wt==='E' && !spec.main){ const d=apSlotDose(spec, ex, P, 'A', emph); d.dose=[Math.max(2,d.dose[0]-1), d.dose[1]]; if(m==='reps_rom') d.dose[1]='3'; return d; }
  if(P===AP_PROFILE.P1 && m==='reps_rom') return { dose:[wt==='H'?3:2,'4'] };
  if(GM_SPEED.includes(ex.id)){ const G=GM('R5_speed_strength')||{}; const [a,b]=G.saetze||[8,12]; const s=Math.min(b, a+(wt==='A2'?1:wt==='H'?2:0));   // Speed Strength (R5): viele kurze, schnelle Sätze
    return { dose:[D?Math.max(4,Math.round(a/2)):fit(s), String(G.wdh||2)], rpe:'≤ 6' }; }
  if(spec.second){ const [s,r]=P.assist; const bar=(ex.progression||[]).includes('wave'); return { dose:[D?Math.max(1,s-1):fit(s), (bar?(P===AP_PROFILE.P2?'5':'4'):r)+S_], rpe:7, range:bar?null:P.assist[2] }; }
  if(ex.pattern==='jump_loaded'){ const [s,r]=P.jump; return { dose:[D?Math.max(1,s-1):fit(s), r], rpe:'≤ 6' }; }
  if(ex.pattern==='olympic' && spec.pull){ return { dose:[D?2:fit(P===AP_PROFILE.P2?4:3), P===AP_PROFILE.P2?'3':'2'], rpe:P===AP_PROFILE.P2?'7':P.powRpe }; }
  if(ex.pattern==='olympic'){ const [s,r]=P.oly; return { dose:[D?Math.max(2,s-2):fit(s), r+S_], rpe:P.powRpe }; }
  if(ex.pattern==='rotation'||ex.pattern==='throw'){ return { dose:[D?2:fit(3), (P===AP_PROFILE.P2?'4':'3')+(ex.pattern==='rotation'?'/S':S_)], rpe:m==='velocity'?'≤ 6':null }; }
  if(m==='velocity'){ return { dose:[D?2:fit(4), (P===AP_PROFILE.P2?'3':'2')+S_], rpe:P.powRpe }; }
  if(spec.role==='power' && ex.pattern!=='jump'){ return { dose:[D?2:fit(3), '4'+S_] }; }
  if(ex.pattern==='shrug'){ return { dose:[D?2:fit(3), '8–10'], rpe:7, range:[8,10] }; }
  if(ex.pattern==='jump'){ const [s,r]=P.jump; return { dose:[D?Math.max(1,s-1):fit(s), r+S_] }; }
  if(spec.role==='optional'||ex.role==='prehab'){ if(m==='time') return { dose:[2,'25 s'+S_] }; return { dose:[2,'10–15'+S_], range:[10,15] }; }
  if(m==='time') return { dose:[D?1:fit(2),'25 s'+S_] };
  if(m==='load_distance') return { dose:[D?2:fit(3),'25 m'+S_] };
  if(m==='load_time') return { dose:[D?2:fit(3),'30 s'] };
  if(m==='reps_rom'||m==='reps'||m==='reps_load'||m==='bodyweight_reps') return { dose:[D?2:fit(3), (ex.pattern==='horizontal_pull'||ex.pattern==='vertical_pull'?'8':'6')+S_] };
  const [s,r,rg]=P.assist; return { dose:[D?Math.max(1,s-1):fit(s), r+S_], rpe:7, range:rg };
}
/* Schwerpunkt: Hauptübung mit dem geringsten Fortschritt zum Ziel (Tests vor Blockbeginn) */
function apEmphasis(start){ if(typeof S==='undefined'||!S) return null;
  const lifts={ squat:['kniebeuge','squat'], bench:['bankdrücken','bench'], hinge:['kreuzheben','deadlift'] }; let best=null;
  activeGoals().filter(g=>g.unit==='kg' && g.target).forEach(g=>{
    const key=Object.keys(lifts).find(k=>lifts[k].some(w=>(g.name+' '+(g.testName||'')).toLowerCase().includes(w))); if(!key) return;
    const L=S.tests.filter(t=>t.name===g.testName && t.unit==='kg' && t.value!=null && t.date && t.date<start).sort((a,b)=>a.date<b.date?-1:1); if(!L.length) return;
    const p=goalVal(L[L.length-1])/g.target; if(!best||p<best.p) best={ key, p, name:g.name }; });
  return best;
}
/* ===== Einstieg für spätere Starter (Mehrbenutzer-Spezifikation 6.1) =====
   AOS bestimmt aus der Standortbestimmung im Onboarding eine Einstiegsstufe (der Athlet sieht nur das Ergebnis):
   3 = direkt in die laufende Teamphase · 2 = 1 Woche Einstieg · 1 = 2 Wochen Eingewöhnung. Die Einstiegswochen laufen parallel
   zum Teamkalender und ersetzen dort die ersten Wochen (Dosierung wie P1-Einstieg); danach ist der Athlet in derselben Phase und Woche wie alle.
   Nach der ersten Woche steuert AOS automatisch nach (Einstiegswoche nachsetzen bzw. Einstieg vorzeitig beenden). */
const ENTRY_NAME={ 1:'Eingewöhnung: 2 Wochen Einstieg', 2:'Kurzer Einstieg: 1 Woche', 3:'Direkt in die laufende Teamphase' };
/* Erste Woche auswerten: RPE der Hauptübungssätze gegenüber dem Ziel */
function entryWeek1(start){ if(typeof S==='undefined'||!S||todayISO()<addDays(start,7)) return null;
  const end=addDays(start,6); let n=0, high=0, tops=[];
  loggedSessions().filter(s=>s.planner && sessionDate(s)>=start && sessionDate(s)<=end).forEach(s=>s.log.exercises.forEach(e=>{
    const pe=(s.plan||[]).find(p=>p.id===e.planExId); if(!pe||!pe.planner||pe.planner.role!=='main'||typeof pe.rpeTarget!=='number') return;
    const ws=workSets(e).filter(x=>typeof x.rpe==='number'); if(!ws.length) return;
    ws.forEach(x=>{ n++; if(x.rpe>=pe.rpeTarget+1) high++; });
    const top=ws.filter(x=>x.kg!=null).reduce((a,b)=>(!a||b.kg>a.kg)?b:a, null); if(top) tops.push(top.rpe-pe.rpeTarget); }));
  if(!n) return null;
  return { n, highShare:high/n, allLow:tops.length>0 && tops.every(d=>d<=-1.5) }; }
function entryInfo(){ const e=typeof S!=='undefined'&&S&&S.profile&&S.profile.entry; if(!e || !e.start || !e.stage) return null;
  let weeks=e.stage===1?[0,1]:e.stage===2?[0]:[]; let adj='';
  const w1=entryWeek1(e.start);
  if(w1 && e.stage===3 && (w1.highShare>=0.5 || deloadSignals().length>=2)){ weeks=[1]; adj='Woche 1 war deutlich schwerer als geplant: AOS setzt eine Einstiegswoche nach und rechnet die Lasten aus deinen Sätzen neu.'; }
  else if(w1 && e.stage===1 && w1.allLow){ weeks=[0]; adj='Alle Top-Sets klar unter dem Ziel-RPE: Der Einstieg endet nach der ersten Woche.'; }
  return { start:e.start, stage:e.stage, weeks, test:(e.stage<3 && weeks.length)?weeks[weeks.length-1]:null, adj, end:weeks.length?addDays(e.start, weeks[weeks.length-1]*7+6):null }; }
function entryInfoActive(date){ const I=entryInfo(); return !!(I && I.end && date>=I.start && date<=I.end); }
/* Einstieg je Blockwoche: { wt } = eigene Einstiegsdosierung · { team } = Team-Entlastung/Testwoche zählt als Einstieg · { cap } = nur RPE-Grenze */
function entryWeeksIn(phase, types, weeks){ const I=entryInfo(); const out=Array(weeks).fill(null); if(!I) return out;
  for(let w=0; w<weeks; w++){ const k=Math.round(daysBetween(I.start, addDays(phase.start,w*7))/7); const i=I.weeks.indexOf(k); if(i<0) continue;
    const base={ k, i, n:I.weeks.length, test:k===I.test };
    if(phase.id==='P5'||phase.id==='IN'){ if(I.stage===1) out[w]=Object.assign(base,{ cap:7 }); continue; }   // Peak/Saison: keine Einstiegswoche, Stufe 1 RPE ≤ 7
    if(I.stage>=2 && (types[w]==='D'||types[w]==='DT')){ out[w]=Object.assign(base,{ team:true }); continue; }
    out[w]=Object.assign(base,{ wt:(i===0?'E':'A'), cap:I.stage===1?7:7.5 }); }
  return out; }
function apBuildBlock(phase, prev, prev2){
  const P=AP_PROFILE[phase.id]; if(!P || !REF.exMap) return null;
  const weeks=Math.max(1, Math.round((daysBetween(phase.start, phase.end)+1)/7));
  const types=apWeekTypes(phase.id, phase.start, weeks); const prevUsed=apUsedIn(prev); const taken=new Set(); const emph=(phase.id==='IN'||phase.id==='P1')?null:apEmphasis(phase.start);   // Wiedereinstieg und Saison: kein Zusatzsatz
  const EN=entryWeeksIn(phase, types, weeks);   // Einstieg für spätere Starter (M4.5)
  const C=apUseGroups(phase) ? tpContext() : null;   // Positionsgruppen (M3) oder bisherige Vorlagen
  if(C) C.uw=uwRule(phase);   // Übungswahl über Bewertung (21)
  const TPL=C ? tpTemplates(phase, C) : Object.entries(phase.id==='IN'?AP_SLOTS_IN:AP_SLOTS).map(([tid,T])=>({ tid, name:T.name, group:T.group, time:T.time, slots:T.slots }));
  const tids=TPL.map(t=>t.tid); const firstLower=(TPL.find(t=>t.group!=='upper')||TPL[0]||{}).tid;
  const prevCtx={ b1:prev, b2:prev2, used:prevUsed };
  const buildSlot=(tid, spec, id, c)=>{
    const ex=REF.exMap[c[0]]; const dose={}, rw={}; let rng=null, rpe=null;
    types.forEach((wt,w)=>{ const en=EN[w]; const ew=en&&en.wt;
      let d=spec.field ? (ex.role==='conditioning' ? tpCondDose(phase.id, wt) : tpFieldDose(phase.id, wt)) : ew ? apSlotDose(spec, ex, AP_PROFILE.P1, ew, null) : apSlotDose(spec, ex, P, wt, emph && ((emph.key==='squat'&&spec.k==='squat')||(emph.key==='bench'&&spec.k==='bench')||(emph.key==='hinge'&&spec.k==='hinge')));
      if(C && !spec.field) d=tpDose(d, spec, ex, C, ew?'P1':phase.id, ew||wt);
      if(en && en.cap && typeof d.rpe==='number') d.rpe=Math.min(d.rpe, en.cap);
      dose[w+1]=d.dose; if(typeof d.rpe==='number' && spec.main && spec.main!=='pull') rw[w+1]=d.rpe; else if(d.rpe!=null) rpe=String(d.rpe); if(d.range) rng=d.range; });
    const method = spec.field ? 'quality' : (spec.main==='main'||spec.main==='hinge') ? 'wave' : spec.main==='pull' ? 'bodyweight_reps' : spec.second ? ((ex.progression||[])[0]==='velocity' ? 'velocity' : (ex.progression||[]).includes('wave') ? 'rpe_linear' : 'double') : ((ex.progression||[])[0]||'quality');
    const sl={ id, role:spec.role, prio:spec.prio, method, candidates:c, dose, rest:spec.role==='main'?[150,180]:spec.role==='power'?[75,90]:[60,75] };
    if(spec.tp) sl.tp=spec.tp; if(spec.grp) sl.grp=spec.grp; if(spec.pflicht) sl.pflicht=true;
    if(C && C.uw){ const pw=spec.pflicht && C.req[c[0]] ? 'Pflichtübung der Positionsgruppe ('+C.req[c[0]]+'× pro Woche).' : ''; if(pw || c.why) sl.why=pw || c.why; }
    if(GM_SPEED.includes(c[0])){ const G=GM('R5_speed_strength')||{}; sl.rest=(G.pause_s||[45,60]).slice(); }
    // Top-Satz + Back-off (R2): Hauptübungen ab P2 in Aufbau-schwer-, Belastungs- und Testwochen
    const BO=gmUse('R2_topsatz_backoff'); if(BO && (spec.main==='main'||spec.main==='hinge') && PH_ORD.indexOf(phase.id)>=PH_ORD.indexOf(BO.ab_phase||'P2') && ['P2','P3','P4'].includes(phase.id)){
      const wts=(BO.wochen||['build_heavy','peak','peak_test']).map(k=>GM_BACKOFF_WT[k]).filter(Boolean); const bw={};
      types.forEach((wt,w)=>{ if(wts.includes(wt) && !(EN[w]&&EN[w].wt) && dose[w+1] && dose[w+1][0]>=2) bw[w+1]=true; }); if(Object.keys(bw).length) sl.backoff=bw; }
    if(Object.keys(rw).length) sl.rpe_wave=rw; if(rpe) sl.rpe=rpe; if(rng && method==='double') sl.range=rng; if(spec.grip) sl.grip=true;
    if(spec.k==='oly'||method==='velocity'||(ex.pattern==='olympic'&&C)) sl.note='Jede Wdh schnell und sauber. „Alle schnell?“ notieren.';
    if(spec.field && C) sl.note=tpSprintNote(C, phase.id);
    if(spec.field && ex.role==='conditioning'){ const R=apReq().rh; const b=R.belastung_s, pz=R.pause_s;
      sl.rest=[R.serienpause_s, R.serienpause_s]; sl.cond=Math.round((b[0]+b[1])/2+(pz[0]+pz[1])/2);
      sl.note='Spielrhythmus: Wdh = Sprints einer Serie. Je Sprint '+(R.meter_je_sprint||20)+' m Vollgas, dann auslaufen bis ca. '+b[0]+'–'+b[1]+' s (ein Spielzug); dazwischen '+pz[0]+'–'+pz[1]+' s gehen; Pause = zwischen den Serien.'; }
    if(ex.cue) sl.note=(sl.note?sl.note+' ':'')+ex.cue;
    return sl; };
  const templates=TPL.map(T=>{ const tid=T.tid;
    const slots=[];
    T.slots.forEach((spec,i)=>{ if((spec.skip||[]).includes(phase.id)) return;
      const c=(C&&spec.tp) ? tpPick(spec, phase.id, prevCtx, taken, C) : apPick(spec, phase.id, prevUsed, taken); if(!c) return; taken.add(c[0]);
      slots.push(buildSlot(tid, spec, tid+'-'+(i+1), c)); });
    return { id:tid, name:T.name, group:T.group, time_min:T.time, goal:P.goal, slots };
  });
  if(C && phase.id!=='IN') tpPflicht(templates, TPL, C, phase, buildSlot);
  // Finisher (R9): kurzer Abschluss mit Carry/Schlitten in der letzten Einheit der Woche, nur bei Restzeit (optional) und nicht an Feldtagen
  const FI=gmUse('R9_finisher'); const fT=templates[templates.length-1];
  if(FI && fT && ['P1','P2','P3','P4'].includes(phase.id)){ const used=new Set(templates.flatMap(t=>t.slots.map(x=>x.candidates[0])));
    const okF=id=>{ const e=REF.exMap[id]; return e && (!e.phases||e.phases.includes(phase.id)) && !(e.equipment_check||[]).length && !gmOff(id) && !(C&&C.excl.has(id)); };
    const pool=(FI.pool||[]).filter(okF); const pick=pool.find(id=>!used.has(id)) || pool[0];
    if(pick){ const sl=buildSlot(fT.id, { k:'finisher', role:'optional', prio:FI.prio||3 }, fT.id+'-F', [pick].concat(pool.filter(id=>id!==pick).slice(0,1)));
      const [d0,d1]=FI.durchgaenge||[2,3]; const SM=[].concat(FI.strecke_m||20);   // Strecke als Spanne (10–15 m): leichte Wochen unten, sonst oben
      types.forEach((wt,w)=>{ const easy=(wt==='D'||wt==='DT'||wt[0]==='V'); sl.dose[w+1]=[easy?d0:d1, (easy?SM[0]:SM[SM.length-1])+' m']; });
      sl.rest=[FI.pause_s||45, FI.pause_s||45]; sl.method='load_distance'; sl.finisher=true; if(C && C.uw) sl.why='Gelerntes Muster R9 (Finisher) in der letzten Einheit der Woche.';
      sl.note='Finisher: zügig, technisch sauber, nicht bis zur Erschöpfung.'+(REF.exMap[pick].cue?' '+REF.exMap[pick].cue:''); fT.slots.push(sl); } }
  // Standortbestimmung: Broad Jump in der Testwoche (erste Unterkörper-Einheit), wenn er nicht ohnehin geplant ist
  const testW=types.map((t,i)=>(t==='H'||t==='DT'||(EN[i]&&EN[i].test))?i+1:0).filter(Boolean);   // inkl. Eingangstests am Ende des Einstiegs
  templates.forEach(t=>{ const slots=t.slots; if(t.id===firstLower && testW.length && REF.exMap.broad_jump){
      const bj=slots.find(s=>s.candidates[0]==='broad_jump'); const miss=testW.filter(w=>!bj||!bj.dose[w]); if(!miss.length) return;
      if(bj) miss.forEach(w=>{ bj.dose[w]=[1,'3']; });
      else slots.unshift({ id:t.id+'-0', role:'power', prio:1, method:'quality', candidates:['broad_jump'], dose:Object.fromEntries(testW.map(w=>[w,[1,'3']])), rest:[60,90], note:'Standortbestimmung: 3 Versuche nach dem Aufwärmen, beste Weite notieren.' }); } });
  const ps=prev&&prev.week_schedule; const sched=phase.id==='IN' ? { TUE:'IN1', THU:'IN2' } : schedFromDays(tids);   // Trainingstage aus dem Profil
  const week_wave={}, week_notes={}, week_overrides={};
  types.forEach((t,w)=>{ const en=EN[w]; week_wave[w+1]=en&&en.wt ? 'Dein Einstieg '+(en.i+1)+'/'+en.n : AP_WAVE_LABEL[t]+(en&&en.team?' · zählt als dein Einstieg':''); });
  week_notes[1]=[P.goal+'. Hauptübungen fix, Rest wechselt.'];
  (P.notes||[]).forEach(n=>week_notes[1].push(n));
  if(emph) week_notes[1].push('Schwerpunkt: '+emph.name+' +1 Satz (erst '+Math.round(emph.p*100)+' % vom Ziel).');
  if(C){ week_notes[1].push('Positionsgruppe: '+C.label+(C.exp!=='fortgeschritten'?' · '+(EXP_LIST.find(e=>e[0]===C.exp)||['',''])[1]:'')+(C.clean?'':' · Umsetzen ersetzt durch Trap-Bar-Sprung/Speed Pull')+'.');
    if(phase.id!=='IN' && phase.id!=='P1' && phase.id!=='P2' && !templates.some(t=>t.slots.some(s=>s.tp==='field'))) week_notes[1].push('Sprints und Positionsarbeit über das Teamtraining (kein Feldtag im Profil).');
    C.notes.forEach(n=>week_notes[1].push(n)); }
  const EI=entryInfo(); EN.forEach((en,w)=>{ if(!en) return; const nn=(week_notes[w+1]=week_notes[w+1]||[]);
    if(en.wt) nn.push('Dein Einstieg ('+ENTRY_NAME[EI.stage]+'): weniger Sätze, RPE höchstens '+fmtNum(en.cap)+'. Danach trainierst du in derselben Phase und Woche wie das Team.');
    else if(en.team) nn.push('Team-Entlastung bzw. Testwoche: zählt als dein Einstieg.');
    else if(en.cap) nn.push('Einstieg in der '+(phase.id==='IN'?'Saison':'Peak-Phase')+': keine eigene Einstiegswoche, RPE höchstens '+fmtNum(en.cap)+'.');
    if(en.test) nn.push('Eingangstests: Top-Sets Kniebeuge, Bank, Trap Bar und Broad Jump gehen automatisch in den Verlauf.');
    if(en.i===en.n-1 && EI.adj) nn.push(EI.adj); });
  types.forEach((t,w)=>{ if(t==='D') week_overrides[w+1]={ note:'Entlastung: weniger Sätze, gleiche Last'+(addDays(phase.start,w*7).slice(5)<='12-31'&&addDays(phase.start,w*7).slice(5)>='12-18'?' · Feiertage: Tage frei setzen':'') };
    if(t==='H'||t==='DT') (week_notes[w+1]=week_notes[w+1]||[]).push('Standortbestimmung: Broad Jump (D1), Top-Sets Kniebeuge, Kreuzheben, Bank bis RPE '+fmtNum(P.cap)+', kein Maxtest. Ergebnisse gehen automatisch in den Verlauf.');
    const F7=gmUse('R7_feld_drills'); if((t==='H'||t==='DT') && F7 && ['P3','P4','P5'].includes(phase.id)) week_notes[w+1].push('Feldtests (mit Feldzugang, wenn das Team sie nicht macht): '+(F7.testwoche||[]).map(x=>x==='pro_agility'?'Pro Agility':x==='broad_jump'?'Broad Jump':x).join(', ')+' – gestoppt bzw. gemessen.'); });
  // Nicht verfügbare Tage (plan.json „unavailable“): Einheiten der Woche rücken in Reihenfolge auf die übrigen Trainingstage, was nicht passt, entfällt (kein Nachholen)
  const una=(REF.plan.unavailable||[]); const ORD=DAY_KEYS;
  if(phase.id!=='IN' && una.length) for(let w=1; w<=weeks; w++){ const mon=addDays(phase.start,(w-1)*7); const hit=ORD.filter((d,i)=>una.includes(addDays(mon,i))); if(!hit.length) continue;
    const order=ORD.filter(d=>sched[d]).map(d=>sched[d]); const free=ORD.filter(d=>sched[d] && !hit.includes(d)); const s2={}; free.forEach((d,i)=>{ s2[d]=order[i]; });
    const skipped=order.slice(free.length); const lbl=hit.map(d=>WD[(ORD.indexOf(d)+1)%7]).join('/');
    week_overrides[w]={ schedule:s2, skipped, wander:true, note:lbl+' nicht verfügbar'+(skipped.length?' · '+skipped.join(', ')+' entfällt':'')+(week_overrides[w]&&week_overrides[w].note?' · '+week_overrides[w].note:'') }; }
  // Spielwoche: letzte schwere Einheit mindestens 4 Tage vor dem Spiel (3.2.1), danach nur kurz und schnell
  const game=((REF.plan.season||{}).first_game||[])[0];
  if(phase.id==='P5' && game){ const lw=weeks; const mon=addDays(phase.start,(lw-1)*7);
    if(game>=mon && game<=addDays(mon,6)){ const order=DAY_KEYS; const s2={}; Object.entries(sched).forEach(([d,t])=>{ const dt=addDays(mon,order.indexOf(d)); if(daysBetween(dt,game)>=4) s2[d]=t; });
      const kept=Object.values(s2); week_overrides[lw]={ schedule:s2, skipped:tids.filter(t=>!kept.includes(t)), note:'Spielwoche: letzte Einheit spätestens 4 Tage vor dem Spiel, danach frei.' }; } }
  // Saison: Spielwochen 1 Einheit (Kraft) mindestens 4 Tage vor dem Spiel, spielfreie Wochen 2 Einheiten (2.3 In-Season)
  if(phase.id==='IN'){ const games=apGames(); const order=DAY_KEYS;
    for(let w=1; w<=weeks; w++){ const mon=addDays(phase.start,(w-1)*7); const g=games.find(d=>d>=mon && d<=addDays(mon,6));
      const prevG=games.filter(d=>d<mon).slice(-1)[0];
      if(g){ let day=addDays(g,-4); if(day<mon) day=null;
        if(day && prevG && daysBetween(prevG,day)<2) day=addDays(prevG,2)<=addDays(g,-4)?addDays(prevG,2):null;
        week_overrides[w]= day ? { schedule:{ [order[(weekdayOf(day)+6)%7]]:'IN1' }, skipped:['IN2'], note:'Spielwoche ('+WD[weekdayOf(g)]+' '+fmtDate(g).slice(0,6)+'): eine Kraft-Einheit mindestens 4 Tage vorher, danach frei.' }
                               : { schedule:{}, skipped:['IN1','IN2'], note:'Spielwoche: kein Gym (zu nah am Spiel).' };
        week_wave[w]='Spielwoche '+WD[weekdayOf(g)]+' '+fmtDate(g).slice(0,6); }
      else { week_wave[w]=AP_WAVE_LABEL.B; }
    } }
  const cap=C&&C.E ? P.cap+C.E.cap : P.cap; const kf=C?C.kf:1;
  return { id:'AUTO-'+phase.id, auto:true, name:'Block '+phase.id.slice(1)+' – '+P.name, phase:phase.id, start:phase.start, weeks, rpe_cap:[cap,cap], status:'automatisch',
    week_wave, test_weeks:testW, week_schedule:sched, week_overrides, session_order:tids, limits:{ contacts_per_session:P.contacts.map(x=>Math.round(x*kf)), sprint_m_per_session:[0,0] }, week_notes, start_loads:{}, templates,
    groups:C?C.label:null, warmup_min:(C&&C.warm)||undefined };
}
function apGames(){ const own=(typeof S!=='undefined'&&S ? (S.calendar||[]) : []).filter(e=>e.kind==='game'&&e.date).map(e=>e.date);
  const team=((typeof REF!=='undefined'&&REF.plan&&REF.plan.games)||[]).filter(e=>e&&e.date).map(e=>e.date);   // Teamkalender (team_season)
  return [...new Set(own.concat(team))].sort(); }
/* Saison-Phase (In-Season) direkt nach der letzten Phase bis zur Woche des letzten Spiels im Kalender (sonst 12 Wochen) */
function apInSeason(plan){
  plan.phases=plan.phases.filter(p=>!p.auto); if(plan.phases.some(p=>p.id==='IN')) return;
  const last=plan.phases.slice().sort((a,b)=>a.end<b.end?-1:1).slice(-1)[0]; if(!last) return;
  const start=addDays(last.end,1); const games=apGames().filter(d=>d>=start);
  let end = games.length ? addDays(mondayOf(games[games.length-1]),6) : addDays(start, 12*7-1);
  if(daysBetween(start,end)<27) end=addDays(start,27);
  plan.phases.push({ id:'IN', name:'In-Season', start, end, rpe_cap:[7.5,7.5], auto:true });
}
function apGenerate(plan){
  if(!plan || !plan.phases) return; plan.blocks=(plan.blocks||[]).filter(b=>!b.auto); apInSeason(plan);
  const phases=plan.phases.slice().sort((a,b)=>a.start<b.start?-1:1); let prev=null, prev2=null;
  phases.forEach(ph=>{ const own=plan.blocks.find(b=>b.phase===ph.id); if(own){ prev2=prev; prev=own; return; }
    const b=apBuildBlock(ph, prev, prev2); if(b){ plan.blocks.push(b); prev2=prev; prev=b; } });
  plan.blocks.sort((a,b)=>a.start<b.start?-1:1);
}

/* ===== AOS – Positionsgruppen (Trainingspfade) =====
   Die Gruppe bestimmt WAS trainiert wird und wie es dosiert wird, nicht WANN (Phasen, Wochenwelle, RPE-Grenzen bleiben gleich).
   - Vorlage aus der Zahl der Trainingstage (4: Unter-/Oberkörper im Wechsel, 3 und 2: Ganzkörper).
   - Übungswahl je Slot: Score = Σ Anteil × Relevanz der Gruppe − Abzug + Rangbonus aus der Liste der Hauptgruppe (Platz 1 +0,5, Platz 2 +0,25).
   - Positionsslots (Feld, Medizinball, Kontakt) teilweise aus der Liste der Nebengruppe; Pflichtübungen pro Woche; Ausschlüsse je Gruppe, Erfahrung und Umsetz-Technik.
   - Zahlen (Sätze-Delta der Hauptübungen, Kontaktfaktor, Wdh der Ergänzung) nach Anteil gemittelt.
   Profile ohne Umstellung (planEngine ≠ 'gruppen') planen weiter mit den bisherigen Vorlagen. */
/* TP-BEGIN (tools/tp-gen.py) */
const TP={ version:"2.3.0",
  slots:{"field":{"n":"Sprint / Positionsarbeit (Feld)","r":["field","conditioning"],"p":1,"m":[],"ph":["P3","P4","P5","IN"]},"jump":{"n":"Sprünge","r":["power"],"p":1,"m":["jump"]},"power_lower":{"n":"Power Unterkörper (beladen/olympisch)","r":["power"],"p":1,"m":["olympic","jump_loaded","hinge","sled"]},"throw":{"n":"Medizinball","r":["power"],"p":2,"m":["throw"]},"power_upper":{"n":"Power Oberkörper","r":["power"],"p":2,"m":["vertical_push","angled_push","horizontal_push"]},"main_squat":{"n":"Hauptübung Kniebeuge","r":["main"],"p":1,"m":["squat"]},"main_hinge":{"n":"Hauptübung Hüftstreckung","r":["main"],"p":1,"m":["hinge"]},"main_push":{"n":"Hauptübung Drücken horizontal","r":["main"],"p":1,"m":["horizontal_push"]},"main_pull":{"n":"Hauptübung Ziehen vertikal","r":["main","assistance"],"p":1,"m":["vertical_pull"]},"push_2":{"n":"Drücken ergänzend","r":["main","assistance"],"p":2,"m":["incline_push","vertical_push","angled_push","horizontal_push","vertical_push_down"]},"pull_2":{"n":"Rudern","r":["assistance"],"p":2,"m":["horizontal_pull"]},"single_leg":{"n":"Einbeinig kniebetont","r":["assistance"],"p":2,"m":["lunge","squat"]},"posterior":{"n":"Hintere Kette / Hamstrings","r":["assistance"],"p":2,"m":["hinge","knee_flexion"]},"lateral_adductor":{"n":"Seitlich / Adduktoren","r":["assistance","prehab"],"p":3,"m":["lunge","adductor"]},"trunk":{"n":"Rumpf","r":["assistance","power"],"p":3,"m":["anti_extension","anti_lateral","anti_rotation","rotation","carry"]},"carry_contact":{"n":"Kontakt / Griff / Nacken","r":["assistance","prehab"],"p":3,"m":["shrug","carry","neck","grip"]},"prehab_lower":{"n":"Prehab Unterkörper","r":["prehab","assistance"],"p":3,"m":["ankle","adductor","hip_flexion","hinge","knee_flexion"]},"prehab_upper":{"n":"Prehab Oberkörper","r":["prehab"],"p":3,"m":["scapular","shoulder_rotation","elbow_flexion","elbow_extension","shoulder_abduction"]}},
  vorlagen:{"4":[{"id":"D1","name":"Lower Force","half":"lower","slots":["field","jump","main_squat","single_leg","posterior","trunk","prehab_lower"]},{"id":"D2","name":"Upper Strength","half":"upper","slots":["throw","main_push","main_pull","push_2","pull_2","carry_contact","prehab_upper"]},{"id":"D3","name":"Lower Power","half":"lower","slots":["field","power_lower","main_hinge","single_leg","lateral_adductor","trunk","prehab_lower"]},{"id":"D4","name":"Upper Power","half":"upper","slots":["power_upper","throw","push_2","main_pull","pull_2","carry_contact","prehab_upper"]}],"3":[{"id":"G1","name":"Ganzkörper Kniebeuge","half":"full","slots":["field","jump","main_squat","main_push","pull_2","posterior","prehab_lower"]},{"id":"G2","name":"Ganzkörper Power","half":"full","slots":["throw","power_lower","main_pull","push_2","single_leg","carry_contact","prehab_upper"]},{"id":"G3","name":"Ganzkörper Hüfte","half":"full","slots":["field","power_upper","main_hinge","push_2","pull_2","lateral_adductor","trunk"]}],"2":[{"id":"G1","name":"Ganzkörper A","half":"full","slots":["field","jump","main_squat","main_push","main_pull","posterior","trunk","prehab_lower"]},{"id":"G2","name":"Ganzkörper B","half":"full","slots":["field","power_lower","main_hinge","push_2","pull_2","single_leg","carry_contact","prehab_upper"]}]},
  mod:{"einsteiger":{"x":["power_clean","clean_pull","high_pull","conventional_deadlift","depth_jump","bb_push_press","weighted_pull_up","pause_squat","ssb_good_morning"],"cap":-0.5,"minReps":3,"kf":0.7,"wd":2,"pref":{"main_squat":["goblet_squat","ssb_squat","high_bar_squat"],"main_hinge":["trap_bar_deadlift"],"main_push":["db_bench_press","bench_press"]}},"clean":{"ausgeschlossen":["hang_power_clean","hang_power_clean_bk","power_clean"],"ersatz":["trap_bar_jump","trap_bar_speed_pull","kb_swing"]},"schwer":{"kg":115,"kf":0.7,"x":["depth_jump","split_jump","single_leg_broad_jump"]},"gross":{"cm":193,"pref":{"main_hinge":["trap_bar_deadlift"],"main_squat":["ssb_squat","box_squat"]}},"verletzung":{"hamstring":{"p":[["nordic_hamstring",2]],"ab":{"flying_10m":"P4"},"h":"sprinten erst nach 2 Wochen beschwerdefreier Beschleunigung"},"leiste_adduktoren":{"p":[["copenhagen_plank",2]],"codAb":"P4"},"knie":{"x":["depth_jump"],"pref":{"main_squat":["box_squat","ssb_squat"]},"kf":0.8},"sprunggelenk":{"p":[["db_single_leg_calf_raise",2],["tibialis_raise",1]]},"schulter":{"p":[["band_external_rotation",2]],"x":["dips","bb_push_press"]},"ruecken":{"x":["conventional_deadlift","ssb_good_morning"],"pref":{"main_hinge":["trap_bar_deadlift"],"main_squat":["ssb_squat","belt_squat"]}},"nacken":{"h":"Nackentraining nur isometrisch und leicht, Steigerung 1,25 kg"}},"alter":{"30":{"kf":0.9,"warm":12},"35":{"kf":0.8,"warm":15}},"mobil":{"overhead":{"x":["db_overhead_press","bb_push_press"]},"ankle":{"pref":{"main_squat":["box_squat","ssb_squat"]},"p":[["tibialis_raise",2]]},"frontRack":{"x":["front_squat"]}},"gewicht":{"aufbauen":{"w":[8,12]},"reduzieren":{"sd":{"P2":-1,"P3":-1}}},"aussen":{"sd":-1}},
  gruppen:{
    OL:{"k":{"field":["three_point_start","sled_push","hand_fight_partner","accel_10_20m"],"jump":["box_jump","countermovement_jump","broad_jump","trap_bar_jump"],"power_lower":["hang_power_clean","hang_power_clean_bk","trap_bar_jump","trap_bar_speed_pull","clean_pull","sled_push","power_clean","kb_swing","speed_box_squat"],"throw":["mb_chest_pass","mb_split_stance_punch","mb_scoop_toss","mb_slam"],"power_upper":["bb_push_press","db_push_press_single_arm","landmine_push_press","explosive_push_up","speed_bench_band"],"main_squat":["high_bar_squat","ssb_squat","box_squat","pause_squat","front_squat","belt_squat"],"main_hinge":["trap_bar_deadlift","conventional_deadlift","romanian_deadlift"],"main_push":["bench_press","pause_bench","floor_press","db_bench_press"],"main_pull":["chin_up","pull_up","weighted_pull_up","inverted_row","lat_pulldown"],"push_2":["incline_bb_bench","close_grip_bench","incline_db_press","db_overhead_press","landmine_press","dips","board_press","floor_press","z_press"],"pull_2":["pendlay_row","db_row","chest_supported_db_row","seated_cable_row"],"single_leg":["reverse_lunge","high_step_up","bulgarian_split_squat","walking_lunge"],"posterior":["romanian_deadlift","back_extension_45","hip_thrust","ssb_good_morning","nordic_hamstring"],"lateral_adductor":["lateral_lunge","copenhagen_plank","adductor_machine"],"trunk":["suitcase_carry","dead_bug","pallof_press","side_plank","bb_rollout"],"carry_contact":["trap_bar_shrug","neck_plate_isometric","farmer_carry","db_shrug","kb_front_rack_carry","sled_drag_backward"],"prehab_lower":["back_extension_45","tibialis_raise","db_single_leg_calf_raise","copenhagen_plank"],"prehab_upper":["band_pull_apart","db_reverse_fly","face_pull","db_hammer_curl","db_triceps_extension"]},"sd":{"P1":0,"P2":1,"P3":1,"P4":0,"P5":0,"IN":0},"sf":null,"w":[6,10],"kf":0.7,"sprint":{"P3":"5–10 m aus 2/3-Punkt-Stand, Schlitten","P4":"Stance-Starts 5 m, Schlitten, Hand Fight, kurze Pass-Set-Folgen","P5":"wenige kurze Starts, volle Pausen","IN":"Erhalt über Teamtraining"},"p":[["neck_plate_isometric",1],["carry_contact",2],["back_extension_45",1]],"x":[["depth_jump","hauptgruppe"]],"sp":{"carry_contact":2,"trunk":2},"f":{"MAX-FORCE":3,"CONTACT-STRENGTH":3,"UPPER-FORCE":3,"TRUNK":3,"RFD":2,"ACCEL":2,"GRIP":2,"NECK":2,"COD":1,"MAX-VELOCITY":0}},
    DL:{"k":{"field":["de_get_off","three_point_start","hand_fight_partner","sled_push","accel_10_20m","pro_agility","l_drill","flying_10m"],"jump":["box_jump","broad_jump","countermovement_jump","lateral_bound","depth_jump","trap_bar_jump"],"power_lower":["hang_power_clean","hang_power_clean_bk","trap_bar_jump","trap_bar_speed_pull","power_clean","clean_pull","sled_push","kb_swing","speed_box_squat"],"throw":["mb_split_stance_punch","mb_chest_pass","mb_rotational_throw","mb_slam"],"power_upper":["db_push_press_single_arm","landmine_push_press","bb_push_press","explosive_push_up","speed_bench_band"],"main_squat":["high_bar_squat","ssb_squat","box_squat","front_squat","pause_squat","belt_squat"],"main_hinge":["trap_bar_deadlift","conventional_deadlift","romanian_deadlift"],"main_push":["bench_press","pause_bench","floor_press","db_bench_press"],"main_pull":["pull_up","weighted_pull_up","chin_up","lat_pulldown"],"push_2":["incline_bb_bench","landmine_press","incline_db_press","close_grip_bench","db_overhead_press","dips","board_press","floor_press","z_press","seesaw_press"],"pull_2":["db_row","pendlay_row","chest_supported_db_row","inverted_row"],"single_leg":["reverse_lunge","bulgarian_split_squat","high_step_up","walking_lunge","pause_bss"],"posterior":["romanian_deadlift","hip_thrust","db_single_leg_rdl","nordic_hamstring","back_extension_45"],"lateral_adductor":["lateral_lunge","copenhagen_plank","adductor_machine"],"trunk":["landmine_rotation","pallof_press","suitcase_carry","dead_bug","bb_rollout"],"carry_contact":["neck_plate_isometric","trap_bar_shrug","farmer_carry","db_shrug","plate_pinch","sled_drag_backward"],"prehab_lower":["copenhagen_plank","db_single_leg_calf_raise","tibialis_raise","back_extension_45"],"prehab_upper":["prone_ytw","band_pull_apart","db_reverse_fly","face_pull","db_hammer_curl"]},"sd":{"P1":0,"P2":1,"P3":0,"P4":0,"P5":0,"IN":0},"sf":null,"w":[5,8],"kf":0.85,"sprint":{"P3":"5–20 m aus 3-Punkt-Stand","P4":"Get-off mit Reaktion, Hand Fight, Verfolgung 10–20 m","P5":"kurz und schnell, volle Pausen","IN":"Erhalt über Teamtraining"},"p":[["neck_plate_isometric",2],["carry_contact",2]],"x":[],"sp":{"carry_contact":2},"f":{"MAX-FORCE":3,"RFD":3,"CONTACT-STRENGTH":3,"ACCEL":3,"HIP-POWER":3,"UPPER-FORCE":3,"NECK":2,"COD":2,"MAX-VELOCITY":1},"v":{"DE":{"kontakte_faktor":1.0,"hauptuebungen_saetze_delta":{"P2":0},"kandidaten_vorne":{"field":["de_get_off","accel_10_20m","pro_agility","three_point_start","l_drill","hand_fight_partner","flying_10m"],"jump":["broad_jump","lateral_bound","box_jump"],"lateral_adductor":["lateral_lunge","copenhagen_plank"]},"p":[["copenhagen_plank",1]],"f":{"COD":3,"MAX-VELOCITY":2}},"DT":{"kontakte_faktor":0.7,"hauptuebungen_saetze_delta":{"P3":1},"kandidaten_vorne":{"field":["three_point_start","hand_fight_partner","sled_push","de_get_off"],"jump":["box_jump","countermovement_jump"]},"x":["depth_jump"]},"NT":{"wie":"DT"}}},
    LB:{"k":{"field":["two_point_start","pro_agility","flying_10m","backpedal_turn","hand_fight_partner","accel_10_20m","repeated_sprint","falling_start","l_drill","box_drill"],"jump":["broad_jump","lateral_bound","box_jump","countermovement_jump","skater_hop","depth_jump"],"power_lower":["hang_power_clean","hang_power_clean_bk","trap_bar_jump","trap_bar_speed_pull","power_clean","high_pull","kb_swing","speed_box_squat"],"throw":["mb_split_stance_punch","mb_rotational_throw","mb_chest_pass","mb_scoop_toss"],"power_upper":["db_push_press_single_arm","landmine_push_press","explosive_push_up","bb_push_press","speed_bench_band"],"main_squat":["high_bar_squat","ssb_squat","front_squat","box_squat","pause_squat","belt_squat"],"main_hinge":["trap_bar_deadlift","conventional_deadlift","romanian_deadlift"],"main_push":["bench_press","db_bench_press","pause_bench","floor_press"],"main_pull":["pull_up","weighted_pull_up","chin_up","lat_pulldown"],"push_2":["incline_db_press","landmine_press","db_overhead_press","incline_bb_bench","weighted_push_up","board_press","floor_press","z_press","seesaw_press"],"pull_2":["db_row","pendlay_row","chest_supported_db_row","inverted_row"],"single_leg":["reverse_lunge","bulgarian_split_squat","high_step_up","lateral_lunge","pause_bss"],"posterior":["db_single_leg_rdl","nordic_hamstring","romanian_deadlift","hip_thrust","back_extension_45"],"lateral_adductor":["lateral_lunge","copenhagen_plank","adductor_machine"],"trunk":["landmine_rotation","pallof_press","suitcase_carry","dead_bug","hanging_knee_raise"],"carry_contact":["neck_plate_isometric","trap_bar_shrug","farmer_carry","db_shrug","sled_drag_backward"],"prehab_lower":["copenhagen_plank","db_single_leg_calf_raise","banded_hip_flexor_march","tibialis_raise"],"prehab_upper":["prone_ytw","band_pull_apart","db_reverse_fly","face_pull"]},"sd":{"P1":0,"P2":0,"P3":0,"P4":0,"P5":0,"IN":0},"sf":null,"w":[5,8],"kf":1.0,"sprint":{"P3":"10–20 m aus 2-Punkt-Stand, erste fliegende Sprints, erste Richtungswechsel","P4":"Reaktionsstarts, Pro Agility, Backpedal + Turn, fliegende Sprints (Höchstgeschwindigkeit), Block abwehren (Hand Fight), wiederholte Sprints","P5":"kurz und schnell","IN":"Erhalt über Teamtraining"},"p":[["neck_plate_isometric",2],["copenhagen_plank",1],["nordic_hamstring",2]],"x":[],"sp":{"posterior":1},"f":{"MAX-FORCE":3,"RFD":3,"CONTACT-STRENGTH":3,"ACCEL":3,"COD":3,"HIP-POWER":3,"LATERAL-POWER":2,"NECK":3,"MAX-VELOCITY":3,"TISSUE-CAPACITY":3}},
    TE:{"k":{"field":["two_point_start","three_point_start","release_drill","hand_fight_partner","accel_10_20m","flying_10m","sled_push","falling_start"],"jump":["broad_jump","box_jump","countermovement_jump","lateral_bound","split_jump","bounding"],"power_lower":["hang_power_clean","trap_bar_jump","hang_power_clean_bk","trap_bar_speed_pull","power_clean","high_pull","kb_swing","speed_box_squat"],"throw":["mb_split_stance_punch","mb_chest_pass","mb_scoop_toss","mb_rotational_throw"],"power_upper":["db_push_press_single_arm","landmine_push_press","explosive_push_up","bb_push_press","speed_bench_band"],"main_squat":["high_bar_squat","front_squat","ssb_squat","box_squat","pause_squat","belt_squat"],"main_hinge":["trap_bar_deadlift","romanian_deadlift","conventional_deadlift"],"main_push":["bench_press","db_bench_press","pause_bench","floor_press"],"main_pull":["pull_up","weighted_pull_up","chin_up","lat_pulldown"],"push_2":["incline_db_press","landmine_press","db_overhead_press","incline_bb_bench","board_press","floor_press","z_press","seesaw_press"],"pull_2":["db_row","pendlay_row","chest_supported_db_row","inverted_row"],"single_leg":["reverse_lunge","bulgarian_split_squat","high_step_up","walking_lunge","pause_bss"],"posterior":["nordic_hamstring","romanian_deadlift","db_single_leg_rdl","hip_thrust","back_extension_45"],"lateral_adductor":["copenhagen_plank","lateral_lunge","adductor_machine"],"trunk":["pallof_press","landmine_rotation","suitcase_carry","dead_bug"],"carry_contact":["neck_plate_isometric","plate_pinch","farmer_carry","trap_bar_shrug","towel_curl"],"prehab_lower":["db_single_leg_calf_raise","copenhagen_plank","banded_hip_flexor_march","tibialis_raise"],"prehab_upper":["band_pull_apart","prone_ytw","db_reverse_fly","db_hammer_curl"]},"sd":{"P1":0,"P2":0,"P3":0,"P4":0,"P5":0,"IN":0},"sf":null,"w":[5,8],"kf":0.9,"sprint":{"P3":"10–30 m, Starts aus 2/3-Punkt-Stand","P4":"Release + 10–20 m, fliegende Sprints (Seam), Hand Fight","P5":"kurz und schnell","IN":"Erhalt über Teamtraining"},"p":[["neck_plate_isometric",1],["nordic_hamstring",1],["plate_pinch",1]],"x":[],"sp":{},"f":{"MAX-FORCE":3,"CONTACT-STRENGTH":3,"ACCEL":3,"RFD":3,"MAX-VELOCITY":2,"COD":2,"GRIP":3,"NECK":2,"HIP-POWER":3},"v":{"FB":{"kontakte_faktor":0.9,"kandidaten_vorne":{"field":["three_point_start","sled_push","hand_fight_partner","accel_10_20m"]}}}},
    RB:{"k":{"field":["accel_10_20m","cut_45_90","flying_10m","two_point_start","pro_agility","repeated_sprint","falling_start","l_drill","box_drill"],"jump":["broad_jump","single_leg_broad_jump","lateral_bound","skater_hop","pogo_jumps","split_jump","box_jump","depth_jump","bounding","sl_triple_jump"],"power_lower":["hang_power_clean","trap_bar_jump","trap_bar_speed_pull","hang_power_clean_bk","kb_swing","high_pull","speed_box_squat"],"throw":["mb_scoop_toss","mb_rotational_throw","mb_slam","mb_chest_pass"],"power_upper":["landmine_push_press","db_push_press_single_arm","explosive_push_up","speed_bench_band"],"main_squat":["high_bar_squat","front_squat","ssb_squat","box_squat","pause_squat","goblet_squat"],"main_hinge":["trap_bar_deadlift","romanian_deadlift","conventional_deadlift"],"main_push":["bench_press","db_bench_press","floor_press","weighted_push_up"],"main_pull":["pull_up","weighted_pull_up","chin_up","inverted_row"],"push_2":["incline_db_press","landmine_press","db_overhead_press","weighted_push_up","z_press","seesaw_press"],"pull_2":["db_row","chest_supported_db_row","pendlay_row","inverted_row","trx_row"],"single_leg":["bulgarian_split_squat","reverse_lunge","high_step_up","lateral_lunge","pause_bss"],"posterior":["nordic_hamstring","db_single_leg_rdl","romanian_deadlift","hip_thrust","back_extension_45"],"lateral_adductor":["lateral_lunge","copenhagen_plank","adductor_machine"],"trunk":["pallof_press","landmine_rotation","side_plank","dead_bug","hanging_knee_raise"],"carry_contact":["neck_plate_isometric","plate_pinch","suitcase_carry","farmer_carry","trap_bar_shrug","towel_curl"],"prehab_lower":["db_single_leg_calf_raise","banded_hip_flexor_march","copenhagen_plank","tibialis_raise"],"prehab_upper":["band_pull_apart","prone_ytw","db_reverse_fly"]},"sd":{"P1":0,"P2":0,"P3":0,"P4":0,"P5":0,"IN":0},"sf":null,"w":[5,8],"kf":1.0,"sprint":{"P3":"10–30 m, erste fliegende Sprints","P4":"Cuts 45°/90°, Beschleunigung, Höchstgeschwindigkeit, wiederholte Sprints","P5":"kurz, schnell, volle Pausen","IN":"Erhalt über Teamtraining"},"p":[["nordic_hamstring",2],["copenhagen_plank",1],["db_single_leg_calf_raise",2],["banded_hip_flexor_march",1],["neck_plate_isometric",2]],"x":[],"sp":{"posterior":1,"carry_contact":2},"f":{"ACCEL":3,"COD":3,"LATERAL-POWER":3,"MAX-FORCE":3,"RELATIVE-STRENGTH":3,"TISSUE-CAPACITY":3,"RFD":3,"MAX-VELOCITY":2,"CONTACT-STRENGTH":3,"GRIP":2}},
    WR:{"k":{"field":["flying_10m","accel_10_20m","release_drill","cut_45_90","two_point_start","repeated_sprint","pro_agility","falling_start","l_drill","box_drill"],"jump":["box_jump","single_leg_broad_jump","pogo_jumps","countermovement_jump","broad_jump","lateral_bound","split_jump","depth_jump","bounding","sl_triple_jump"],"power_lower":["trap_bar_jump","hang_power_clean","kb_swing","trap_bar_speed_pull","high_pull","speed_box_squat"],"throw":["mb_scoop_toss","mb_rotational_throw","mb_slam"],"power_upper":["explosive_push_up","landmine_push_press","db_push_press_single_arm"],"main_squat":["front_squat","ssb_squat","high_bar_squat","box_squat","goblet_squat"],"main_hinge":["trap_bar_deadlift","romanian_deadlift"],"main_push":["db_bench_press","weighted_push_up","bench_press","floor_press"],"main_pull":["pull_up","chin_up","weighted_pull_up","inverted_row"],"push_2":["landmine_press","db_overhead_press","weighted_push_up","incline_db_press","seesaw_press"],"pull_2":["db_row","chest_supported_db_row","inverted_row","trx_row"],"single_leg":["high_step_up","bulgarian_split_squat","reverse_lunge","lateral_lunge","pause_bss"],"posterior":["nordic_hamstring","db_single_leg_rdl","hip_thrust","romanian_deadlift","back_extension_45"],"lateral_adductor":["copenhagen_plank","lateral_lunge","adductor_machine"],"trunk":["side_plank","pallof_press","dead_bug","hanging_knee_raise","landmine_rotation"],"carry_contact":["plate_pinch","farmer_hold","suitcase_carry","farmer_carry","towel_curl"],"prehab_lower":["db_single_leg_calf_raise","banded_hip_flexor_march","tibialis_raise","copenhagen_plank"],"prehab_upper":["band_pull_apart","prone_ytw","db_reverse_fly","band_external_rotation"]},"sd":{"P1":0,"P2":0,"P3":-1,"P4":-1,"P5":0,"IN":0},"sf":["main_squat","main_hinge"],"w":[5,8],"kf":1.0,"sprint":{"P3":"10–40 m, fliegende Sprints","P4":"Höchstgeschwindigkeit, Release, Routenbrüche (Cuts), wiederholte Sprints","P5":"kurz, schnell, volle Pausen","IN":"Erhalt über Teamtraining"},"p":[["nordic_hamstring",2],["db_single_leg_calf_raise",2],["banded_hip_flexor_march",2],["copenhagen_plank",1]],"x":[],"sp":{"posterior":1,"prehab_lower":2},"f":{"MAX-VELOCITY":3,"ACCEL":3,"COD":3,"VERTICAL-POWER":3,"RELATIVE-STRENGTH":3,"TISSUE-CAPACITY":3,"GRIP":3,"RFD":3,"MAX-FORCE":2,"CONTACT-STRENGTH":1}},
    DB:{"k":{"field":["backpedal_turn","press_jam_drill","flying_10m","cut_45_90","accel_10_20m","pro_agility","repeated_sprint","falling_start","l_drill","box_drill"],"jump":["lateral_bound","skater_hop","single_leg_broad_jump","pogo_jumps","broad_jump","box_jump","depth_jump","bounding","sl_triple_jump"],"power_lower":["trap_bar_jump","hang_power_clean","kb_swing","trap_bar_speed_pull","hang_power_clean_bk","speed_box_squat"],"throw":["mb_rotational_throw","mb_scoop_toss","mb_slam","mb_split_stance_punch"],"power_upper":["explosive_push_up","landmine_push_press","db_push_press_single_arm"],"main_squat":["front_squat","ssb_squat","high_bar_squat","box_squat","goblet_squat"],"main_hinge":["trap_bar_deadlift","romanian_deadlift"],"main_push":["db_bench_press","bench_press","weighted_push_up","floor_press"],"main_pull":["pull_up","weighted_pull_up","chin_up","inverted_row"],"push_2":["landmine_press","db_overhead_press","weighted_push_up","incline_db_press","seesaw_press"],"pull_2":["db_row","chest_supported_db_row","inverted_row","trx_row"],"single_leg":["lateral_lunge","bulgarian_split_squat","reverse_lunge","high_step_up","pause_bss"],"posterior":["nordic_hamstring","db_single_leg_rdl","hip_thrust","romanian_deadlift","back_extension_45"],"lateral_adductor":["copenhagen_plank","lateral_lunge","adductor_machine"],"trunk":["pallof_press","side_plank","landmine_rotation","dead_bug"],"carry_contact":["suitcase_carry","plate_pinch","neck_plate_isometric","farmer_carry"],"prehab_lower":["copenhagen_plank","db_single_leg_calf_raise","banded_hip_flexor_march","tibialis_raise"],"prehab_upper":["band_pull_apart","prone_ytw","db_reverse_fly","band_external_rotation"]},"sd":{"P1":0,"P2":0,"P3":-1,"P4":-1,"P5":0,"IN":0},"sf":["main_squat","main_hinge"],"w":[5,8],"kf":1.0,"sprint":{"P3":"10–40 m, Backpedal-Technik","P4":"Backpedal + Turn, Press/Jam, Cuts, Höchstgeschwindigkeit, wiederholte Sprints","P5":"kurz, schnell, volle Pausen","IN":"Erhalt über Teamtraining"},"p":[["nordic_hamstring",2],["copenhagen_plank",2],["db_single_leg_calf_raise",2],["banded_hip_flexor_march",1]],"x":[],"sp":{"lateral_adductor":2,"posterior":1},"f":{"COD":3,"LATERAL-POWER":3,"MAX-VELOCITY":3,"ACCEL":3,"TISSUE-CAPACITY":3,"ADDUCTOR":3,"RELATIVE-STRENGTH":3,"RFD":3,"MAX-FORCE":2,"CONTACT-STRENGTH":1},"v":{"S":{"kontakte_faktor":1.0,"kandidaten_vorne":{"throw":["mb_split_stance_punch","mb_rotational_throw"]},"p":[["neck_plate_isometric",1]]},"CB":{"kandidaten_vorne":{"field":["backpedal_turn","press_jam_drill","flying_10m"]}}}},
    QB:{"k":{"field":["drop_back_start","accel_10_20m","pro_agility","two_point_start","falling_start"],"jump":["broad_jump","box_jump","countermovement_jump","lateral_bound","skater_hop"],"power_lower":["trap_bar_jump","trap_bar_speed_pull","kb_swing","hang_power_clean"],"throw":["mb_rotational_throw","mb_scoop_toss"],"power_upper":["landmine_push_press","explosive_push_up"],"main_squat":["ssb_squat","front_squat","high_bar_squat","box_squat","goblet_squat"],"main_hinge":["trap_bar_deadlift","romanian_deadlift"],"main_push":["db_bench_press","weighted_push_up","floor_press"],"main_pull":["chin_up","pull_up","inverted_row","lat_pulldown"],"push_2":["landmine_press","weighted_push_up","incline_db_press"],"pull_2":["chest_supported_db_row","db_row","inverted_row","seated_cable_row","trx_row"],"single_leg":["reverse_lunge","bulgarian_split_squat","high_step_up","lateral_lunge"],"posterior":["db_single_leg_rdl","nordic_hamstring","romanian_deadlift","hip_thrust"],"lateral_adductor":["lateral_lunge","copenhagen_plank"],"trunk":["landmine_rotation","pallof_press","side_plank","dead_bug","suitcase_carry"],"carry_contact":["suitcase_carry","farmer_carry"],"prehab_lower":["db_single_leg_calf_raise","tibialis_raise","banded_hip_flexor_march"],"prehab_upper":["band_external_rotation","prone_ytw","band_pull_apart","db_reverse_fly","db_hammer_curl","face_pull"]},"sd":{"P1":0,"P2":0,"P3":-1,"P4":-1,"P5":-1,"IN":-1},"sf":["main_squat","main_hinge"],"w":[6,10],"kf":0.8,"sprint":{"P3":"5–20 m, Drop-Back-Starts","P4":"Drop-Back + Scramble, Richtungswechsel","P5":"kurz, frisch","IN":"Erhalt über Teamtraining"},"p":[["band_external_rotation",3],["throw",2]],"x":[["bb_push_press","immer"],["db_overhead_press","immer"],["db_push_press_single_arm","immer"],["shoulder_press_machine","immer"],["dips","immer"]],"sp":{"prehab_upper":1,"trunk":2},"f":{"ROTATIONAL-POWER":3,"TRUNK":3,"SCAPULA":3,"ACCEL":2,"COD":2,"UNILATERAL-FORCE":2,"MAX-FORCE":2,"CONTACT-STRENGTH":0}}
  } };
/* TP-END */
const INJ_NAME={ hamstring:'Hamstring', leiste_adduktoren:'Leiste/Adduktoren', knie:'Knie', sprunggelenk:'Sprunggelenk', schulter:'Schulter', ruecken:'Rücken', nacken:'Nacken' };
const EXP_LIST=[['einsteiger','Einsteiger'],['fortgeschritten','Fortgeschritten'],['erfahren','Erfahren']];
const TP_VARIANT={ DE:'DE', DT:'DT', NT:'DT', CB:'CB', S:'S', FB:'FB' };
const TP_SPEC={ main_squat:{ k:'squat', role:'main', main:'main' }, main_push:{ k:'bench', role:'main', main:'main' }, main_hinge:{ k:'hinge', role:'main', main:'hinge' },
  main_pull:{ k:'pull', role:'main', main:'pull' }, push_2:{ k:'push2', role:'main', second:true, var:true }, field:{ k:'field', role:'power', field:true },
  jump:{ role:'power' }, power_lower:{ role:'power' }, throw:{ role:'power' }, power_upper:{ role:'power' },
  single_leg:{ role:'assistance' }, posterior:{ role:'assistance' }, pull_2:{ role:'assistance' }, lateral_adductor:{ role:'assistance' }, trunk:{ role:'assistance' },
  carry_contact:{ role:'assistance', grip:true }, prehab_lower:{ role:'optional' }, prehab_upper:{ role:'optional' } };
/* Saison: bisherige Kurz-Einheiten, Übungen aber nach Gruppe */
const TP_IN_MAP={ jumpH:'jump', squat:'main_squat', bench:'main_push', hinge:'main_hinge', pull:'main_pull', ham:'posterior', oly:'power_lower', lateral:'jump', press:'power_upper', row:'pull_2', add:'lateral_adductor', prehab:'carry_contact' };
const TP_POS_SLOTS=['field','throw','carry_contact'];
function apUseGroups(phase){ const p=typeof S!=='undefined'&&S&&S.profile; return !!(p && p.planEngine==='gruppen' && phase.start>=(p.planEngineSince||'')); }
function tpGroupVar(g, code){ const V=(TP.gruppen[g]||{}).v||{}; let v=V[TP_VARIANT[code]]; if(v&&v.wie) v=V[v.wie]; return v||null; }
/* Kontext des Athleten: Gruppen mit Anteil, Varianten, Ausschlüsse, Pflicht, gemittelte Zahlen */
function tpContext(){
  const pm=posMix(); const p=S.profile||{}; const exp=p.experience||'fortgeschritten'; const E=exp==='einsteiger'?TP.mod.einsteiger:null;
  const pos=pm.length ? pm.map(x=>({ code:x.code, group:x.group, share:x.share, v:tpGroupVar(x.group,x.code) }))
                      : Object.keys(TP.gruppen).map(g=>({ code:null, group:g, share:100/Object.keys(TP.gruppen).length, v:null }));
  const gm={}; pos.forEach(x=>{ (gm[x.group]=gm[x.group]||{ id:x.group, share:0, pos:[] }).share+=x.share; gm[x.group].pos.push(x); });
  const groups=Object.values(gm).sort((a,b)=>b.share-a.share); const main=pm.length?groups[0]:null;
  groups.forEach(g=>{ g.v=g.pos.slice().sort((a,b)=>b.share-a.share)[0].v; });   // Variante mit dem größten Anteil zieht Kandidaten nach vorn
  const sum=f=>pos.reduce((a,x)=>a+x.share*f(x),0)/100;
  let kf=sum(x=>(x.v&&x.v.kontakte_faktor!=null)?x.v.kontakte_faktor:TP.gruppen[x.group].kf); if(E) kf*=E.kf;
  const bw=bwNow(); const heavy=bw!=null && bw>=TP.mod.schwer.kg; if(heavy) kf*=TP.mod.schwer.kf;
  const age=p.birthYear ? new Date().getFullYear()-p.birthYear : null; const A=age>=35?TP.mod.alter['35']:age>=30?TP.mod.alter['30']:null; if(A) kf*=A.kf;
  const inj=(p.injuries||[]).map(k=>[k,TP.mod.verletzung[k]]).filter(x=>x[1]); inj.forEach(([,v])=>{ if(v.kf) kf*=v.kf; });
  kf=Math.max(0.5, Math.min(1, kf));
  // bevorzugte Hauptübungen (Einsteiger, Verletzungen, Mobilität, Größe) – erste Quelle zuerst
  const pref={}, psrc={}; const addPref=(o,src)=>Object.entries(o||{}).forEach(([t,l])=>{ l.forEach(id=>{ if(src && !psrc[t+'|'+id]) psrc[t+'|'+id]=src; }); pref[t]=(pref[t]||[]).concat(l.filter(id=>!(pref[t]||[]).includes(id))); });
  if(E) addPref(E.pref,'Einsteiger'); inj.forEach(([k,v])=>addPref(v.pref,'Verletzung '+INJ_NAME[k])); const mob=p.mobility||{}; if(mob.ankle===false) addPref(TP.mod.mobil.ankle.pref,'Mobilitäts-Check');
  if(p.heightCm>=TP.mod.gross.cm) addPref(TP.mod.gross.pref,'Körpergröße');
  const RPF=refProfilePrefs(); if(RPF) addPref(RPF.pref,'Sprint-/Sprungprofil');   // Sprint-/Sprungprofil (19): nur Reihenfolge, nie Last oder Umfang
  // Vorlieben aus dem eigenen Trainingssystem (6.4): nur Übungen, die ohnehin Kandidat des Slots sind; Stufe „mittel“ nur Hauptübungen
  const prefR=JSON.parse(JSON.stringify(pref)); let wish={};   // Übungswahl über Bewertung (Sessionplaner 21): Regel-Vorrang ohne eigene Vorlieben, Vorlieben nur bei Gleichstand
  const ip=Array.isArray(p.exPrefs)?p.exPrefs:[]; if(ip.length && p.imported && p.imported.level!=='schwach'){ const io={}; wish=io;
    groups.forEach(g=>Object.keys(TP.gruppen[g.id].k||{}).forEach(ty=>{ if(p.imported.level==='mittel' && !/^main_/.test(ty)) return; const l=tpList(g,ty); ip.forEach(id=>{ if(l.includes(id) && !(io[ty]=io[ty]||[]).includes(id)) io[ty].push(id); }); }));
    addPref(io); }
  const phaseAb={}; const codAb=inj.map(([,v])=>v.codAb).filter(Boolean).sort().slice(-1)[0]||null;   // Übung/Muster erst ab Phase
  inj.forEach(([,v])=>Object.assign(phaseAb, v.ab||{})); if(age>=35) phaseAb.depth_jump='P4';
  const gz=TP.mod.gewicht[p.weightGoal]||{}; const assistDelta=ph=>((gz.sd||{})[ph]||0)+(p.extLoad?TP.mod.aussen.sd:0);
  const w=[0,1].map(i=>Math.round(sum(x=>TP.gruppen[x.group].w[i])));
  const excl=new Set(); const why={};
  groups.forEach(g=>{ (TP.gruppen[g.id].x||[]).forEach(([id,when])=>{ if(when==='immer' || g===main){ excl.add(id); why[id]=GROUP_NAME[g.id]; } });
    g.pos.forEach(x=>((x.v&&x.v.x)||[]).forEach(id=>{ excl.add(id); why[id]=x.code; })); });
  if(E) E.x.forEach(id=>{ excl.add(id); why[id]='Einsteiger'; });
  if(heavy) TP.mod.schwer.x.forEach(id=>{ excl.add(id); why[id]='hohes Körpergewicht'; });
  if(age>=35 && exp!=='erfahren'){ excl.add('depth_jump'); why.depth_jump='ab 35 nur für Erfahrene'; }
  inj.forEach(([k,v])=>(v.x||[]).forEach(id=>{ excl.add(id); why[id]='Verletzung '+INJ_NAME[k]; }));
  ['overhead','frontRack'].forEach(k=>{ if(mob[k]===false) TP.mod.mobil[k].x.forEach(id=>{ excl.add(id); why[id]='Mobilitäts-Check'; }); });
  if(p.cleanSafe===false) TP.mod.clean.ausgeschlossen.forEach(id=>{ excl.add(id); why[id]='Umsetzen noch nicht technisch sicher'; });
  // Pflicht pro Woche: Hauptgruppe voll, Nebengruppe ab 30 % mit halber Häufigkeit (aufgerundet); gleiche Übung zählt einmal (höhere Häufigkeit)
  const req={}; const add=(id,n)=>{ req[id]=Math.max(req[id]||0, n); };
  groups.forEach(g=>{ const full=g===main||!main; if(!full && g.share<30) return; const f=n=>full?n:Math.ceil(n/2);
    (TP.gruppen[g.id].p||[]).forEach(([id,n])=>add(id,f(n)));
    g.pos.forEach(x=>{ if(!x.v||!x.v.p) return; if(x.share<30 && !(g===main && x===g.pos[0])) return; x.v.p.forEach(([id,n])=>add(id, x===((main||{}).pos||[])[0]?n:Math.ceil(n/2))); }); });
  inj.forEach(([,v])=>(v.p||[]).forEach(([id,n])=>add(id,n))); if(mob.ankle===false) TP.mod.mobil.ankle.p.forEach(([id,n])=>add(id,n));
  const setsDelta=(type,ph)=>{ const ap=x=>{ const sf=TP.gruppen[x.group].sf; return !sf || sf.includes(type); };
    const val=x=>{ if(!ap(x)) return 0; const vd=x.v&&x.v.hauptuebungen_saetze_delta; return (vd&&vd[ph]!=null)?vd[ph]:(TP.gruppen[x.group].sd[ph]||0); };
    const v=sum(val); const fl=Math.floor(v); if(Math.abs(v-fl-0.5)<1e-9){ const mv=main?val(main.pos[0]):0; return mv>v?fl+1:fl; } return Math.round(v); };
  const label=pm.length ? groups.map(g=>g.id+(groups.length>1?' '+Math.round(g.share)+' %':'')).join(' / ') : 'ohne Position (alle Gruppen gleich)';
  const warm=A?A.warm:null; const notes=inj.map(([k,v])=>v.h?INJ_NAME[k]+': '+v.h:null).filter(Boolean).concat(RPF?RPF.txt:[]);
  return { groups, main, pos, exp, E, kf, w:gz.w||w, excl, why, req, setsDelta, label, clean:p.cleanSafe!==false, heavy, pref, prefR, psrc, wish, uw:null, phaseAb, codAb, assistDelta, warm, age, inj:inj.map(x=>x[0]), notes };
}
function tpRel(e, g){ const r=(e&&e.position_relevance)||{}; return r[g]!=null ? r[g] : 2; }
function tpList(g, type){ const G=TP.gruppen[g.id]; const base=(G.k[type]||[]).slice(); const front=(g.v&&g.v.kandidaten_vorne&&g.v.kandidaten_vorne[type])||[];
  return front.concat(base.filter(id=>!front.includes(id))); }
/* Rangliste der Kandidaten eines Slots (ohne Filter) */
function tpRank(C, type, only, phaseId){
  const groups=only ? [Object.assign({}, only, { share:100 })] : C.groups; const main=only ? groups[0] : C.main;
  const lists=groups.map(g=>tpList(g,type)); const ids=[...new Set(lists.flat())]; const ml=main?tpList(main,type):[];
  if(C.uw && phaseId) return uwRank(C, type, groups, ids, ml, phaseId);
  const pref=C.pref[type]||[];
  const sc=id=>{ const e=REF.exMap[id]; if(!e) return -99; let s=groups.reduce((a,g)=>a+g.share/100*tpRel(e,g.id),0)-(e.selection_penalty||0);
    const i=ml.indexOf(id); if(i===0) s+=0.5; else if(i===1) s+=0.25; const j=pref.indexOf(id); if(j>=0) s+=2-0.25*j; return s; };
  const ord=id=>{ const i=ml.indexOf(id); return i<0?99:i; };
  return ids.filter(id=>REF.exMap[id]).map(id=>({ id, s:sc(id), o:ord(id), a:ids.indexOf(id) })).sort((x,y)=>y.s-x.s || x.o-y.o || x.a-y.a).map(x=>x.id);
}
/* ===== Übungswahl über Bewertung (Sessionplaner 21, Roadmap M3.14) =====
   Je Kandidat: Relevanz der Gruppe (position_relevance) + Übertragswert auf die gewichteten Fähigkeiten der Gruppe
   (AOS_Trainingspfade → schwerpunkte, Mischung nach Anteil) × Phasenschwerpunkt − Abzüge (Maschine, Ermüdung in Peak/Saison/Einsteiger)
   + Vorrang aus Regeln (Pflicht, Einsteiger, Verletzung, Mobilität, Größe, Sprint-/Sprungprofil) + Rangbonus der Kandidatenliste (+0,5/+0,25).
   Eigene Vorlieben entscheiden nur bei Gleichstand, danach die Listenreihenfolge. Ausschlüsse, Phasen, Rotation, Pflicht und feste Grenzen bleiben unverändert.
   Parameter: plan.json → rules.uebungswahl; ohne die Regel plant die Engine wie bisher. Laufende Blöcke mit Protokollen vor „ab“ bleiben unverändert. */
const UW_NAME={ 'ACCEL':'Beschleunigung', 'MAX-VELOCITY':'Höchstgeschwindigkeit', 'COD':'Richtungswechsel', 'LATERAL-POWER':'seitliche Explosivkraft', 'VERTICAL-POWER':'Sprungkraft vertikal',
  'HORIZONTAL-POWER':'Sprungkraft horizontal', 'HIP-POWER':'Hüftstreckung explosiv', 'RFD':'Explosivkraft', 'MAX-FORCE':'Maximalkraft', 'RELATIVE-STRENGTH':'Kraft im Verhältnis zum Körpergewicht',
  'UPPER-FORCE':'Oberkörperkraft', 'CONTACT-STRENGTH':'Kontaktkraft', 'TISSUE-CAPACITY':'Belastbarkeit von Sehnen und Muskeln', 'TRUNK':'Rumpfstabilität', 'GRIP':'Griffkraft', 'NECK':'Nacken',
  'UPPER-BACK':'oberer Rücken', 'SCAPULA':'Schulterblatt', 'UNILATERAL-FORCE':'einbeinige Kraft', 'FORCE-TRANSFER':'Kraftübertragung', 'ARM-EXTENSION':'Armstreckung', 'ADDUCTOR':'Adduktoren',
  'ROTATIONAL-POWER':'Rotationskraft', 'STARTING-STRENGTH':'Startkraft', 'REPEAT-SPRINT':'wiederholte Sprints', 'POSTERIOR-CHAIN':'hintere Kette', 'HIP-FLEXOR':'Hüftbeuger', 'KNEE-RESILIENCE':'Kniebelastbarkeit' };
function uwRule(phase){ const r=(typeof REF!=='undefined' && REF.plan && REF.plan.rules && REF.plan.rules.uebungswahl) || null; if(!r || r.aktiv===false) return null;
  const ab=r.ab||''; if(phase.start>=ab) return r;
  const done=typeof S!=='undefined' && S && S.sessions && loggedSessions().some(s=>{ const d=sessionDate(s); return d && d>=phase.start && d<=phase.end && d<ab; });
  return done ? null : r; }   // schon trainierter Block: Übungen nicht mitten im Block tauschen
function uwCaps(g){ const f=Object.assign({}, (TP.gruppen[g.id]||{}).f||{}); const z=(g.v&&g.v.f)||{}; Object.keys(z).forEach(k=>{ f[k]=Math.max(f[k]||0, z[k]); }); return f; }
/* Übertragswert: gewichteter Mittelwert über die Fähigkeiten der Übung in der Reihenfolge der Datenbank (erste = Hauptwirkung 1, zweite 0,5, weitere 0,25),
   Hauptwirkung immer (ohne Gewicht der Gruppe neutral 1), Nebenwirkungen nur, wenn die Gruppe sie gewichtet; je Fähigkeit Gewicht × Phasenfaktor. Mittelwert statt Summe, damit viele Nebenwirkungen nicht mehr zählen als eine klare Hauptwirkung */
function uwTransfer(C, e, phaseId, groups){ const R=C.uw, PF=(R.phasen||{})[phaseId]||{}; const base=R.ohne_schwerpunkt!=null?R.ohne_schwerpunkt:1; const k=R.rang_gewichte||[1,0.5,0.25];
  let t=0; const parts={}; const caps=e.capabilities||[];
  groups.forEach(g=>{ const f=uwCaps(g); let sw=0, sv=0;
    caps.forEach((c,i)=>{ if(f[c]==null && i>0) return;   // Hauptwirkung zählt immer (ohne Gewicht der Gruppe neutral), Nebenwirkungen nur, wenn die Gruppe sie gewichtet
      const wi=k[Math.min(i,k.length-1)], v=(f[c]!=null?f[c]:base)*(PF[c]||1); sw+=wi; sv+=wi*v; parts[c]=(parts[c]||0)+g.share/100*wi*v; });
    t+=g.share/100*(sw?sv/sw:0); });
  return { t:t/(R.norm||1.5), parts }; }
/* Stamm-Slot einer Übung: Slot-Art, in deren Kandidatenliste der Hauptgruppe sie am weitesten vorn steht */
function uwHome(C, id){ const g=C.main||C.groups[0]; if(!g) return null; let best=null, bi=99; Object.keys(TP.slots).forEach(ty=>{ const i=tpList(g,ty).indexOf(id); if(i>=0 && i<bi){ bi=i; best=ty; } }); return best; }
function uwScore(C, id, type, groups, phaseId){ const e=REF.exMap[id]; if(!e) return null; const R=C.uw;
  const rel=groups.reduce((a,g)=>a+g.share/100*tpRel(e,g.id),0); const T=uwTransfer(C, e, phaseId, groups);
  const fr=R.frische||{}; let fat=0; if(e.fatigue==='H' && e.role!=='field' && e.role!=='conditioning'){ if((fr.phasen||[]).includes(phaseId)) fat+=fr.abzug_H||0; if(C.E) fat+=R.einsteiger_abzug_H||0; }
  const pr=C.prefR[type]||[]; const j=pr.indexOf(id); const rule=(j>=0 ? 2-0.25*j : 0)+(C.req[id] && uwHome(C,id)===type ? (R.pflicht_vorrang!=null?R.pflicht_vorrang:2) : 0);   // Pflichtübung füllt zuerst ihren Stamm-Slot statt angehängt zu werden
  const s=rel+(R.gewicht_uebertrag!=null?R.gewicht_uebertrag:1)*T.t-(e.selection_penalty||0)-fat+rule;
  return { s:Math.round(s*1000)/1000, rel, T, fat, rule, src:j>=0?C.psrc[type+'|'+id]:null }; }
function uwRank(C, type, groups, ids, ml, phaseId){ const wi=C.wish[type]||[]; const rb=id=>{ const i=ml.indexOf(id); return i===0?0.5:i===1?0.25:0; };   // Rangbonus der Kandidatenliste (Trainingspfade-Mischregel) bleibt
  return ids.filter(id=>REF.exMap[id]).map(id=>({ id, s:Math.round((uwScore(C,id,type,groups,phaseId).s+rb(id))*1000)/1000, w:wi.indexOf(id)<0?99:wi.indexOf(id), o:ml.indexOf(id)<0?99:ml.indexOf(id), a:ids.indexOf(id) }))
    .sort((x,y)=>y.s-x.s || x.w-y.w || x.o-y.o || x.a-y.a).map(x=>x.id); }
/* Begründung der Wahl in Alltagssprache (Spezifikation 21.4) */
function uwWhy(C, id, type, groups, phaseId, rank){ const sc=uwScore(C, id, type, groups, phaseId); if(!sc) return '';
  const PF=(C.uw.phasen||{})[phaseId]||{}; const top=Object.entries(sc.T.parts).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([c])=>c);
  const lab=groups.length>1 ? groups.map(g=>g.id+' '+Math.round(g.share)+' %').join(' / ') : groups[0].id;
  const caps=(REF.exMap[id].capabilities||[]); const anyW=groups.some(g=>{ const f=uwCaps(g); return caps.some(c=>f[c]!=null); });
  let t='Gewählt für '+lab+': trainiert '+top.map(c=>UW_NAME[c]||c).join(' und ');
  const ph=top.filter(c=>(PF[c]||1)>1); if(ph.length) t+=' (Schwerpunkt der Phase '+phaseId+')';
  if(!anyW) t+=' (Ausgleich, kein Schwerpunkt der Gruppe)';
  if(C.req[id]) t+='; Pflichtübung der Gruppe ('+C.req[id]+'× pro Woche)';
  if(sc.src) t+='; bevorzugt wegen '+sc.src; else if((C.wish[type]||[]).includes(id)){ const ml=C.main?tpList(groups.length>1?C.main:groups[0],type):[]; const tot=x=>{ const i=ml.indexOf(x); return Math.round((uwScore(C,x,type,groups,phaseId).s+(i===0?0.5:i===1?0.25:0))*1000)/1000; };
    if((rank||[]).some(x=>x!==id && tot(x)===tot(id))) t+='; bei Gleichstand nach deiner Vorliebe'; }
  return t+'.'; }
const PH_ORD=['P1','P2','P3','P4','P5','IN'];
function tpAllowed(C, id, phaseId){ const e=REF.exMap[id]; if(!e || /snatch/.test(id) || C.excl.has(id) || gmOff(id)) return false;
  if(e.phases && !e.phases.includes(phaseId)) return false;
  const ab=C.phaseAb[id] || (e.pattern==='cod' && C.codAb); if(ab && PH_ORD.indexOf(phaseId)<PH_ORD.indexOf(ab)) return false;   // nach Verletzung erst ab dieser Phase
  const chk=(e.equipment_check||[]).filter(x=>!(e.role==='field' && ['cones','partner'].includes(x)));   // Hütchen und Partner gibt es an Feldtagen
  return !chk.length; }
/* Auswahl (Sessionplaner 3.9): Hauptübungen je Phase – Grundübung in P1/P2/P5 und Saison, Variante in P3 und P4;
   alles andere rotiert (nicht im vorherigen Block); keine Doppelung in der Woche */
function tpPick(spec, phaseId, prev, taken, C){
  const only=spec.grp ? C.groups.find(g=>g.id===spec.grp) : null; const R=tpRank(C, spec.tp, only, spec.main?null:phaseId);   // Hauptübungen: Auswahl nach 3.9 wie bisher
  const why=(c,txt)=>{ if(c && C.uw){ const gs=only?[Object.assign({},only,{share:100})]:C.groups; c.why=txt || uwWhy(C, c[0], spec.tp, gs, phaseId, R); } return c; };
  if(spec.main){ const c=tpPickMain(spec, phaseId, taken, C, R); return why(c, c && (spec.tp==='main_pull' ? 'Hauptübung Ziehen; Klimmzug und Untergriff wechseln über die Woche.' : 'Hauptübung (Sessionplaner 3.9): '+(['P3','P4'].includes(phaseId)?'Variante':'Grundübung')+' in Phase '+phaseId+', bleibt den ganzen Block gleich.')); }
  let free=R.filter(id=>tpAllowed(C,id,phaseId) && !taken.has(id)); if(!free.length) return null;
  const groups=only?[Object.assign({},only,{share:100})]:C.groups; const wrel=id=>groups.reduce((a,g)=>a+g.share/100*tpRel(REF.exMap[id],g.id),0);
  const good=free.filter(id=>!(REF.exMap[id].selection_penalty>0) && wrel(id)>=1); if(good.length) free=good.concat(free.filter(id=>!good.includes(id)));   // Maschinen und für die Gruppe kaum relevante Übungen nur als letzte Wahl
  // Gelernte Muster: P3 Teil-ROM als ergänzendes Drücken (R6), P4 Speed-Bankdrücken als Power Oberkörper (R5) – wenn für die Gruppe vorgesehen
  const gmList=(phaseId==='P3'&&spec.tp==='push_2') ? ['board_press','floor_press'] : (phaseId==='P4'&&spec.tp==='power_upper') ? ['speed_bench_band'] : [];   // Board Press nur mit bestätigtem Brett, sonst Floor Press
  const gmFirst=(gmUse('R5_speed_strength')||gmUse('R6_teil_rom')) ? gmList.find(id=>good.includes(id) && !gmOff(id) && (id!=='floor_press'||gmUse('R6_teil_rom'))) : null;
  if(gmFirst){ return why([gmFirst].concat(free.filter(id=>id!==gmFirst).slice(0,1)), 'Gelerntes Muster '+(GM_SPEED.includes(gmFirst)?'R5 (Speed Strength)':'R6 (Teil-ROM)')+' in Phase '+phaseId+'.'); }
  const rot=!['power_lower','power_upper','field'].includes(spec.tp);   // Gewichtheben und Drücken folgen der Phase (3.9), Feld der Gruppe
  const pick=(rot && good.find(id=>!prev.used.has(id))) || good[0] || free[0];
  const c=why([pick].concat(free.filter(id=>id!==pick).slice(0,1)));
  if(c.why && rot && pick!==good[0] && good[0] && prev.used.has(good[0])) c.why=c.why.replace(/\.$/,'')+'; Wechsel zum vorherigen Block ('+(REF.exMap[good[0]].name_de||good[0])+').';
  return c;
}
function tpPickMain(spec, phaseId, taken, C, R){
  const pref=C.pref[spec.tp]||[];
  const ok=R.filter(id=>{ const e=REF.exMap[id]; return !taken.has(id) && !GM_ROM.includes(id) && !GM_SPEED.includes(id) && tpAllowed(C,id,(e.phases||[])[0]||phaseId) && (e.role==='main' || pref.includes(id) || spec.tp==='main_pull'); });   // Teil-ROM/Speed nur als zweite Hauptübung (R5/R6)
  const inP=ph=>ok.filter(id=>{ const e=REF.exMap[id]; return !e.phases || e.phases.includes(ph); });
  const g2=inP('P2')[0]||ok[0]; let pick;
  if(spec.tp==='main_pull') pick=inP(phaseId)[0];   // Klimmzug/Untergriff wechseln über die Woche, nicht über die Phase
  else if(phaseId==='P1') pick=inP('P1')[0];
  else if(phaseId==='P3') pick=inP('P3').find(id=>id!==g2);
  else if(phaseId==='P4'){ const v3=inP('P3').find(id=>id!==g2); pick=inP('P4').find(id=>id!==g2 && id!==v3) || inP('P4').find(id=>id!==g2); }
  else if(phaseId==='IN') pick=inP('IN')[0];
  pick=pick||g2; if(!pick) return null;
  return [pick].concat(inP(phaseId).filter(id=>id!==pick).slice(0,1));
}
/* Feldzugang an einem Wochentag (Ort „Feld“ mit diesem Tag im Profil) */
function tpFieldDay(day){ const wd=WDKEY.indexOf(day); return ((S.profile&&S.profile.locations)||[]).some(l=>(l.id==='loc-field' || /feld|field/i.test(l.name||'')) && (l.days||[]).includes(wd)); }
/* Vorlagen für den Block: Slots mit Gruppen-Priorität, Feld-Slot nur an Feldtagen, Positionsslots der Nebengruppe */
function tpTemplates(phase, C){
  if(phase.id==='IN') return Object.entries(AP_SLOTS_IN).map(([tid,T])=>({ tid, name:T.name, group:T.group, time:T.time,
    slots:T.slots.map(s=>Object.assign({}, s, { tp:TP_IN_MAP[s.k] }, TP_IN_MAP[s.k]==='carry_contact'?{ role:'assistance', grip:true }:{})).filter(s=>s.tp) }));
  const n=Math.min(4, Math.max(2, trainingDays().length)); const V=TP.vorlagen[n];
  const sched=schedFromDays(V.map(t=>t.id)); const dayOf=tid=>Object.keys(sched).find(d=>sched[d]===tid);
  const prio=type=>Math.min(TP.slots[type].p, ...C.groups.map(g=>(TP.gruppen[g.id].sp||{})[type]).filter(x=>x!=null));
  const out=V.map(t=>({ tid:t.id, name:t.name, group:t.half, time:60, slots:t.slots.filter(type=>{
      if(type!=='field') return true; const ph=TP.slots.field.ph||[]; return ph.includes(phase.id) && tpFieldDay(dayOf(t.id)); })
    .map(type=>Object.assign({ tp:type, prio:prio(type) }, TP_SPEC[type])) }));
  // Positionsslots: Anteil der Nebengruppe = Anzahl × Anteil, gerundet; ab 30 % mindestens 1 (verteilt auf die letzten Vorkommen)
  const sec=C.main && C.groups[1];
  if(sec) TP_POS_SLOTS.forEach(type=>{ const occ=out.flatMap(t=>t.slots.filter(s=>s.tp===type)); let k=Math.round(occ.length*sec.share/100); if(sec.share>=30) k=Math.max(1,k);
    occ.slice(occ.length-Math.min(k,occ.length)).forEach(s=>{ s.grp=sec.id; }); });
  return out;
}
/* Gruppenbezogene Anpassung der Dosierung */
function tpDose(d, spec, ex, C, phaseId, wt){
  const D=(wt==='D'||wt==='DT'||wt==='V30'||wt==='V50');
  if(spec.main==='main'||spec.main==='hinge'){ const dl=C.setsDelta(spec.tp, phaseId); if(dl && !D) d.dose=[Math.max(1,Math.min(6,d.dose[0]+dl)), d.dose[1]];
    if(C.E){ const r=parseInt(d.dose[1],10); if(r && r<C.E.minReps) d.dose=[d.dose[0], String(C.E.minReps)]; if(typeof d.rpe==='number') d.rpe=Math.max(6,d.rpe+C.E.cap); } }
  if(ex.pattern==='jump' && C.kf<1) d.dose=[Math.max(1,Math.round(d.dose[0]*C.kf)), d.dose[1]];
  if(!spec.main && spec.role==='assistance' && ex.role==='assistance'){ const sd=C.assistDelta(phaseId); if(sd) d.dose=[Math.max(1,d.dose[0]+sd), d.dose[1]]; }
  if(d.range && !spec.main && !spec.second && spec.role==='assistance' && ex.role==='assistance' && d.range[1]<=8){ const ex2=C.E?C.E.wd:0; const lo=d.range[0]+(C.w[0]-5)+ex2, hi=d.range[1]+(C.w[1]-8)+ex2;
    if(lo!==d.range[0]||hi!==d.range[1]){ d.range=[lo,hi]; d.dose=[d.dose[0], lo+'–'+hi+(/\/S$/.test(String(d.dose[1]))?'/S':'')]; } }
  return d;
}
function tpCondDose(phaseId, wt){ const R=apReq().rh; const D=(wt==='D'||wt==='DT'); const ser=(R.serien||{})[phaseId]||2, n=(R.sprints_pro_serie||{})[phaseId]||5;
  return { dose:[D||wt==='V50'?Math.max(1,ser-1):ser, String(n)], rpe:'Vollgas, Pausen wie im Spiel' }; }
function tpFieldDose(phaseId, wt){ const D=(wt==='D'||wt==='DT'); const n={ P3:4, P4:5, P5:3, IN:3 }[phaseId]||4; return { dose:[D?Math.max(2,n-2):(wt==='V50'?2:n), '1'], rpe:'schnell, volle Pause' }; }
/* Pflicht pro Woche (Gruppe, Variante): fehlende Slot-Arten ergänzen, fehlende Übungen in passende Slots tauschen oder anhängen */
const TP_LOWER_PAT=['knee_flexion','adductor','ankle','hip_flexion','hinge','squat','lunge','jump'];
function tpPflicht(templates, TPL, C, phase, buildSlot){
  let n=0; const half=e=>TP_LOWER_PAT.includes(e.pattern)?'lower':'upper';
  const fits=(t,h)=>t.group===h || t.group==='full';
  const slotTypeOf=id=>{ const order=['prehab_lower','prehab_upper','posterior','lateral_adductor','carry_contact','trunk','single_leg','pull_2','push_2','throw','jump'];
    return order.find(ty=>C.groups.some(g=>tpList(g,ty).includes(id))) || order.find(ty=>Object.keys(TP.gruppen).some(g=>(TP.gruppen[g].k[ty]||[]).includes(id))) || null; };
  Object.entries(C.req).forEach(([key,need])=>{
    if(TP.slots[key]){   // Slot-Art (z. B. throw, carry_contact)
      let have=templates.reduce((a,t)=>a+t.slots.filter(s=>s.tp===key).length,0);
      const order=templates.slice().sort((a,b)=>a.slots.length-b.slots.length);
      for(const t of order){ if(have>=need) break; if(t.slots.some(s=>s.tp===key)) continue;
        const spec=Object.assign({ tp:key, prio:2, pflicht:true }, TP_SPEC[key]); const taken=new Set(templates.flatMap(x=>x.slots.map(s=>s.candidates[0])));
        const c=tpPick(spec, phase.id, { b1:null, b2:null, used:new Set() }, taken, C); if(!c) continue;
        t.slots.push(buildSlot(t.id, spec, t.id+'-P'+(++n), c)); have++; }
      return; }
    const e=REF.exMap[key]; if(!e || !tpAllowed(C,key,phase.id)) return;
    let have=templates.reduce((a,t)=>a+t.slots.filter(s=>s.candidates[0]===key).length,0);
    const h=half(e); const isReq=id=>!!C.req[id];
    // 1. tauschen: Slot, dessen Kandidatenliste die Übung enthält (keine Haupt- oder Feldübung, nicht selbst Pflicht)
    const cand=[]; templates.forEach(t=>t.slots.forEach(s=>{ if(!s.tp || s.role==='main' || s.tp==='field' || isReq(s.candidates[0])) return;
      if(!C.groups.some(g=>tpList(g,s.tp).includes(key))) return; cand.push({ t, s }); }));
    cand.sort((a,b)=>(fits(b.t,h)?1:0)-(fits(a.t,h)?1:0) || (b.s.prio||0)-(a.s.prio||0));
    for(const {t,s} of cand){ if(have>=need) break; if(t.slots.some(x=>x.candidates[0]===key)) continue;
      const spec=Object.assign({ tp:s.tp }, TP_SPEC[s.tp], { prio:Math.min(s.prio||3,2), pflicht:true, role:'assistance' }); if(s.grp) spec.grp=s.grp;
      t.slots[t.slots.indexOf(s)]=buildSlot(t.id, spec, s.id, [key].concat(s.candidates.filter(x=>x!==key).slice(0,1))); have++; }
    // 2. anhängen: Einheit mit passender Körperhälfte und den wenigsten Slots
    const ty=slotTypeOf(key); const order=templates.filter(t=>fits(t,h)).concat(templates.filter(t=>!fits(t,h))).sort((a,b)=>(fits(b,h)?1:0)-(fits(a,h)?1:0) || a.slots.length-b.slots.length);
    for(const t of order){ if(have>=need) break; if(t.slots.some(x=>x.candidates[0]===key)) continue;
      const spec=Object.assign({ tp:ty }, TP_SPEC[ty]||{}, { prio:2, pflicht:true, role:'assistance' });
      t.slots.push(buildSlot(t.id, spec, t.id+'-P'+(++n), [key])); have++; }
  });
}
function tpSprintNote(C, phaseId){ const g=C.main||C.groups[0]; return (TP.gruppen[g.id].sprint||{})[phaseId]||''; }

/* ---------- Kalender ---------- */
const WDKEY=['SUN','MON','TUE','WED','THU','FRI','SAT'];
function plPhase(date){ return ((REF.plan&&REF.plan.phases)||[]).find(p=>date>=p.start && date<=p.end) || null; }
function plBlockAt(date){ return ((REF.plan&&REF.plan.blocks)||[]).find(b=>date>=b.start && date<=addDays(b.start, b.weeks*7-1)) || null; }
/* Nächste Einheit laut Plan (für Übersicht), ab heute innerhalb von 14 Tagen */
function plNextTraining(from){ if(typeof REF==='undefined' || !REF.plan) return null;
  for(let i=0;i<14;i++){ const d=addDays(from,i); const due=plDue(d); if(due.block && due.tpl && !due.offday && !due.doneToday) return { date:d, tpl:due.tpl, t:plTemplate(due.block,due.tpl) }; } return null; }
/* Vom Athleten geänderte Tage (synchronisiert in suggestionDecisions, Schlüssel sched|Datum) */
function plSchedOverride(date){ const d=(S.suggestionDecisions||{})['sched|'+date]; return d && d.status==='geändert' ? d : null; }
function plScheduledAt(b, date){ const o=plSchedOverride(date); if(o) return { tpl:o.tpl||null, changed:true };
  const w=plWeek(b,date); const ov=(b.week_overrides||{})[w]; const sch=(ov&&ov.schedule)||b.week_schedule||{}; return { tpl:sch[WDKEY[weekdayOf(date)]]||null, changed:false }; }
/* Wie viele Einheiten finden in dieser Woche wirklich statt, und wohin wandern die Kernübungen fehlender Einheiten? */
/* Wochenplan: Fallen in einer Woche Einheiten weg, verteilt AOS den gesamten Wochenumfang neu auf die verbleibenden Einheiten.
   Jede Übung bleibt möglichst in ihrer Einheit, die übrigen gehen nach Priorität dorthin, wo am wenigsten Zeit verplant ist
   (gleiche Körperhälfte bevorzugt). Danach kürzt plFit jede Einheit effizient auf die Zeit pro Einheit aus dem Profil (Supersätze, weniger Sätze, Unwichtiges weg). */
function plSlotItem(sl, week){ const d=(sl.dose||{})[week]||[1,'']; return { slot:sl, role:sl.role, prio:sl.prio, method:sl.method, sets:d[0], reps:String(d[1]), rest:sl.rest||[60,90], ex:REF.exMap[(sl.candidates||[])[0]] }; }
/* Reihenfolge in einer neu zusammengesetzten Einheit: Sprünge vor Gewichtheben, Kniebeuge vor Drücken/Ziehen vor Kreuzheben */
function plSeq(sl){ const p=(REF.exMap[(sl.candidates||[])[0]]||{}).pattern||'';
  if(sl.role==='power') return /jump/.test(p)?0:p==='olympic'?1:2;
  if(sl.role==='main') return p==='squat'?0:/push|pull/.test(p)?1:p==='hinge'?2:3; return 0; }
function plTplName(b, tid, week, from){ const t=plTemplate(b,tid); if(!t) return tid||'';
  let src=from;
  if(!src){ const wp=week?plWeekPlan(b,week):null; src=wp&&wp.redistributed ? (wp.assign[tid]||[]).map(x=>x.from).filter(Boolean) : []; }
  const parts=[...new Set(src)].filter(x=>x!==tid).map(x=>plTemplate(b,x)).filter(Boolean)
    .sort((x,y)=>(b.session_order||[]).indexOf(x.id)-(b.session_order||[]).indexOf(y.id)).map(x=>x.id+' '+x.name);
  return t.id+' – '+t.name+(parts.length?' / '+parts.join(' / '):''); }
function plWeekPlan(b, week){
  const today=todayISO(); const mon=addDays(b.start,(week-1)*7);
  const mine=plSessions().filter(s=>s.planner.blockId===b.id && s.planner.week===week);
  const done=mine.filter(isDone).map(s=>s.planner.templateId); const doneDates=new Set(mine.filter(isDone).map(s=>sessionDate(s)));
  // Übungen, die diese Woche schon gemacht wurden (egal in welcher Einheit)
  const doneSlots=new Set(mine.filter(isDone).flatMap(s=>(s.plan||[]).map(p=>p.planner&&p.planner.slotId).filter(Boolean)));
  const ovw=(b.week_overrides||{})[week]; const fixedOut=(ovw&&!ovw.wander&&ovw.skipped)||[];   // Spielwoche: gestrichene Einheiten wandern nicht
  // Offene Einheiten rücken der Reihe nach auf: Fällt Mo (D1) aus, ist Mi D1 statt D2. Selbst gewählte oder schon gespeicherte Einheiten bleiben.
  const slots=[];
  for(let i=0;i<7;i++){ const d=addDays(mon,i); if(d<today || doneDates.has(d)) continue; const sc=plScheduledAt(b,d);
    const saved=mine.find(s=>s.status==='geplant' && s.plannedDate===d);
    if(saved) slots.push({ date:d, tpl:saved.planner.templateId, fixed:true }); else if(sc.tpl) slots.push({ date:d, tpl:sc.tpl, fixed:sc.changed }); }
  const fixedT=slots.filter(x=>x.fixed).map(x=>x.tpl);
  const queue=(b.session_order||[]).filter(t=>!done.includes(t) && !((ovw&&ovw.skipped)||[]).includes(t) && !fixedT.includes(t));
  const upcoming=[];
  slots.forEach(x=>{ const t=x.fixed?x.tpl:queue.shift(); if(t && !done.includes(t) && !upcoming.some(u=>u.tpl===t)) upcoming.push({ date:x.date, tpl:t, was:x.tpl }); });
  const present=new Set(done.concat(upcoming.map(u=>u.tpl), fixedOut));
  const full=(b.session_order||[]).filter(t=>!fixedOut.includes(t)).length;
  const missing=(b.session_order||[]).filter(t=>!present.has(t) && (plTemplate(b,t)||{slots:[]}).slots.some(sl=>(sl.dose||{})[week] && !doneSlots.has(sl.id)));
  const assign={}; upcoming.forEach(u=>{ assign[u.tpl]=[]; });
  const redistributed = missing.length>0 && upcoming.length>0;
  const single = done.length+upcoming.length===1 && upcoming.length===1;   // nur eine Einheit in der Woche → Ganzkörper
  if(redistributed){
    const rank={ power:0, main:1, assistance:2, optional:3 }; const pool=[];
    upcoming.map(u=>u.tpl).concat(missing).forEach(tid=>{ const t=plTemplate(b,tid); if(!t) return;
      t.slots.forEach((sl,i)=>{ if(!(sl.dose||{})[week] || doneSlots.has(sl.id)) return; pool.push({ sl, tid, i, home:assign[tid]?tid:null }); }); });
    pool.sort((a,z)=>(a.sl.prio||9)-(z.sl.prio||9) || (rank[a.sl.role]??9)-(rank[z.sl.role]??9) || (a.home?0:1)-(z.home?0:1) || a.i-z.i);
    const pat=sl=>(REF.exMap[sl.candidates[0]]||{}).pattern;
    const clash=(tid,sl)=>assign[tid].some(x=>x.sl.candidates[0]===sl.candidates[0] || (x.sl.role==='main' && sl.role==='main' && pat(x.sl)===pat(sl)));
    const mins=tid=>plEst(assign[tid].map(x=>plSlotItem(x.sl,week)), 0);
    // Zusammenlegen nur innerhalb der Körperhälfte (Oberkörper + Oberkörper, Unterkörper + Unterkörper).
    // Ausnahme: Findet in der Woche nur eine Einheit statt, wird sie zur Ganzkörpereinheit (Nutzervorgabe 04.12.2026).
    const grp=t=>(plTemplate(b,t)||{}).group; const fits=(t,g)=>single || grp(t)===g;
    pool.forEach(p=>{ let target=null;
      if(p.home && !clash(p.home,p.sl)) target=p.home;
      else { const g=grp(p.tid);
        target=Object.keys(assign).filter(t=>fits(t,g) && !clash(t,p.sl)).sort((x,y)=>mins(x)-mins(y))[0]||null; }
      if(target) assign[target].push({ sl:p.sl, from:p.tid===target?null:p.tid }); });
  }
  return { count:done.length+upcoming.length, full, done, upcoming, missing, assign, redistributed, single:redistributed&&single };
}
/* Text zur Wochenverteilung: zusammengelegt wird nur innerhalb der Körperhälfte, bei nur einer Einheit Ganzkörper */
function wkRedistTxt(wp){
  if(!wp.redistributed) return 'Alle Einheiten wie geplant.';
  const used=new Set(Object.values(wp.assign).flat().map(x=>x.from).filter(Boolean));
  const inn=wp.missing.filter(t=>used.has(t)), out=wp.missing.filter(t=>!used.has(t)), max=' Höchstens '+sessionMax()+' min.';
  if(wp.single){ const u=wp.upcoming[0]; return 'Nur eine Einheit: '+u.tpl+' ('+WD[weekdayOf(u.date)]+') wird zur Ganzkörpereinheit mit dem Wichtigsten aus '+wp.missing.join(', ')+'.'+max; }
  return (inn.length?'Der Umfang von '+inn.join(', ')+' ist auf '+wp.upcoming.map(u=>u.tpl+' ('+WD[weekdayOf(u.date)]+')').join(', ')+' verteilt, nur innerhalb von Ober- bzw. Unterkörper.':'')+
    (out.length?(inn.length?' ':'')+out.join(', ')+' entfällt – keine offene Einheit derselben Körperhälfte.':'')+max;
}
/* ---------- AOS lernt mit (je Athlet aus seinen eigenen Protokollen) ----------
   Dauer: Verhältnis tatsächliche Dauer / ungekorrigierte Schätzung der letzten vollständigen Einheiten (Median, ab 2 Einheiten, 0,6–1,4).
   Pausen: tatsächliche Pause vor einem Satz (beim Erfassen gemessen) gegen die geplante Pause, zusammen mit dem RPE-Anstieg zum Vorsatz. */
const LEARN={ key:'', v:null };
function median(a){ if(!a.length) return null; const b=a.slice().sort((x,y)=>x-y), m=Math.floor(b.length/2); return b.length%2?b[m]:(b[m-1]+b[m])/2; }
function learn(){
  const L=loggedSessions(); const key=L.length+'|'+(L.length?L[L.length-1].log.loggedAt||'':'');
  if(LEARN.key===key && LEARN.v) return LEARN.v;
  // Dauer
  const D=L.filter(s=>s.planner && s.status==='absolviert' && s.log.durationMin>0 && (s.planner.estRaw||s.planner.estMin)>0).slice(-8)
    .map(s=>({ r:s.log.durationMin/(s.planner.estRaw||s.planner.estMin), est:s.planner.estRaw||s.planner.estMin, act:s.log.durationMin }));
  const fr=D.length>=2 ? Math.min(1.4, Math.max(0.6, median(D.map(x=>x.r)))) : 1;
  // Pausen: je Rolle (Haupt, Power, Ergänzung)
  const R={};
  L.slice(-10).forEach(s=>s.log.exercises.forEach(e=>{
    const pe=(s.plan||[]).find(p=>p.id===e.planExId); const role=(pe&&pe.planner&&pe.planner.role)||'assistance'; const [a,b]=restRange(pe);
    e.sets.forEach((x,j)=>{ if(x.rs==null || !(x.rs>0)) return; const r=R[role]=R[role]||{ rs:[], plan:[], short:[], ok:[], n:0 }; r.n++; r.rs.push(x.rs); r.plan.push((a+b)/2);
      const pv=e.sets[j-1]; if(!pv || pv.rpe==null || x.rpe==null || pv.kg!==x.kg) return;
      (x.rs<0.8*a ? r.short : r.ok).push(x.rpe-pv.rpe); }); }));
  const rest={}; Object.entries(R).forEach(([role,r])=>{ const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
    const ratio=median(r.rs.map((v,i)=>v/r.plan[i])); const dS=avg(r.short), dO=avg(r.ok);
    const warn = r.short.length>=4 && r.short.length/(r.short.length+r.ok.length)>=0.4 && dS>=0.5 && (r.ok.length<3 || dS-dO>=0.4);
    rest[role]={ n:r.n, rs:Math.round(median(r.rs)), plan:Math.round(median(r.plan)), ratio, nShort:r.short.length, nOk:r.ok.length, dShort:dS, dOk:dO, warn }; });
  // Ist der Athlet nur schneller, weil er zu kurz pausiert (und der RPE dadurch steigt), plant AOS damit nicht mehr Umfang ein
  const anyWarn=Object.values(rest).some(r=>r.warn); const f2=anyWarn?Math.max(fr,0.9):fr;
  LEARN.key=key; LEARN.v={ dur:{ factor:f2, raw:fr, capped:f2!==fr, n:D.length, last:D.slice(-3) }, rest };
  return LEARN.v;
}
function plDurFactor(){ try{ return learn().dur.factor; }catch(e){ return 1; } }
const ROLE_REST_LABEL={ main:'Hauptübungen', power:'Power-Übungen', assistance:'Ergänzungen', optional:'optionalen Übungen' };
function fmtSec(t){ return Math.floor(t/60)+':'+String(Math.round(t%60)).padStart(2,'0'); }
/* Hinweise, wenn zu kurze Pausen den RPE im Folgesatz hochtreiben */
function restWarnings(){ let v; try{ v=learn(); }catch(e){ return []; }
  return Object.entries(v.rest).filter(([,r])=>r.warn).map(([role,r])=>'Pausen bei '+(ROLE_REST_LABEL[role]||role)+' meist zu kurz (Ø '+fmtSec(r.rs)+' statt '+fmtSec(r.plan)+'): Der nächste Satz liegt dann im Schnitt '+fmtNum(Math.round(r.dShort*10)/10)+' RPE höher'+(r.nOk>=3?' als nach voller Pause (+'+fmtNum(Math.round(r.dOk*10)/10)+')':'')+'. Nimm dir die volle Pause.'); }

/* ---------- Zeitbudget: höchstens die Zeit pro Einheit, die der Athlet im Profil festlegt ---------- */
const SESSION_MAX_MIN=60;   // Standard, falls nichts angegeben ist (Sessionplaner 8); jeder Athlet wählt seine eigene Dauer
function sessionMax(){ const m=typeof S!=='undefined'&&S&&S.profile&&+S.profile.sessionMin; return m>=30&&m<=120 ? m : SESSION_MAX_MIN; }
function sessionLimit(avail){ return Math.min(avail||sessionMax(), sessionMax()); }
function plGroup(ex){ const p=(ex&&ex.pattern)||'';
  if(/squat|hinge|lunge|knee|ankle|adductor|jump|olympic|sprint|cod/.test(p)) return 'legs';
  if(/push|elbow_extension|throw/.test(p)) return 'push';
  if(/pull|scapular|shrug|elbow_flexion|grip|neck|shoulder_abduction/.test(p)) return 'pull';
  return 'core'; }
function plPairable(x){ if(x.slot && x.slot.finisher) return false;   // Finisher bleibt allein am Ende (R9)
  return x.role==='assistance' || x.role==='optional' || (x.role==='main' && x.method==='bodyweight_reps'); }
/* Supersätze: zwei Übungen verschiedener Muskelgruppen abwechselnd, Pause erst nach beiden. Partner steht direkt dahinter. */
function plPair(items){
  items.forEach(x=>{ if(!x.kontrast) delete x.pair; }); let n=0; const c=items.filter(x=>plPairable(x) && !x.kontrast);
  // Klimmzug (Haupt, Körpergewicht) bevorzugt mit Bankdrücken bzw. einer anderen Hauptübung ohne Zug kombinieren
  c.filter(x=>x.role==='main').forEach(a=>{ const b=items.find(y=>y!==a && !y.pair && y.role==='main' && y.method==='wave' && plGroup(y.ex)==='push'); if(b){ const id='S'+(++n); a.pair=id; b.pair=id; } });
  // Pausen nutzen (R3): Prehab mit wenig Ermüdung (Oberkörper) in die Pausen von Sprüngen und Würfen
  if(gmUse('R3_pausen_nutzen')) items.filter(x=>x.role==='power' && !x.pair && /jump|throw/.test((x.ex&&x.ex.pattern)||'')).forEach(a=>{
    const b=c.find(y=>!y.pair && y.role!=='main' && (y.role==='optional' || (y.ex&&y.ex.role==='prehab')) && plGroup(y.ex)!=='legs' && (y.ex&&y.ex.fatigue)!=='H'); if(b){ const id='S'+(++n); a.pair=id; b.pair=id; } });
  c.forEach((a,i)=>{ if(a.pair || a.role==='main') return; const b=c.find((y,j)=>j>i && !y.pair && y.role!=='main' && plGroup(y.ex)!==plGroup(a.ex)); if(b){ const id='S'+(++n); a.pair=id; b.pair=id; } });
  // Partner hintereinander stellen
  const out=[]; items.forEach(x=>{ if(out.includes(x)) return; out.push(x); if(x.pair){ const y=items.find(z=>z!==x && z.pair===x.pair); if(y && !out.includes(y)) out.push(y); } });
  items.splice(0, items.length, ...out); return n; }
function slotRamp(x){ return (x.role==='main' && x.method!=='bodyweight_reps') ? 240 : (x.method==='velocity' ? 180 : 0); }
function pairSec(a, b){ const w=x=>x.sets*(x.role==='power'?15:(x.role==='main'?45:40))*(perSide(x.reps)?2:1); const n=Math.max(a.sets,b.sets);
  const r=Math.max((a.rest[0]+a.rest[1])/2,(b.rest[0]+b.rest[1])/2); return w(a)+w(b)+n*20+Math.max(0,n-1)*r+180+slotRamp(a)+slotRamp(b); }
function plEst(items, warm, raw){ let sec=0; const seen=new Set();
  items.forEach(x=>{ if(x.pair){ if(seen.has(x.pair)) return; seen.add(x.pair); const y=items.find(z=>z!==x && z.pair===x.pair); sec+= y?pairSec(x,y):slotSec(x); } else sec+=slotSec(x); });
  return Math.round(((warm==null?7:warm) + sec/60) * (raw?1:plDurFactor())); }   // an die tatsächliche Dauer des Athleten angepasst
/* Wichtigkeit einer Übung für die Woche (1 = bleibt am längsten). Grundübungen vor Power, Power vor Ergänzungen. */
function plTier(x, items){
  if(x.role==='main' && x.method==='wave') return 1;                                   // Kniebeuge, Bankdrücken, Kreuzheben
  if(x.role==='power' && (x.prio||9)<=1){ const pw=items.filter(y=>y.role==='power' && (y.prio||9)<=1); const g=y=>{ const p=(y.ex&&y.ex.pattern)||''; return /jump/.test(p)?'j':p==='olympic'?'o':'x'; };
    const first=pw.find(y=>g(y)===g(x)); return (g(x)!=='x' && first===x) || pw.length<=2 ? 2 : 4; }   // je ein Sprung und eine Umsetz-Übung
  if(x.role==='main' && x.method==='bodyweight_reps') return 3;                        // Klimmzug
  if(x.role==='main') return 5;                                                        // zweite Hauptübung (z. B. Schulterdrücken, Frontkniebeuge)
  if(x.role==='assistance' && (x.prio||9)<=2) return 6;
  if(x.role==='power') return 7;
  if(x.role==='assistance') return 8;
  return 9;                                                                            // optional
}
/* Einheit auf das Zeitbudget bringen – Reihenfolge: erst effizienter (Supersätze, weniger Sätze bei Ergänzungen und Power),
   dann die unwichtigsten Übungen weg, erst zuletzt Sätze der Grundübungen. */
function plFit(items, limit, warm, dropped){
  const steps=[]; let paired=false; const est=()=>plEst(items,warm); const over=()=>est()>limit;
  if(!over()) return { steps, min:est(), over:false };
  const nm=x=>x.ex?x.ex.name_de:x.slotId; const removed=[];
  const dropTo=minTier=>{ while(over()){ const T=items.map(x=>[x,plTier(x,items)]).filter(([,t])=>t>=minTier); if(!T.length) break;
      T.sort((a,z)=>z[1]-a[1] || (z[0].from?1:0)-(a[0].from?1:0) || items.indexOf(z[0])-items.indexOf(a[0]));
      const x=T[0][0]; removed.push([x, items.indexOf(x)]); items.splice(items.indexOf(x),1); if(paired) plPair(items); } };
  const cut=(pred, max, label)=>{ let n=0; items.filter(pred).sort((a,z)=>plTier(z,items)-plTier(a,items)).forEach(x=>{ if(over() && x.sets>max){ x.reasons.push('Zeitbudget '+limit+' min → '+x.sets+' → '+max+' Sätze.'); x.sets=max; n++; } }); if(n) steps.push(label); };
  if(plPair(items)){ paired=true; steps.push('Supersätze'); }
  cut(x=>x.role==='assistance'||x.role==='optional', 2, 'Ergänzungen auf 2 Sätze');
  cut(x=>x.role==='power', 3, 'Power auf 3 Sätze');
  dropTo(6);                                       // Optionales, Zusatz-Power, Ergänzungen
  cut(x=>x.role==='main', 3, 'Hauptübungen auf 3 Sätze');
  cut(x=>x.role==='power', 2, 'Power auf 2 Sätze');
  dropTo(4);                                       // zweite Hauptübung, weitere Power
  cut(x=>x.role==='main', 2, 'Hauptübungen auf 2 Sätze');
  dropTo(3);                                       // Klimmzug zuletzt vor den Grundübungen
  // Restzeit nutzen: Weggelassenes (Wichtigstes zuerst) wieder aufnehmen, wenn es noch hineinpasst – notfalls mit 2 Sätzen
  removed.slice().reverse().forEach(r=>{ const [x,i]=r; items.splice(Math.min(i,items.length),0,x); if(paired) plPair(items);
    if(over() && x.sets>2 && x.role!=='main'){ const s0=x.sets; x.sets=2; if(!over()){ x.reasons.push('Zeitbudget '+limit+' min → '+s0+' → 2 Sätze.'); r.back=true; return; } x.sets=s0; }
    if(over()){ items.splice(items.indexOf(x),1); if(paired) plPair(items); } else r.back=true; });
  const gone=removed.filter(r=>!r.back).map(r=>r[0]); gone.forEach(x=>dropped.push({ slot:x.slot, why:'Zeitbudget '+limit+' min' }));
  if(gone.length) steps.push('weggelassen: '+gone.map(nm).join(', '));
  return { steps, min:est(), over:over() };
}
function plFirstSession(b){ for(let i=0;i<b.weeks*7;i++){ const d=addDays(b.start,i); const w=plWeek(b,d); const t=plScheduledAt(b,d).tpl; if(t) return { date:d, tpl:t }; } return null; }
/* Laufender Block – oder vor dessen Start der nächste (z. B. am Wochenende vor Blockbeginn) */
function plCurrentBlock(date){ const bl=(REF.plan&&REF.plan.blocks)||[]; return plBlockAt(date) || bl.filter(b=>b.start>date).sort((a,c)=>a.start<c.start?-1:1)[0] || null; }
function plWeek(b, date){ return Math.floor(daysBetween(b.start, date)/7)+1; }
function plTemplate(b, id){ return (b.templates||[]).find(t=>t.id===id) || null; }
function plCap(b){ const c=b.rpe_cap||[]; return c.length?c[c.length-1]:null; }
function plSessions(){ return S.sessions.filter(s=>s.planner); }
/* ---------- Erholungssignale (Spezifikation 3.7): ab zwei Signalen plant AOS automatisch leichter ---------- */
function deloadSignals(){
  if(typeof REF==='undefined'||!REF.plan) return [];
  const L=loggedSessions().filter(s=>s.planner).slice(-8); if(L.length<2) return [];
  const thr=(REF.plan.rules||{}).pain_threshold||3; const out=[];
  const rd=s=>{ const c=s.planner.checkin||{}; return s.log.form!=null?s.log.form:c.readiness; };
  const last3=L.slice(-3); if(last3.length===3 && last3.every(s=>rd(s)!=null && rd(s)<=2)) out.push('Tagesform 1–2 in den letzten 3 Einheiten');
  const over=s=>s.planner.cap!=null && s.log.exercises.some(e=>e.sets.some(x=>x.rpe!=null && x.rpe>s.planner.cap));
  if(over(L[L.length-1]) && over(L[L.length-2])) out.push('RPE in den letzten 2 Einheiten über der Obergrenze');
  const pain=s=>((s.planner.checkin||{}).pain||0)>=thr;
  if(pain(L[L.length-1]) && pain(L[L.length-2])) out.push('Beschwerden in den letzten 2 Einheiten');
  // e1RM der Hauptübungen: letzte 2 Einheiten > 5 % unter dem Bestwert im Block
  const blk=L[L.length-1].planner.blockId; const byEx={};
  loggedSessions().filter(s=>s.planner&&s.planner.blockId===blk).forEach(s=>s.log.exercises.forEach(e=>{ const pe=s.plan.find(p=>p.id===e.planExId); if(!pe||!pe.planner||pe.planner.role!=='main') return;
    const c=e.sets.filter(y=>y.kg!=null&&y.reps>=1&&y.reps<=10).map(y=>y.kg*(1+(y.reps===1?0:y.reps/30))); if(c.length) (byEx[e.name]=byEx[e.name]||[]).push(Math.max(...c)); }));
  Object.entries(byEx).forEach(([n,v])=>{ if(v.length<3) return; const best=Math.max(...v.slice(0,-2)); if(v.slice(-2).every(x=>x<best*0.95)) out.push(n+': geschätztes 1RM 2× mehr als 5 % unter dem Blockbestwert'); });
  // Broad Jump: letzte Weite > 5 % unter der besten Testweite
  const bj=S.tests.filter(t=>/broad jump/i.test(t.name)&&t.value!=null&&t.unit==='cm'); const base=bj.length?Math.max(...bj.map(t=>t.value)):null;
  if(base){ const jumps=[]; L.forEach(s=>s.log.exercises.forEach(e=>{ if(/broad jump/i.test(e.name)){ const h=e.sets.map(x=>x.height).filter(v=>v!=null); if(h.length) jumps.push(Math.max(...h)); } }));
    if(jumps.length && jumps[jumps.length-1]<base*0.95) out.push('Broad Jump mehr als 5 % unter deiner besten Testweite'); }
  return out;
}
const isDone = s=>s.status==='absolviert'||s.status==='teilweise';

/* Welche Einheit ist an diesem Tag fällig? (Spezifikation 5.1) */
function plDue(date){
  const phase=plPhase(date), b=plBlockAt(date);
  const r={ date, phase, block:b, week:null, wave:'', tpl:null, why:'', offday:false, doneToday:null, plannedToday:null, warnings:[], remaining:[] };
  if(!b) return r;
  r.week=plWeek(b,date); r.wave=(b.week_wave||{})[r.week]||'';
  const ov=(b.week_overrides||{})[r.week]||null;
  const sched=(ov&&ov.schedule)||b.week_schedule||{};
  const skipped=(ov&&ov.skipped)||[];
  const mine=plSessions().filter(s=>s.planner.blockId===b.id);
  // Von Claude/außerhalb des Planers angelegte Einheiten mit Übungen (ohne planner) zählen für den Tag mit
  const extra=S.sessions.filter(s=>!s.planner && (s.plan||[]).length);
  r.doneToday=mine.find(s=>isDone(s) && sessionDate(s)===date) || extra.find(s=>s.log && isDone(s) && sessionDate(s)===date) || null;
  r.plannedToday=extra.find(s=>s.status==='geplant' && s.plannedDate===date) || mine.find(s=>s.status==='geplant' && s.plannedDate===date) || null;
  const done=mine.filter(s=>isDone(s) && s.planner.week===r.week).map(s=>s.planner.templateId);
  r.remaining=(b.session_order||[]).filter(t=>!skipped.includes(t) && !done.includes(t));
  const sc=plScheduledAt(b,date); const scheduled=sc.tpl; r.changed=sc.changed;
  const up=date>=todayISO() && scheduled && !sc.changed && !r.doneToday ? plWeekPlan(b,r.week).upcoming.find(u=>u.date===date) : null;
  if(up && up.tpl!==scheduled){ r.tpl=up.tpl; r.why=up.tpl+' statt '+scheduled+': Ausgefallenes wird nicht nachgeholt, die offenen Einheiten rücken der Reihe nach auf.'; }
  else if(scheduled && (r.remaining.includes(scheduled) || (sc.changed && !done.includes(scheduled)))){ r.tpl=scheduled; r.why=sc.changed?'von dir für diesen Tag geändert':'laut Wochenplan ('+WD_LONG[weekdayOf(date)]+(ov?', '+ov.note:'')+')'; }
  else if(scheduled){ r.tpl=r.remaining[0]||null; r.why=scheduled+' ist diese Woche schon erledigt'+(r.tpl?' → nächste offene Einheit '+r.tpl:'')+'. Verpasstes wird nicht nachgeholt.'; }
  else { r.offday=true; r.tpl=r.remaining[0]||null; r.why=(sc.changed?'Diesen Tag hast du trainingsfrei gesetzt.':'Heute ist laut Wochenplan kein Trainingstag.')+(r.tpl?' Du kannst die nächste offene Einheit ('+r.tpl+') trotzdem starten.':''); }
  if(skipped.length) r.warnings.push('Diese Woche entfällt '+skipped.join(', ')+' (kein Nachholen).');
  // Gleicher Schwerpunkt an aufeinanderfolgenden Tagen (5.1 Punkt 4)
  const t=plTemplate(b, r.tpl); const yest=mine.find(s=>isDone(s) && sessionDate(s)===addDays(date,-1));
  if(t && yest){ const yt=plTemplate(b, yest.planner.templateId); if(yt && yt.group===t.group) r.warnings.push('Gestern war schon eine '+(t.group==='lower'?'Unterkörper':'Oberkörper')+'-Einheit ('+yt.id+'). Überleg, ob du heute pausierst oder tauschst.'); }
  return r;
}

/* ---------- Historie & Lasten ---------- */
function plHistory(dbId, beforeDate){
  const out=[];
  loggedSessions().forEach(s=>{ const d=sessionDate(s); if(beforeDate && d>=beforeDate) return;
    (s.log.exercises||[]).forEach(le=>{ const pe=(s.plan||[]).find(p=>p.id===le.planExId); if(pe&&pe.planner&&pe.planner.dbId===dbId) out.push({ s, pe, le, date:d }); }); });
  return out.sort((a,b)=>a.date<b.date?1:-1);
}
const workSets = le=>(le.sets||[]).filter(x=>x.reps!=null||x.kg!=null);
function topKg(le){ const k=workSets(le).map(x=>x.kg).filter(v=>v!=null); return k.length?Math.max(...k):null; }
function maxRpe(le){ const r=workSets(le).map(x=>x.rpe).filter(v=>v!=null); return r.length?Math.max(...r):null; }
function setsTxt(le){ return workSets(le).map(x=>(x.reps!=null?x.reps:'?')+(x.kg!=null?'×'+fmtNum(x.kg):'')+(x.rpe!=null?' @'+fmtNum(x.rpe):'')).join(', ')||'keine Satzdaten'; }
function repTargets(pe){ // "5/4/4/4" → [5,4,4,4]; "6–8/S" → min 6
  const r=String(pe.reps||''); if(/^\d+(\/\d+)+$/.test(r)) return r.split('/').map(Number);
  const m=repMin(r); return Array.from({length:pe.sets||0}, ()=>m);
}
function allMet(h){ const t=repTargets(h.pe); const ws=workSets(h.le); if(!t.length || t[0]==null) return null;
  if(ws.length<t.length) return false;
  return t.every((n,i)=>ws[i].reps!=null && ws[i].reps>=n && (h.pe.loadKg==null || (ws[i].kg!=null && ws[i].kg>=(i>=1&&h.pe.backoffKg!=null?h.pe.backoffKg:h.pe.loadKg)))); }
function lastDecision(dbId){
  const l=Object.entries(S.suggestionDecisions||{}).filter(([k,d])=>k.startsWith('last|'+dbId+'|') && d.status==='bestätigt' && d.kg!=null).map(([,d])=>d).sort((a,b)=>a.at<b.at?1:-1);
  return l[0]||null;
}
function plInc(id){ const r=(REF.plan.rules||{}).increments_kg||{}; const e=REF.exMap[id]; return r[id] || (e&&e.min_increment_kg) || 2.5; }
const roundDown=(x,inc)=>Math.floor(x/inc+1e-9)*inc;
/* Startgewicht schätzen wie ein Strength Coach: konservativ aus den bestätigten Startlasten der Grundübungen.
   Kurzhantel-Übungen: Gewicht je Hand. Nach der ersten Einheit steuert das Protokoll (RPE, Wdh) die Last. */
const START_EST={ speed_box_squat:['high_bar_squat',0.7], speed_bench_band:['bench_press',0.7], box_front_squat:['high_bar_squat',0.78], board_press:['bench_press',1.05], block_pull:['trap_bar_deadlift',0.95],
  pause_bss:['high_bar_squat',0.14], z_press:['bench_press',0.45], seesaw_press:['bench_press',0.25], ssb_squat:['high_bar_squat',0.85], hang_power_clean:['high_bar_squat',0.45], trap_bar_shrug:['trap_bar_deadlift',0.7],
  landmine_push_press:['bench_press',0.35], bulgarian_split_squat:['high_bar_squat',0.16], high_step_up:['high_bar_squat',0.14], db_row:['bench_press',0.40],
  db_overhead_press:['bench_press',0.28], farmer_carry:['trap_bar_deadlift',0.35], prone_ytw:['bench_press',0.03], db_lateral_raise:['bench_press',0.12],
  dead_bug:['bench_press',0.12], trap_bar_speed_pull:['trap_bar_deadlift',0.65],
  front_squat:['high_bar_squat',0.8], box_squat:['high_bar_squat',0.85], pause_squat:['high_bar_squat',0.85], conventional_deadlift:['trap_bar_deadlift',0.9],
  pause_bench:['bench_press',0.9], close_grip_bench:['bench_press',0.9], floor_press:['bench_press',0.95], incline_bb_bench:['bench_press',0.8], db_bench_press:['bench_press',0.35], walking_lunge:['high_bar_squat',0.14], reverse_lunge:['high_bar_squat',0.14], lateral_lunge:['high_bar_squat',0.12],
  db_single_leg_rdl:['trap_bar_deadlift',0.16], romanian_deadlift:['trap_bar_deadlift',0.55], pendlay_row:['bench_press',0.7], chest_supported_db_row:['bench_press',0.3],
  suitcase_carry:['trap_bar_deadlift',0.3], farmer_hold:['trap_bar_deadlift',0.35], db_reverse_fly:['bench_press',0.06], db_shrug:['trap_bar_deadlift',0.3],
  trap_bar_jump:['trap_bar_deadlift',0.25], power_clean:['hang_power_clean',1.0], hang_power_clean_bk:['hang_power_clean',0.95],
  clean_pull:['hang_power_clean',1.25], high_pull:['hang_power_clean',1.0], hang_high_pull:['hang_power_clean',1.0], kb_swing:['trap_bar_deadlift',0.2], bb_push_press:['bench_press',0.6], db_push_press_single_arm:['bench_press',0.25], landmine_press:['bench_press',0.3],
  landmine_rotation:['bench_press',0.2], incline_db_press:['bench_press',0.3], neck_plate_isometric:['bench_press',0.07], bench_press:['high_bar_squat',0.65], high_bar_squat:['trap_bar_deadlift',0.85], trap_bar_deadlift:['high_bar_squat',1.15] };
const perHand=id=>{ const e=REF.exMap[id]; return !!(e && (e.equipment||[]).includes('dumbbell') && !(e.equipment||[]).includes('barbell')); };
function plStartEst(exId, block, date){ const r=START_EST[exId]; if(!r) return null; const [ref,f]=r;
  let base=(block.start_loads||{})[ref];
  const h=plHistory(ref, date)[0]; if(h && topKg(h.le)!=null) base=topKg(h.le);
  if(base==null){ const t=plTestE1RM(ref, date); if(t) base=t.kg*pctRM(5,7); }   // Arbeitslast ≈ 5 Wdh @ RPE 7 aus dem Test
  if(base==null) return null; const inc=plInc(exId); const kg=Math.max(inc, roundDown(base*f, inc));
  return { kg, ref:(REF.exMap[ref]||{}).name_de||ref }; }

/* e1RM (Spezifikation 6.4): RPE-Tabelle über Wdh + Wdh in Reserve. Es zählt der höchste Wert der letzten 3 Einheiten, nur Sätze mit RPE ≥ 6. */
const RPE_PCT=[1,0.955,0.922,0.892,0.863,0.837,0.811,0.786,0.762,0.739,0.707,0.68,0.653,0.626,0.6];
function pctRM(reps, rpe){ const eff=Math.max(1, reps+(10-rpe)); const i=Math.floor(eff)-1, f=eff-Math.floor(eff);
  const a=RPE_PCT[Math.min(i,RPE_PCT.length-1)], b=RPE_PCT[Math.min(i+1,RPE_PCT.length-1)]; return a+(b-a)*f; }
/* Persönliches Wdh-Profil (Sessionplaner 6.4a, Modell „k-modified Epley“ aus STMr, Jovanović, MIT – nur die Formel übernommen):
   %1RM = 1 / (k·(nRM−1) + 1), nRM = Wdh + Wdh in Reserve. Die RPE-Tabelle entspricht k ≈ 0,0402.
   k je Übung aus eigenen Arbeitssätzen: 1/kg = 1/1RM + (k/1RM)·(nRM−1) → lineare Regression, k = Steigung ÷ Achsenabschnitt.
   Nur Sätze der letzten 8 Wochen mit RPE ≥ 7 und nRM 1–12; mindestens 6 Sätze aus 3 Einheiten und nRM-Spanne ≥ 3.
   k wird zur Tabelle hin gezogen (wie 8 Tabellen-Sätze) und auf 0,025–0,065 begrenzt. Ohne Profil gilt die Tabelle unverändert.
   Ranglisten und Trendauswertungen bleiben bei der Tabelle (gleicher Maßstab für alle). */
const RMP={ kStd:0.0402, kMin:0.025, kMax:0.065, prior:8, minSets:6, minSess:3, minSpan:3, days:56, rpeMin:7 };
function rmProfile(exId, beforeDate){ const from=addDays(beforeDate||todayISO(), -RMP.days); const pts=[], sess=new Set();
  plHistory(exId, beforeDate).filter(h=>h.date>=from).forEach(h=>workSets(h.le).forEach(x=>{
    if(!(x.kg>0)||x.reps==null||x.rpe==null||x.rpe<RMP.rpeMin||x.rpe>10) return; const n=x.reps+(10-x.rpe); if(n<1||n>12) return;
    pts.push([n-1, 1/x.kg]); sess.add(h.date); }));
  if(pts.length<RMP.minSets || sess.size<RMP.minSess) return null;
  const xs=pts.map(p=>p[0]); if(Math.max(...xs)-Math.min(...xs)<RMP.minSpan) return null;
  const mx=xs.reduce((a,b)=>a+b,0)/xs.length, my=pts.reduce((a,p)=>a+p[1],0)/pts.length;
  let sxy=0, sxx=0; pts.forEach(([x,y])=>{ sxy+=(x-mx)*(y-my); sxx+=(x-mx)*(x-mx); });
  const b=sxy/sxx, a=my-b*mx; if(!(a>0) || !(b>0)) return null;
  const kFit=b/a, k=Math.min(RMP.kMax, Math.max(RMP.kMin, (kFit*pts.length+RMP.kStd*RMP.prior)/(pts.length+RMP.prior)));
  return { k, kFit, n:pts.length, sessions:sess.size }; }
function rmModel(k, eff){ return 1/(k*(eff-1)+1); }
/* %1RM mit persönlichem Profil: Tabellenwert × (Profil ÷ Standard) – bei k = kStd exakt die Tabelle */
function pctRMp(reps, rpe, prof){ const t=pctRM(reps, rpe); if(!prof) return t; const eff=Math.max(1, reps+(10-rpe));
  return t*rmModel(prof.k, eff)/rmModel(RMP.kStd, eff); }
function rmProfileTxt(prof){ if(!prof) return ''; const d=prof.k/RMP.kStd-1; if(Math.abs(d)<0.05) return ' Dein Wdh-Profil ('+prof.n+' Sätze) entspricht der Standardtabelle.';
  return ' Dein Wdh-Profil ('+prof.n+' Sätze aus '+prof.sessions+' Einheiten): Du verlierst bei mehr Wdh '+(d>0?'schneller':'langsamer')+' Kraft als üblich – Last entsprechend angepasst.'; }
function plE1RM(exId, beforeDate){ const H=plHistory(exId, beforeDate).slice(0,3); let best=null; const prof=rmProfile(exId, beforeDate);
  H.forEach(h=>workSets(h.le).forEach(x=>{ if(x.kg==null||x.reps==null||x.rpe==null||x.rpe<6||x.reps<1||x.reps>12) return;
    const e=x.kg/pctRMp(x.reps,x.rpe,prof); if(!best||e>best.kg) best={ kg:e, date:h.date, set:x, prof }; }));
  return best; }

/* Ohne Trainingsprotokoll: geschätztes 1RM aus dem letzten passenden Krafttest (Wdh + RPE; ohne RPE gilt 9).
   Tests älter als 3 Wochen zählen 5 % weniger (Wiedereinstieg). Nur für die drei Grundübungen. */
const TEST_LIFT={ high_bar_squat:/kniebeuge|squat/i, bench_press:/bankdr|bench/i, trap_bar_deadlift:/kreuzheben|deadlift/i };
function plTestE1RM(exId, beforeDate){ const rx=TEST_LIFT[exId]; if(!rx || typeof S==='undefined' || !S) return null;
  const L=(S.tests||[]).filter(t=>t.unit==='kg' && t.value!=null && t.date && t.date<=beforeDate && t.reps>=1 && t.reps<=12 && rx.test(t.name) && !/front|ssb|box|pause|sumo|rumän|romanian/i.test(t.name))
    .sort((a,b)=>a.date<b.date?1:-1); const t=L[0]; if(!t) return null;
  const old=daysBetween(t.date, beforeDate)>21; const kg=t.value/pctRM(t.reps, t.rpe!=null?t.rpe:9)*(old?0.95:1);
  return { kg, date:t.date, test:t.name, old }; }

/* Back-off-Last (R2): Start 90 % vom Top-Satz; AOS lernt aus den letzten Back-off-Sätzen dieser Übung innerhalb der Spanne
   (RPE ≥ 1 über dem Back-off-Ziel → −2 Prozentpunkte, ≥ 1,5 darunter → +2). Back-off-Ziel = Ziel-RPE des Top-Satzes − 1. */
function plBackoffPct(dbId, date, tgt){ const G=GM('R2_topsatz_backoff')||{}; const [lo,hi]=G.backoff_prozent_vom_topsatz||[88,95]; let p=0.9;
  const L=loggedSessions().filter(s=>sessionDate(s)<date).sort((a,b)=>sessionDate(a)<sessionDate(b)?1:-1);
  for(const s of L){ const pe=(s.plan||[]).find(q=>q.planner&&q.planner.dbId===dbId&&q.backoffKg!=null); if(!pe) continue;
    const le=s.log.exercises.find(e=>e.planExId===pe.id); if(!le) continue; if(pe.backoffPct) p=pe.backoffPct;
    const ws=(le.sets||[]).filter(x=>!x.wu && (x.reps!=null||x.kg!=null)).slice(1).filter(x=>typeof x.rpe==='number'); if(!ws.length) break;
    const r=Math.max(...ws.map(x=>x.rpe)), t=(tgt!=null?tgt:8)-1; if(r>=t+1) p-=0.02; else if(r<=t-1.5) p+=0.02; break; }
  return Math.min(hi/100, Math.max(lo/100, Math.round(p*100)/100)); }
/* Aufwärmen (R1): allgemein (rotiert wöchentlich) + spezifisch zur Einheit; Sprungkontakte begrenzt und zur Einheit gezählt */
function plWarmup(G, t, date){ const half=t.group||'full'; const wk=Math.floor(daysBetween('2026-01-05', mondayOf(date))/7);
  const A=G.allgemein||{}, SP=G.spezifisch||{}; const gen=A.pool||[]; const g=[]; for(let i=0;i<Math.min(A.uebungen||2,gen.length);i++) g.push(gen[((wk+i)%gen.length+gen.length)%gen.length]);
  const pool=(half==='upper'?(SP.pool_oben||[]):half==='lower'?(SP.pool_unten||[]):(SP.pool_unten||[]).slice(0,1).concat(SP.pool_oben||[])).filter(id=>REF.exMap[id]);
  const k=Math.min(pool.length, (SP.uebungen||[2,3])[half==='upper'?0:1]); const max=G.sprungkontakte_max||15; let c=0; const sp=[];
  pool.slice(0,k).forEach(id=>{ const e=REF.exMap[id]; const sets=SP.saetze||3; let reps=SP.wdh||6; const cpr=e.contacts_per_rep||0;
    if(cpr){ const room=max-c; if(room<cpr*sets*reps) reps=Math.floor(room/(cpr*sets)); if(reps<1) return; c+=cpr*sets*reps; }
    sp.push(e.name_de+' '+sets+' × '+reps+(e.unilateral?'/S':'')); });
  // Gleichgewicht/Landung (R1, ab 03.12.2026): eine Übung je Einheit, rotiert wöchentlich; Landungen zählen als Kontakte
  const L=G.landung; if(L){ const lp=(half==='upper'?L.pool_oben:L.pool_unten)||[]; if(lp.length){ const nm=lp[((wk%lp.length)+lp.length)%lp.length];
    const ls=L.saetze||2; let lr=L.wdh||4; const lc=half==='upper'?0:(L.kontakte_pro_wdh||0);
    if(lc){ const room=max-c; if(room<lc*ls*lr*2) lr=Math.floor(room/(lc*ls*2)); }
    if(!lc || lr>=1){ c+=lc*ls*lr*2; sp.push(nm+' '+ls+' × '+(half==='upper'?(L.dauer_s_oben||20)+' s':lr)+'/S'); } } }
  const dur=G.dauer_min||[6,10];
  return { contacts:c, general:g, specific:sp, text:'Aufwärmen ('+dur[0]+'–'+dur[1]+' min): '+g.join(', ')+' je '+(A.saetze||2)+' × '+(A.dauer_s||40)+' s, dann '+sp.join(', ')+' ('+(SP.pause_s||30)+' s Pause). Danach die Aufwärmsätze der ersten Übung.' }; }

/* Last für einen Slot (Spezifikation 3.4, 6.3) */
function plLoad(slot, exId, ctx){
  const out={ kg:null, text:'', reasons:[], suggest:null, calibrate:false, decrease:false };
  const m=slot.method, inc=plInc(exId), cap=ctx.cap;
  const weighted=['rpe_linear','wave','velocity','double','load_distance','load_time','reps_load'].includes(m);
  if(!weighted){ out.text='Körpergewicht'; return out; }
  const H=plHistory(exId, ctx.date); const last=H[0]; const dec=lastDecision(exId);
  // Wochenwelle: Last aus e1RM und Ziel-RPE der Woche (6.4)
  if(m==='wave' && ctx.reps!=null){ let e=plE1RM(exId, ctx.date)||plTestE1RM(exId, ctx.date);
    if(!e && START_EST[exId]){ const [ref,f]=START_EST[exId]; const b0=plE1RM(ref, ctx.date)||plTestE1RM(ref, ctx.date); if(b0) e={ kg:b0.kg*f, date:b0.date, set:b0.set, test:b0.test, old:b0.old, from:(REF.exMap[ref]||{}).name_de||ref, f }; } const trpe=(slot.rpe_wave||{})[ctx.week]!=null ? slot.rpe_wave[ctx.week] : cap;
    if(e && trpe!=null){ const prof=e.from?null:rmProfile(exId, ctx.date), pc=pctRMp(ctx.reps, trpe, prof); let kg=roundDown(e.kg*pc, inc); const lastTop=last?topKg(last.le):null;
      out.reasons.push('Wochenwelle: '+ctx.reps+' Wdh @ RPE '+fmtNum(trpe)+' ≈ '+Math.round(pc*100)+' % vom geschätzten 1RM '+fmtNum(Math.round(e.kg*2)/2)+' kg'+(e.from?' (abgeleitet: '+e.from+' × '+fmtNum(e.f)+', ':' (')+(e.test?'Test „'+e.test+'“ vom '+fmtDate(e.date)+(e.old?', −5 %, weil älter als 3 Wochen':''):fmtDate(e.date)+': '+fmtNum(e.set.kg)+' kg × '+e.set.reps+' @'+fmtNum(e.set.rpe))+').');
      if(prof) out.reasons.push(rmProfileTxt(prof).trim());
      if(ctx.noIncrease && lastTop!=null && kg>lastTop){ kg=lastTop; out.reasons.push('Heute keine höhere Last als zuletzt ('+ctx.noIncrease+').'); }
      out.kg=kg;
      if(ctx.readiness===2 && slot.role==='main'){ const k=roundDown(kg*0.95, inc); if(k<kg){ out.kg=k; out.decrease=true; out.reasons.push('Readiness 2 → Hauptlast ca. −5 %.'); } }
      return out; } }
  let base=null;
  if(last && topKg(last.le)!=null){ base=topKg(last.le); out.reasons.push('Letzte Einheit '+fmtDate(last.date)+': '+setsTxt(last.le)+'.'); }
  // Eine Bestätigung zählt nur, wenn sie nach dem letzten Protokoll dieser Übung erfolgt ist (Zeitpunkt, nicht nur Datum)
  const lastAt = last ? ((last.s.log&&last.s.log.loggedAt) || last.date+'T23:59:59') : '';
  const decAfterLast = !!(dec && (!last || dec.at > lastAt));
  if(decAfterLast){ base=dec.kg; out.reasons.push('Steigerung auf '+fmtNum(dec.kg)+' kg bestätigt am '+fmtDate(dec.at.slice(0,10))+'.'); }
  const start=(ctx.block.start_loads||{})[exId];
  if(base==null && start!=null){ base=start; out.reasons.push('Bestätigte Startlast.'); }
  if(base==null){ const est=plStartEst(exId, ctx.block, ctx.date);
    if(est){ base=est.kg; out.kg=base; out.reasons.push('Startgewicht von AOS festgelegt (abgeleitet aus '+est.ref+'). Nach dieser Einheit passt AOS die Last selbst an.'); return out; } }
  if(base==null){ out.calibrate=true; out.text='kalibrieren';
    out.reasons.push(slot.rpe&&/6/.test(slot.rpe) ? 'Noch kein Wert: leicht einsteigen und bis RPE ≤ 6 steigern, jede Wdh schnell. Arbeitsgewicht notieren.' : 'Noch kein Wert: aufwärmen bis Ziel-RPE ~7, Arbeitsgewicht notieren.');
    return out; }
  out.kg=base;
  const noUp = ctx.noIncrease;
  if(last && !decAfterLast){
    const r=maxRpe(last.le), met=allMet(last);
    if(m==='rpe_linear'){
      const prev=H[1]; const prevOver=prev && maxRpe(prev.le)!=null && maxRpe(prev.le)>cap;
      if(r==null) out.reasons.push('Kein RPE erfasst → Last halten.');
      else if(r>cap && prevOver){ const ok=H.find(h=>maxRpe(h.le)!=null && maxRpe(h.le)<=cap && topKg(h.le)!=null);
        out.kg = ok ? topKg(ok.le) : roundDown(base*0.95, inc); out.decrease=true;
        out.reasons.push('Zweimal in Folge über RPE '+fmtNum(cap)+' → zurück auf '+fmtNum(out.kg)+' kg. Deload-Signal (zusammen mit anderen Signalen Vorschlag für eine leichtere Woche).'); }
      else if(r>cap || met===false){ { const r=Math.round(base*0.975/inc)*inc; out.kg = r<base ? r : base-inc; } out.decrease=true;
        out.reasons.push((r>cap?'RPE '+fmtNum(r)+' über der Obergrenze '+fmtNum(cap):'Vorgabe nicht ganz geschafft')+' → automatisch auf '+fmtNum(out.kg)+' kg reduziert.'); }
      else if(met && r<=cap-0.5){ if(noUp) out.reasons.push('Steigerung wäre möglich, heute aber nicht ('+noUp+').');
        else { const n = r<=cap-2 ? 2 : 1; out.suggest={ kg:base+n*inc, basis:fmtDate(last.date)+': '+setsTxt(last.le)+(n>1?' – deutlich leichter als geplant':'') }; } }
      else out.reasons.push('RPE '+fmtNum(r)+' nahe der Obergrenze → halten.');
    } else if(m==='velocity'){
      if(last.le.fast===true && met!==false){ if(noUp) out.reasons.push('Steigerung wäre möglich, heute aber nicht ('+noUp+').'); else out.suggest={ kg:base+inc, basis:fmtDate(last.date)+': alle Wdh schnell' }; }
      else if(last.le.fast===false) out.reasons.push('Letztes Mal nicht alle Wdh schnell → halten.');
      else out.reasons.push('„Alle schnell?“ letztes Mal nicht erfasst → halten.');
    } else if(m==='double'){
      const hi=(slot.range||[])[1]; const ws=workSets(last.le);
      if(hi && ws.length>=(last.pe.sets||1) && ws.every(x=>x.reps!=null && x.reps>=hi && x.kg!=null && x.kg>=base)){
        if(noUp) out.reasons.push('Obergrenze erreicht, Steigerung heute aber nicht ('+noUp+').');
        else out.suggest={ kg:base+inc, basis:fmtDate(last.date)+': alle Sätze '+hi+' Wdh', resetReps:slot.range[0] }; }
      else if(hi) out.reasons.push('Gleiche Last, Ziel: in allen Sätzen '+hi+' Wdh, dann steigern.');
    }
  }
  if(ctx.readiness===2 && slot.role==='main' && out.kg!=null){ const k=roundDown(out.kg*0.95, inc); if(k<out.kg){ out.kg=k; out.decrease=true; out.reasons.push('Readiness 2 → Hauptlast ca. −5 %.'); } }
  return out;
}

/* ---------- Einheit zusammenstellen (Spezifikation 5) ---------- */
const EQUIP_LABEL={ barbell:'Langhantel', rack:'Rack', ssb:'Safety Squat Bar', trap_bar:'Trap Bar', dumbbell:'Kurzhanteln', kettlebell:'Kettlebell', bench:'Bank', box:'Box',
  medball:'Medizinball', wall:'Wurfwand', landmine:'Landmine', pull_up_bar:'Klimmzugstange', cable:'Kabelzug', lat_pulldown:'Latzug', foot_anchor:'Fußfixierung (Nordics)',
  belt_squat:'Belt Squat', leg_curl:'Beinbeuger', plate:'Hantelscheibe', band:'Band', back_extension_bench:'Rückenstrecker-Bank', step:'Stufe', dip_bars:'Dip-Barren', dip_belt:'Dip-Gürtel' };
const REGION_LABEL={ knee:'Knie', hip:'Hüfte', lower_back:'unterer Rücken', hamstrings:'Oberschenkel hinten', adductors:'Leiste/Adduktoren', ankle:'Sprunggelenk', calf:'Wade', achilles:'Achillessehne',
  shin:'Schienbein', shoulder:'Schulter', elbow:'Ellbogen', wrist:'Handgelenk', neck:'Nacken', trunk:'Rumpf', grip:'Griff/Hand' };
function metricOf(ex, slot){ if(ex.pattern==='jump'||ex.pattern==='jump_loaded') return ex.pattern==='jump_loaded'?'kraft':'sprung';
  if(/ m$/.test(slot.doseTxt||'')) return 'distanz'; if(/ s(\/S)?$/.test(slot.doseTxt||'')) return 'zeit'; return 'kraft'; }
function repsNum(txt){ const m=String(txt).match(/\d+/); return m?Number(m[0]):0; }
function perSide(txt){ return /\/S$/.test(String(txt)); }
function slotSec(x){ const cond=x.slot&&x.slot.cond; const work = cond ? repsNum(x.reps)*cond : x.role==='power'?15:(x.role==='main'?45:40); const per=perSide(x.reps)?2:1;
  const ramp = (x.role==='main' && x.method!=='bodyweight_reps') ? 240 : (x.method==='velocity' ? 180 : 0);   // Aufwärmsätze vor Hauptübungen und Gewichtheber-Übungen
  return x.sets*work*per + Math.max(0,x.sets-1)*((x.rest[0]+x.rest[1])/2) + 120 + ramp; }   // + Umbau/Wechsel
function contactsOf(x){ const e=REF.exMap[x.dbId]; const c=e?e.contacts_per_rep:0; return c? x.sets*repsNum(x.reps)*(perSide(x.reps)?2:1)*c : 0; }

function plBuild(inp){
  const due=plDue(inp.date); const b=due.block;
  const nx=!b ? plCurrentBlock(inp.date) : null; const nf=nx?plFirstSession(nx):null;
  if(!b || !inp.tpl) return { due, items:[], dropped:[], notes:[], error: !b ? (due.phase ? 'Für '+due.phase.name+' konnte AOS noch keinen Block planen (Übungsdatenbank noch nicht geladen).'
      : (nx ? '„'+nx.name+'“ startet am '+WD_LONG[weekdayOf(nx.start)]+', '+fmtDate(nx.start)+(nf?'. Erste Einheit: '+nf.tpl+' am '+WD_LONG[weekdayOf(nf.date)]+', '+fmtDate(nf.date)+' – stell oben das Datum um, um sie vorab anzusehen.':'.') : 'Für dieses Datum gibt es keinen Block im Plan.')) : 'In dieser Woche ist keine Einheit mehr offen.' };
  const t=plTemplate(b, inp.tpl); const week=due.week; const cap=plCap(b);
  const rules=REF.plan.rules||{}; const thr=rules.pain_threshold||3;
  let pain=inp.pain||0, regions=(inp.regions||[]).slice(); const rd=inp.readiness;
  // Spielwoche (T20): Abstand zum Spiel, Beschwerden aus dem Spiel wirken wie ein Check-in (bis 3 Tage danach)
  const GN=gameNear(inp.date); const gl=GN.prev?gameLog(GN.prev):null; const gameAfter=GN.after; const AR=apReq(); const dSchwer=Math.ceil(AR.schwerH/24)-1, dHart=Math.ceil(AR.hartH/24)-1;   // Anforderungsprofil: 48 h / 72 h
  const gameHardY=gameHard(gl) && gameAfter!=null && gameAfter<=dHart;
  const gamePain = gl && gl.status==='absolviert' && (gl.pain||0)>=thr && gameAfter!=null && gameAfter<=3;
  if(gamePain){ pain=Math.max(pain, gl.pain); (gl.regions||[]).forEach(r=>{ if(!regions.includes(r)) regions.push(r); }); }
  const gameDay=GN.md===0, gameEve=GN.md===1, gameNext=gameAfter!=null && gameAfter>=1 && gameAfter<=dSchwer && !gameDay;
  // Gesamtbelastung (T19): letzte 7 Tage gegen den Wochenschnitt der letzten 4 Wochen
  const LR=loadRatio(inp.date); const lrUp=!!(LR && LR.ratio>LOAD_UP), lrUp2=!!(LR && LR.ratio>LOAD_UP2);
  const painOn = pain>=thr;
  const legPain = painOn && regions.some(r=>(rules.leg_regions||[]).includes(r));
  const notes=[], dropped=[], items=[];
  const fieldToday=fieldActive(inp.date); const fc=fieldCfg();
  const ydLog=fieldLog(addDays(inp.date,-1)); const fieldYest=fieldHard(ydLog);
  if(fieldToday) notes.push('Heute '+(fc.time||'')+' '+(fc.name||'Feldtraining')+' (ca. '+(fc.duration_min||90)+' min): Power/Sprünge und Zusatzübungen je −1 Satz, optionale Übungen entfallen, Hauptübungen ab 4 Sätzen −1 Satz.');
  if(fieldYest) notes.push('Gestern hartes Feldtraining ('+fieldSummary(ydLog).replace('✓ ','')+'): intensive Sprünge entfallen heute.');
  if(gameDay) notes.push('Heute ist Spieltag: kein Krafttraining. Nur Aufwärmen mit dem Team.');
  else if(gameEve) notes.push('Morgen Spiel: nur kurze Aktivierung (2 Power-Übungen, wenige Wdh, volle Pausen), kein schweres Heben.');
  else if(gameNext) notes.push((gameAfter===1?'Gestern Spiel':'Spiel vor '+gameAfter+' Tagen')+': Regeneration – nur leichte Ergänzung und Prehab, keine Power-, Sprint- und Hauptübungen (erst '+AR.schwerH+' h nach dem Spiel).');
  else if(gameHardY) notes.push('Hartes Spiel am '+WD[weekdayOf(GN.prev)]+' ('+gameSummary(gl)+'): Sprünge, Umsetzen und Sprints erst '+AR.hartH+' h nach dem Spiel, Hauptübungen 1 Satz weniger.');
  if(gamePain) notes.push('Beschwerden aus dem Spiel ('+(gl.regions||[]).map(r=>REGION_LABEL[r]||r).join(', ')+') berücksichtigt.');
  if(lrUp) notes.push('Belastung der letzten 7 Tage '+Math.round(LR.acute)+' AU = '+Math.round(LR.ratio*100)+' % des Wochenschnitts der letzten 4 Wochen ('+LR.chronic+' AU)'+
    ' → AOS entlastet: '+(lrUp2?'Hauptübungen und ':'')+'Power/Ergänzung je 1 Satz weniger, optionale Übungen entfallen'+(lrUp2?', keine Steigerungen':'')+'. Zu schnelle Steigerungen erhöhen das Verletzungsrisiko.');
  const locObj=inp.loc?locById(inp.loc):null; const locR=locObj?locParse(locObj.text):null;
  if(locObj && locR && !locR.empty) notes.push('Ort '+locObj.name+': '+locSummary(locObj)+'. Übungen, die dort nicht gehen, werden ersetzt oder weggelassen.');
  const dlSig = inp.date>=todayISO() ? deloadSignals() : []; const deload = dlSig.length>=2;
  const noIncrease = painOn ? 'Beschwerden '+pain+'/10' : (rd!=null && rd<=2 ? 'Readiness '+rd : (deload ? 'automatische Entlastung' : (lrUp2 ? 'Belastung stark gestiegen' : (gameEve||gameNext ? 'Spielwoche' : ''))));
  if(deload) notes.push('Automatische Entlastung (Erholungssignale: '+dlSig.join('; ')+'): ca. 40 % weniger Sätze, keine Steigerungen. Sobald die Signale weg sind, geht es normal weiter.');
  ((b.week_notes||{})[week]||[]).forEach(n=>notes.push(n));
  if(rd===1) notes.push('Readiness 1: Empfehlung ist eine Recovery-/Technik-Einheit oder Pause. Falls du trotzdem trainierst, ist die Einheit unten stark reduziert.');
  if(painOn) notes.push('Beschwerden '+pain+'/10'+(regions.length?' ('+regions.map(r=>REGION_LABEL[r]||r).join(', ')+')':'')+': Übungen, die diese Region belasten, werden ersetzt oder weggelassen. Keine Steigerungen. AOS stellt keine Diagnose.');
  const recentUse = slotId=>{ const s=plSessions().filter(x=>x.planner.blockId===b.id && isDone(x) && sessionDate(x)<inp.date).sort((a,c)=>sessionDate(a)<sessionDate(c)?1:-1);
    for(const x of s){ const pe=(x.plan||[]).find(p=>p.planner&&p.planner.slotId===slotId); if(pe) return pe.planner.dbId; } return null; };

  // Weniger Einheiten in dieser Woche → Wochenumfang auf die verbleibenden Einheiten verteilt (plWeekPlan)
  let slots=t.slots.slice(); const wp=plWeekPlan(b, week); let redist=null;
  if(wp.redistributed && wp.assign[t.id]){
    const rank={ power:0, main:1, assistance:2, optional:3 };
    slots=wp.assign[t.id].map((x,i)=>Object.assign({}, x.sl, { from:x.from, _i:i }))
      .sort((a,z)=>(rank[a.role]??9)-(rank[z.role]??9) || plSeq(a)-plSeq(z) || (a.from?1:0)-(z.from?1:0) || a._i-z._i);
    redist={ mark:'\u0000redist' }; notes.push(redist.mark);   // Platzhalter: das Aufwärmen wird später vorne eingefügt
  }
  slots.forEach(slot=>{
    const d=(slot.dose||{})[week]; if(!d){ return; }
    if(slot.role==='optional' && fieldToday){ dropped.push({ slot, why:'optional – heute abends Feldtraining' }); return; }
    if(gameDay){ dropped.push({ slot, why:'Spieltag' }); return; }
    if(gameEve && slot.role!=='power'){ dropped.push({ slot, why:'Vortag Spiel – nur Aktivierung' }); return; }
    if(gameNext && (slot.role==='power'||slot.role==='main')){ dropped.push({ slot, why:'Tag nach dem Spiel – Regeneration' }); return; }
    if(slot.role==='optional' && lrUp && !gameNext){ dropped.push({ slot, why:'optional – Belastung stark gestiegen' }); return; }
    if(slot.role==='optional' && !(rd==null || rd>=4)){ dropped.push({ slot, why:'optional – nur bei Readiness 4–5' }); return; }
    // Kandidaten: Ausstattung, Beschwerden, Kontinuität (5.2)
    let cands=slot.candidates.map(id=>REF.exMap[id]).filter(Boolean);
    // Ersatzübungen aus der Datenbank nur nachrangig (greifen, wenn der Ort die geplanten Übungen ausschließt)
    if(locR && !locR.empty){ const ids=new Set(cands.map(e=>e.id)); cands.slice().forEach(e=>(e.substitutes||[]).forEach(id=>{ const x=REF.exMap[id]; if(x && !ids.has(id) && (!x.phases || !due.phase || x.phases.includes(due.phase.id))){ ids.add(id); cands.push(x); } })); }
    const filt=[], skipWhy=[];
    cands.forEach(e=>{
      const lb=locBlocks(e, locR); if(lb){ if(slot.candidates.includes(e.id)) skipWhy.push(e.name_de+': '+lb+' ('+locObj.name+')'); return; }
      const miss=(e.equipment||[]).filter(q=>(inp.noEquip||[]).includes(q));
      if(miss.length){ skipWhy.push(e.name_de+': '+miss.map(q=>EQUIP_LABEL[q]||q).join(', ')+' nicht verfügbar'); return; }
      const hit=painOn ? (e.regions||[]).filter(r=>regions.includes(r)) : [];
      if(hit.length){ skipWhy.push(e.name_de+' belastet '+hit.map(r=>REGION_LABEL[r]||r).join(', ')); return; }
      if(fieldYest && (e.pattern==='jump'||e.pattern==='jump_loaded')){ skipWhy.push(e.name_de+': gestern hartes Feldtraining'); return; }
      if(gameHardY && (e.pattern==='jump'||e.pattern==='jump_loaded'||e.pattern==='olympic'||e.pattern==='sprint'||e.pattern==='cod')){ skipWhy.push(e.name_de+': hartes Spiel vor '+gameAfter+' Tagen (erst nach '+AR.hartH+' h)'); return; }
      if(gameEve && (e.pattern==='olympic'||e.pattern==='jump_loaded'||e.fatigue==='H')){ skipWhy.push(e.name_de+': zu schwer für den Vortag'); return; }
      if(legPain && (e.pattern==='jump'||e.pattern==='jump_loaded')){ skipWhy.push(e.name_de+': intensive Sprünge entfallen bei Beschwerden in Bein/Hüfte/Leiste'); return; }
      filt.push(e);
    });
    if(!filt.length){ dropped.push({ slot, why: skipWhy.join('; ')||'keine passende Übung' }); return; }
    const prev=recentUse(slot.id);
    const ex = (prev && filt.find(e=>e.id===prev)) || filt[0];
    const reasons=[];
    if(ex.id===slot.candidates[0] && slot.why) reasons.push('Warum diese Übung: '+slot.why);
    if(ex.id!==slot.candidates[0]) reasons.push('Ersatz für '+(REF.exMap[slot.candidates[0]]?REF.exMap[slot.candidates[0]].name_de:slot.candidates[0])+(skipWhy.length?' ('+skipWhy.join('; ')+')':' (im Block bisher so gemacht)')+'.');
    let sets=d[0], reps=d[1];
    if(slot.from) reasons.unshift('Aus '+slot.from+' übernommen (diese Woche weniger Einheiten).');
    if(ex.pattern==='sprint' && (ex.role==='field'||ex.role==='conditioning')) reasons.push(sprintThrTxt());
    const x={ slot, from:slot.from||null, slotId:slot.id, dbId:ex.id, ex, role:slot.role, prio:slot.prio, method:slot.method, sets, reps, rest:slot.rest||[60,90], rpe:((slot.rpe_wave||{})[week]!=null ? fmtNum(slot.rpe_wave[week]) : (slot.rpe||'')), reasons, note:slot.note||'', alternatives: filt.filter(e=>e.id!==ex.id).map(e=>e.name_de) };
    // Readiness (7)
    if(fieldToday){ const lim = x.role==='main' ? 4 : 2;
      if(['power','assistance','main'].includes(x.role) && x.sets>=lim){ x.sets--; reasons.push('Abends Feldtraining → 1 Satz weniger.'); } }
    if(rd!=null && rd<=3 && x.role==='assistance' && x.sets>1){ x.sets--; reasons.push('Readiness '+rd+' → 1 Satz weniger.'); }
    if(rd!=null && rd<=2 && x.role==='power'){ const n=Math.max(1, Math.round(x.sets*0.75)); if(n<x.sets){ reasons.push('Readiness '+rd+' → Power-Volumen ca. −25 % ('+x.sets+' → '+n+' Sätze).'); x.sets=n; } }
    if(slot.grip && inp.grip && x.sets>1){ x.sets--; reasons.push('Griff ermüdet → 1 Satz weniger.'); }
    if(gameEve && x.sets>2){ reasons.push('Vortag Spiel → '+x.sets+' → 2 Sätze, volle Pausen.'); x.sets=2; }
    if(gameNext && x.sets>2){ reasons.push('Regeneration nach dem Spiel → 2 lockere Sätze.'); x.sets=2; }
    if(gameHardY && !gameNext && x.role==='main' && x.sets>2){ x.sets--; reasons.push('Hartes Spiel → 1 Satz weniger.'); }
    if(lrUp && !gameEve && !gameNext){ if(['power','assistance'].includes(x.role) && x.sets>=2){ x.sets--; reasons.push('Belastung stark gestiegen → 1 Satz weniger.'); }
      else if(lrUp2 && x.role==='main' && x.sets>=3){ x.sets--; reasons.push('Belastung sehr stark gestiegen → 1 Satz weniger.'); } }
    // Last
    const L=plLoad(slot, ex.id, { date:inp.date, cap, block:b, readiness:rd, noIncrease, week, reps:repMin(String(reps)) });
    x.load=L; x.loadKg=L.kg; L.reasons.forEach(r=>reasons.push(r));
    if(L.suggest){ x.loadKg=L.suggest.kg; x.increased=true; if(L.suggest.resetReps) x.reps=String(x.reps).replace(/^\d+(–\d+)?/, String(L.suggest.resetReps));
      reasons.push('Steigerung auf '+fmtNum(L.suggest.kg)+' kg (+'+fmtNum(L.suggest.kg-L.kg)+')'+(/deutlich leichter/.test(L.suggest.basis)?' – letzte Einheit deutlich leichter als geplant, doppelter Schritt':' – Vorgabe letztes Mal sauber geschafft')+'.'); }
    if(slot.backoff && slot.backoff[week] && x.loadKg!=null && x.sets>=2){ const tg=(slot.rpe_wave||{})[week]; const pct=plBackoffPct(ex.id, inp.date, tg);
      x.backoffPct=pct; x.backoffKg=roundDown(x.loadKg*pct, plInc(ex.id));
      reasons.push('Top-Satz + Back-off: Satz 1 '+fmtNum(x.loadKg)+' kg'+(tg!=null?' @ RPE '+fmtNum(tg):'')+', Sätze 2–'+x.sets+' '+fmtNum(x.backoffKg)+' kg ('+Math.round(pct*100)+' % vom Top-Satz'+(pct!==0.9?', angepasst an deine letzten Back-off-Sätze':'')+').'); }
    x.perHand=perHand(ex.id);
    items.push(x);
  });

  if(gameEve) while(items.length>2){ const x=items.pop(); dropped.push({ slot:x.slot, why:'Vortag Spiel – höchstens 2 Aktivierungsübungen' }); }
  if(deload) items.forEach(x=>{ const n=Math.max(1, Math.round(x.sets*0.6)); if(n<x.sets){ x.reasons.push('Automatische Entlastung → '+x.sets+' → '+n+' Sätze.'); x.sets=n; } });
  // Wiedereinstieg nach Pause (19.4, CSCCa/NSCA): IRV je Übung begrenzen, Kondition −50/−30 %, kein Finisher, Kontakte gedeckelt
  const RE=(!entryInfoActive(inp.date)) ? returnMode(inp.date) : null; let reLim=null;
  if(RE){ notes.push('Wiedereinstieg nach mind. 2 Wochen Pause – Woche '+RE.week+' (NSCA/CSCCa): Umfang je Übung begrenzt, Kondition '+Math.round((1-(RE.kondition||1))*100)+' % weniger, Pausen mindestens '+(RE.pause_min_verhaeltnis||'1:3')+', kein Finisher.');
    reLim=RE.kontakte_max||null;
    for(let i=items.length-1;i>=0;i--){ const x=items[i];
      if(x.slot && x.slot.finisher){ items.splice(i,1); dropped.push({ slot:x.slot, why:'Wiedereinstieg nach Pause – kein Finisher' }); continue; }
      if(x.ex.role==='conditioning' && RE.kondition){ const n=Math.max(1, Math.round(x.sets*RE.kondition)); if(n<x.sets){ x.reasons.push('Wiedereinstieg: Kondition '+x.sets+' → '+n+' Sätze.'); x.sets=n; } continue; }
      const reps=repMin(String(x.reps)); if(!reps) continue;
      const e=x.loadKg!=null ? (plE1RM(x.dbId, inp.date)||plTestE1RM(x.dbId, inp.date)) : null;
      const rm=String(x.rpe||'').match(/[\d,]+(?=\s*$)/); const rpeT=rm?num(rm[0]):null;
      const pct=e&&e.kg>0 ? Math.min(1, x.loadKg/e.kg) : (rpeT!=null ? pctRM(reps, rpeT) : null); if(pct==null) continue;
      const mx=x.ex.pattern==='olympic' ? (RE.irv_oly_max||25) : (RE.irv_max||30); const s0=x.sets;
      while(x.sets>1 && x.sets*reps*pct>mx) x.sets--;
      if(x.sets<s0) x.reasons.push('Wiedereinstieg: höchstens '+mx+' Belastungseinheiten (Sätze × Wdh × %1RM) → '+s0+' → '+x.sets+' Sätze.'); } }
  // Aufwärmen (R1): Vorlage passend zur Einheit, Sprungkontakte zählen mit
  const W1=gmUse('R1_aufwaermen'); let warmup=null;
  if(W1 && items.length && !gameDay){ warmup=plWarmup(W1, t, inp.date); notes.unshift(warmup.text); }
  const wuC=warmup?warmup.contacts:0;
  // Kontakte gegen Blocklimit (6.5) – autonom kürzen
  const lim=(l=>reLim&&(!l||reLim<l)?reLim:l)(((b.limits||{}).contacts_per_session||[])[1]);
  const cSum=()=>wuC+items.reduce((a,x)=>a+contactsOf(x),0);
  if(lim){ for(let i=items.length-1; i>=0 && cSum()>lim; i--){ const x=items[i]; while(contactsOf(x)>0 && x.sets>1 && cSum()>lim){ x.sets--; x.reasons.push('Bodenkontakte über dem Blocklimit '+lim+' → 1 Satz weniger.'); } } }

  // Kontrastpaare (R4): schwere Hauptübung, direkt danach Sprung/Wurf mit gleichem Muster
  // Abwägung (18.1): belastende Muster (Back-off, Kontrast, Finisher) nach Priorität bis zum Budget der Einheit; Rest entfällt heute mit Begründung
  const GMM=gmMeta(); const lowRd=rd!=null && rd<=(GMM.readiness_niedrig!=null?GMM.readiness_niedrig:2);
  const gmMax=lowRd ? (GMM.max_bei_niedriger_readiness!=null?GMM.max_bei_niedriger_readiness:1) : (GMM.max_belastende_muster_pro_einheit!=null?GMM.max_belastende_muster_pro_einheit:2);
  const phId=due.phase&&due.phase.id; const bwK=bwNow();
  const K4=gmUse('R4_kontrastpaare', { phase:phId, readiness:rd }); const kStrong=x=>{ const m=(K4&&K4.kraft_min_bw||{})[x.ex.pattern]; if(!m || !bwK) return true;
    const e=plE1RM(x.dbId, inp.date)||plTestE1RM(x.dbId, inp.date); return !e || e.kg/bwK>=m; };
  const gmOn=[]; const gmSkip=[]; const pr=k=>(GM(k)||{}).prio||9;
  if(items.some(x=>x.backoffKg!=null)) gmOn.push('R2_topsatz_backoff');
  const kOk=K4 && !deload && !gameEve && !gameNext && !painOn;
  if(kOk) gmOn.push('R4_kontrastpaare');
  const fin=items.find(x=>x.slot&&x.slot.finisher);
  if(fin){ if(lowRd || painOn || deload){ items.splice(items.indexOf(fin),1); dropped.push({ slot:fin.slot, why:'Finisher entfällt: '+(lowRd?'niedrige Readiness':painOn?'Beschwerden':'Entlastung') }); } else gmOn.push('R9_finisher'); }
  gmOn.sort((a,z)=>pr(a)-pr(z)); const gmKeep=new Set(gmOn.slice(0,gmMax));
  gmOn.filter(k=>!gmKeep.has(k)).forEach(k=>{ gmSkip.push(k);
    if(k==='R2_topsatz_backoff') items.forEach(x=>{ if(x.backoffKg!=null){ delete x.backoffKg; delete x.backoffPct; x.reasons=x.reasons.filter(r=>!/^Top-Satz \+ Back-off/.test(r)); } });
    if(k==='R9_finisher' && fin && items.includes(fin)){ items.splice(items.indexOf(fin),1); dropped.push({ slot:fin.slot, why:'Abwägung: höchstens '+gmMax+' zusätzliche Reize je Einheit' }); } });
  const GM_NAME={ R2_topsatz_backoff:'Back-off-Sätze', R4_kontrastpaare:'Kontrastpaare', R9_finisher:'Finisher' };
  if(gmSkip.length) notes.push('Abwägung: heute '+gmSkip.map(k=>GM_NAME[k]).join(' und ')+' weggelassen – höchstens '+gmMax+' zusätzliche Reize je Einheit'+(lowRd?' bei niedriger Readiness':'')+'.');
  if(kOk && gmKeep.has('R4_kontrastpaare')){ let kn=0;
    [['squat',['jump']],['horizontal_push',['throw','horizontal_push']]].forEach(([mp,pp])=>{
      const a=items.find(x=>x.role==='main' && x.method==='wave' && x.ex.pattern===mp && !x.pair); if(!a || !kStrong(a)) return;
      const bb=items.find(x=>x!==a && x.role==='power' && !x.pair && pp.includes(x.ex.pattern) && x.ex.pattern!=='jump_loaded'); if(!bb) return;
      const id='K'+(++kn); a.pair=id; bb.pair=id; a.kontrast=true; bb.kontrast=true; const [r0,r1]=K4.runden||[3,5];
      const n=Math.max(r0, Math.min(r1, a.sets)); if(bb.sets!==n){ bb.reasons.push('Kontrastpaar: '+n+' Runden wie '+a.ex.name_de+'.'); bb.sets=n; }
      if(lim){ while(cSum()>lim && bb.sets>r0){ bb.sets--; } }
      items.splice(items.indexOf(bb),1); items.splice(items.indexOf(a)+1,0,bb); }); }
  // Zeitbudget (8): höchstens die Zeit pro Einheit aus dem Profil, effizient gekürzt (plFit)
  const limitMin=sessionLimit(inp.avail);
  const fit=plFit(items, limitMin, (b.warmup_min||rules.warmup_min||7), dropped);
  if(fit.steps.length) notes.push('Zeit: höchstens '+limitMin+' min → '+fit.steps.map(x=>/^weggelassen/.test(x)?(n=>n+(n===1?' Übung':' Übungen')+' weggelassen (siehe unten)')(x.split(',').length):x).join(', ')+'.'+(fit.over?' Die Grundübungen bleiben, deshalb ca. '+fit.min+' min.':''));
  if(redist){ const ext=items.filter(x=>x.from); const src=[...new Set(ext.map(x=>x.from))];
    notes[notes.indexOf(redist.mark)]='Diese Woche '+wp.count+' statt '+wp.full+' Einheiten: AOS verteilt den ganzen Wochenumfang neu auf die verbleibenden Einheiten, jede höchstens '+sessionMax()+' min.'+
      (ext.length?' Hier dazu aus '+src.join(', ')+': '+ext.map(x=>x.ex.name_de).join(', ')+'.':''); }
  const E8=gmUse('R8_emom');
  items.forEach(x=>{ if(!x.pair) return; const y=items.find(z=>z!==x && z.pair===x.pair); if(!y) return; const first=items.indexOf(x)<items.indexOf(y);
    if(x.kontrast){ const pz=(K4&&K4.pause_dazwischen_s)||[20,60];
      const pzT=pz[1]>=120 ? fmtSec(pz[0])+'–'+fmtSec(pz[1])+' min' : pz[0]+'–'+pz[1]+' s';
      const fill=((K4&&K4.pause_fuellen)||[]).map(id=>REF.exMap&&REF.exMap[id]?REF.exMap[id].name_de:null).filter(Boolean);
      x.reasons.unshift(first ? 'Kontrastpaar mit '+y.ex.name_de+': nach jedem Satz '+pzT+' Pause'+(fill.length?' (in der Pause locker '+fill.slice(0,2).join(' oder ')+')':'')+', dann '+y.ex.name_de+' maximal explosiv, danach volle Pause.' : 'Kontrastpaar: '+(pz[1]>=120?'nach der Pause':'direkt')+' nach '+y.ex.name_de+', jede Wdh maximal explosiv, danach volle Pause.');
      if(first) x.rest=pz.slice(); return; }
    x.reasons.unshift('Supersatz mit '+y.ex.name_de+': abwechselnd je 1 Satz, '+(first?'kurz wechseln, Pause erst nach '+y.ex.name_de+'.':'danach Pause.')+(E8&&!first?' Takt: EMOM '+fmtSec(E8.intervall_s||120)+' – alle '+fmtSec(E8.intervall_s||120)+' min eine Runde starten, der Timer zählt bis zur nächsten Runde.':''));
    if(first) x.rest=[20,30]; else if(E8) x.emom=E8.intervall_s||120; });
  const est=()=>plEst(items, (b.warmup_min||rules.warmup_min||7));
  // Validierung (9)
  const valid=[];
  if(lim && cSum()>lim) valid.push('Bodenkontakte '+cSum()+' über dem Limit '+lim+'.');
  items.forEach(x=>{ const m=String(x.rpe).match(/[\d,]+(?=\s*$)/); if(m && num(m[0])>cap) valid.push(x.ex.name_de+': Ziel-RPE über dem Cap.'); });
  restWarnings().forEach(w=>notes.push(w));
  return { due, tpl:t, block:b, week, cap, items, dropped, notes, valid, warmup, contacts:cSum(), estMin:est(), estRaw:plEst(items, (b.warmup_min||rules.warmup_min||7), true), limitMin, inp };
}

/* Plan → Einheit im App-Format (Snapshot inkl. Eingaben und Begründungen, Spezifikation 10) */
function plToSession(P){
  const b=P.block, t=P.tpl, date=P.inp.date;
  const plan=P.items.map(x=>({
    id:uid('ex'), name:x.ex.name_de, variant:'', sets:x.sets, reps:x.reps, loadKg:x.loadKg, backoffKg:x.backoffKg!=null?x.backoffKg:undefined, backoffPct:x.backoffPct||undefined,
    loadNote: x.load.calibrate ? 'kalibrieren' : (x.loadKg==null ? (x.load.text||'') : (x.perHand?'je Hand':'')),
    rpeTarget:x.rpe, rest:x.rest[0]===x.rest[1] ? x.rest[0]+' s' : x.rest[0]+'–'+x.rest[1]+' s',
    metric:metricOf(x.ex, Object.assign({doseTxt:x.reps}, x.slot)), positionTag:'allgemein', equipment:[], alternatives:x.alternatives.map(n=>({name:n, note:''})),
    notes:[x.note].concat(x.reasons).filter(Boolean).join(' '),
    planner:{ dbId:x.dbId, slotId:x.slotId, method:x.method, role:x.role, fastCheck:x.method==='velocity', range:x.slot.range||null, pair:x.pair||null, kontrast:!!x.kontrast, emom:x.emom||null }
  }));
  return { id:uid('ses'), blockId:b.id, dayId:null, name:plTplName(b, t.id, null, P.items.map(x=>x.from).filter(Boolean)), focus:t.goal||'', plannedDate:date, week:mondayOf(date),
    status:'geplant', location:'', plan, dayVersion:null, log:null, skipReason:'', moves:[], createdAt:new Date().toISOString(),
    planner:{ planVersion:REF.plan.version, blockId:b.id, phase:P.due.phase?P.due.phase.id:null, week:P.week, wave:P.due.wave, templateId:t.id, cap:P.cap,
      checkin:{ readiness:P.inp.readiness, sleep:P.inp.sleep, pain:P.inp.pain, regions:P.inp.regions, avail:P.inp.avail, grip:!!P.inp.grip, noEquip:P.inp.noEquip, loc:P.inp.loc||null, locName:(P.inp.loc&&locById(P.inp.loc)||{}).name||null },
      notes:P.notes, warmup:P.warmup?{ general:P.warmup.general, specific:P.warmup.specific, contacts:P.warmup.contacts }:null, merged:P.items.filter(x=>x.from).map(x=>x.slotId), dropped:P.dropped.map(d=>({ slot:d.slot.id, why:d.why })), contacts:P.contacts, estMin:P.estMin, estRaw:P.estRaw, generatedAt:new Date().toISOString() } };
}

/* ===== AOS – Ernährung (Nutrition-Spezifikation) =====
   Ernährungsregeln (planner/nutrition.json), Lebensmittel- und Rezeptdatenbank pflegt das private Datenrepo (über Supabase).
   Gespeichert werden nur die Eingaben des Athleten: Mahlzeiten (nutrition.meals, Format v2), Tageseinstellungen (nutrition.dayOverrides),
   Bewertungen und eigene Lebensmittel (nutrition.items). Keine Bewertung von Essen, Abweichungen werden neutral angezeigt. */

const NUT = ()=>REF.nut;
const MAC = { P:'protein_g', K:'carbs_g', F:'fat_g' };
const r5 = x=>Math.round(x/5)*5;
const r10 = x=>Math.round(x/10)*10;
function nutDayCfg(date){ const v=(S.nutrition.dayOverrides||{})[date]; return (v && typeof v==='object') ? v : {}; }
/* ---------- Tagestyp, Gewicht, Ziele (4, 5, 6.4) ---------- */
/* ---------- Automatische Kalorienanpassung (Spezifikation 4.4) – AOS entscheidet selbst, wöchentlich montags ----------
   Gewicht ist die Leitplanke (7-Tage-Schnitt), Leistung entscheidet mit. Nach jeder Änderung 14 Tage Pause.
   Anpassung immer über Kohlenhydrate: +30 g ≈ +120 kcal, −25 g ≈ −100 kcal. */
function bwAvg(date){ const w=S.bodyweight.filter(b=>b.date && b.kg!=null && b.date<=date && daysBetween(b.date,date)<7); return w.length>=2 ? w.reduce((a,b)=>a+b.kg,0)/w.length : null; }
function nutCorridor(){ const N=NUT(); if(Array.isArray(N.weight_corridor)) return N.weight_corridor; const t=S.profile&&S.profile.targetWeightKg; return t ? [t-1.5, t+1.5] : null; }
function nutAdjust(date){
  const out={ train:0, rest:0, hist:[] }; const dated=S.bodyweight.filter(b=>b.date&&b.kg!=null).map(b=>b.date).sort(); if(!dated.length || !REF.nut) return out;
  const cor=nutCorridor(); const maxGain=(NUT().max_gain_pct_week||0.25)/100; let last=null;
  for(let d=mondayOf(addDays(dated[0],14)); d<=date; d=addDays(d,7)){
    if(last && daysBetween(last,d)<14) continue;
    const a0=bwAvg(addDays(d,-1)), a1=bwAvg(addDays(d,-8)), a2=bwAvg(addDays(d,-15)); if(a0==null||a1==null) continue;
    const rd=loggedSessions().filter(s=>sessionDate(s)<d && s.planner).slice(-3).map(s=>s.log.form!=null?s.log.form:(s.planner.checkin||{}).readiness).filter(v=>v!=null);
    const lowRd=rd.length===3 && rd.reduce((x,y)=>x+y,0)/3<=2.5;
    let dT=0, dR=0, why='';
    if(cor && a0<cor[0]){ dT=30; dR=30; why='7-Tage-Schnitt '+fmtNum(Math.round(a0*10)/10)+' kg unter dem Korridor ('+fmtNum(cor[0])+'–'+fmtNum(cor[1])+' kg)'; }
    else if(a2!=null && a0<a1 && a1<a2){ dT=30; dR=30; why='Gewicht 2 Wochen in Folge gesunken ('+fmtNum(Math.round(a2*10)/10)+' → '+fmtNum(Math.round(a0*10)/10)+' kg)'; }
    else if(lowRd && a0<=a1){ dT=40; why='Tagesform niedrig bei stabilem oder fallendem Gewicht – mehr Kohlenhydrate an Trainingstagen'; }
    else if(cor && a0>cor[1]){ dR=-25; why='7-Tage-Schnitt '+fmtNum(Math.round(a0*10)/10)+' kg über dem Korridor'; }
    else if((a0-a1)/a1>maxGain){ dR=-25; why='Zunahme '+fmtNum(Math.round((a0-a1)*10)/10)+' kg/Woche – schneller als '+fmtNum(maxGain*100)+' %'; }
    if(!dT && !dR) continue;
    const nT=Math.max(-50,Math.min(100,out.train+dT)), nR=Math.max(-50,Math.min(100,out.rest+dR)); if(nT===out.train && nR===out.rest) continue;
    out.hist.push({ date:d, dT:nT-out.train, dR:nR-out.rest, why }); out.train=nT; out.rest=nR; last=d;
  }
  return out;
}
function nutWeight(date){
  const dated=S.bodyweight.filter(b=>b.date && b.date<=date && b.kg!=null).sort((a,b)=>a.date<b.date?1:-1);
  const win=dated.filter(b=>daysBetween(b.date,date)<7);
  if(win.length) return { kg:win.reduce((a,b)=>a+b.kg,0)/win.length, basis:win.length>1?'7-Tage-Schnitt aus '+win.length+' Messungen':'Messung vom '+fmtDate(win[0].date), provisional:win.length<3 };
  if(dated.length) return { kg:dated[0].kg, basis:'letzte Messung '+fmtDate(dated[0].date)+' (älter als 7 Tage)', provisional:true };
  const any=S.bodyweight.find(b=>b.kg!=null);
  if(any) return { kg:any.kg, basis:'Ausgangswert ohne Datum', provisional:true };
  return { kg:NUT().weight_default_kg, basis:NUT().weight_default_note||'Standardwert', provisional:true };
}
function nutAutoType(date){ const r=nutAutoTypeGym(date);
  if(!fieldActive(date)) return r; const c=fieldCfg();
  if(r.type==='rest') return { type:'field', why:(c.name||'Feldtraining')+' '+(c.time||'') };
  return { type:'gym_field', why:r.why+' + '+(c.name||'Feldtraining')+' '+(c.time||'') }; }
function nutAutoTypeGym(date){
  const map=NUT().template_day_type||{};
  const s=S.sessions.find(x=>x.planner && x.status!=='ausgelassen' && (sessionDate(x)===date));
  if(s) return { type:map[s.planner.templateId]||'gym_upper', why:(isDone(s)?'Einheit ':'geplante Einheit ')+s.planner.templateId+' – '+s.name.replace(/^D\d – /,'') };
  if(REF.plan && date>=todayISO()){ const due=plDue(date); if(due.block && due.tpl && !due.offday) return { type:map[due.tpl]||'gym_upper', why:'laut Wochenplan '+due.tpl+' fällig' }; }
  return { type:'rest', why:'keine Einheit an diesem Tag' };
}
function nutTargets(date){
  const N=NUT(), cfg=nutDayCfg(date), auto=nutAutoType(date);
  const type=cfg.type||auto.type; const dt=N.day_types[type]||N.day_types.rest;
  const w=nutWeight(date);
  const P=r5(N.protein_g_per_kg*w.kg); let K=r5(dt.carb_g_per_kg*w.kg); const F=Math.round(dt.fat_g_per_kg*w.kg);
  const adj=nutAdjust(date); const adjK=type!=='rest' ? adj.train : adj.rest; if(adjK) K=Math.max(0, K+adjK);
  const en=N.entry; const entry=!!(en && date<=en.until && en.day_types.includes(type));
  if(entry) K=Math.max(0, K-en.carb_minus_g);
  const training=type!=='rest';
  const time = training ? (cfg.time||'morning') : 'rest';
  return { type, label:dt.label, auto, manual:!!cfg.type, w, P, K, F, kcal:r10(4*P+4*K+9*F), entry, time, training, adjK, adj };
}
function nutMealPlan(T){ const mp=NUT().meal_plans[T.time] || NUT().meal_plans.rest;
  return mp.map(s=>({ slot:s, P:Math.round(T.P*s.P), K:Math.round(T.K*s.K), F:Math.round(T.F*s.F) })); }
function nutMeal(date, slotId){ return (S.nutrition.meals||[]).find(m=>m.v===2 && m.date===date && m.slot===slotId) || null; }
/* ---------- Feldtraining (Team, Football-spezifisch, Inhalte vorgegeben) ----------
   Konfiguration in planner/plan.json → field { start, days, time, duration_min, name }. */
function fieldCfg(){ return (typeof REF!=='undefined' && REF.plan && REF.plan.field) || null; }
function fieldLog(date){ return (S.fieldLogs||[]).find(l=>l.date===date && l.kind!=='game') || null; }
function isFieldDay(date){ const c=fieldCfg(); if(!c || !date || date<c.start || (c.end && date>c.end)) return false; return (c.days||[]).includes(WDKEY[weekdayOf(date)]); }
function fieldActive(date){ if(!isFieldDay(date)) return false; const l=fieldLog(date); return !(l && l.status==='ausgefallen'); }
const FIELD_CONTACT = [['keiner','kein Kontakt'],['leicht','leicht'],['mittel','mittel'],['hoch','hoch']];
/* Feldtraining: nur die Intensität 1–5 (Inhalte gibt das Team phasengerecht vor, 03.12.2026).
   Für die Gesamtbelastung zählt sie als Anstrengung 2–10 (Session-RPE = Intensität × 2) über die geplante Dauer. */
const FIELD_INT=[[1,'sehr locker'],[2,'locker'],[3,'mittel'],[4,'hart'],[5,'sehr hart']];
function fieldInt(l){ return l ? (l.intensity || (l.rpe ? Math.max(1, Math.min(5, Math.round(l.rpe/2))) : null)) : null; }
function fieldHard(l){ return !!(l && l.status==='absolviert' && ((fieldInt(l)||0)>=4 || l.contact==='hoch')); }
function fieldSummary(l){ if(!l) return ''; if(l.status==='ausgefallen') return 'fand nicht statt';
  const i=fieldInt(l); return '✓ Intensität '+i+'/5 · '+((FIELD_INT.find(x=>x[0]===i)||[,''])[1]); }
/* ===== AOS – Gesamtbelastung und Spielwoche =====
   Belastung = Anstrengung (Session-RPE 1–10) × Minuten („AU“) aus Gym, Feldtraining und Spielen.
   Steigt die Belastung der letzten 7 Tage deutlich über den Schnitt der letzten 4 Wochen, entlastet AOS die nächste Einheit selbst.
   Spielwoche: Vortag nur Aktivierung, Tag danach Regeneration, nach einem harten Spiel keine intensiven Sprünge; Beschwerden aus dem Spiel wirken wie ein Check-in. */
const LOAD_UP=1.3, LOAD_UP2=1.5, LOAD_MIN_CHRONIC=150;
function sessLoad(s){ if(!s.log || !(s.log.durationMin>0)) return null; if(s.log.srpe) return s.log.srpe*s.log.durationMin;
  const rp=[]; (s.log.exercises||[]).forEach(e=>(e.sets||[]).forEach(x=>{ if(x.rpe!=null) rp.push(x.rpe); })); return rp.length?Math.round(s.log.durationMin*rp.reduce((a,b)=>a+b,0)/rp.length):null; }
function extLoad(l){ return (l && l.status==='absolviert' && l.rpe && l.durationMin) ? l.rpe*l.durationMin : null; }
function loadBetween(from, to){ let sum=0; const days=new Set();
  loggedSessions().forEach(s=>{ const d=sessionDate(s); if(d<from||d>to) return; const v=sessLoad(s); if(v){ sum+=v; days.add(d); } });
  (S.fieldLogs||[]).forEach(l=>{ if(l.date<from||l.date>to) return; const v=extLoad(l); if(v){ sum+=v; days.add(l.date); } });
  return { sum, days }; }
/* Verhältnis letzte 7 Tage zu Wochenschnitt der letzten 28 Tage (vor dem Datum). Erst ab 3 Wochen mit Daten. */
function loadRatio(date){ const a=loadBetween(addDays(date,-7), addDays(date,-1)); const c=loadBetween(addDays(date,-28), addDays(date,-1));
  const weeks=new Set([...c.days].map(d=>Math.floor(daysBetween(d,date)/7))); const chronic=c.sum/4;
  if(weeks.size<3 || chronic<LOAD_MIN_CHRONIC) return null;
  return { ratio:a.sum/chronic, acute:a.sum, chronic:Math.round(chronic) }; }
/* Spiele: Abstand zum nächsten und zum letzten Spiel */
function gameNear(date){ const G=apGames(); const next=G.find(d=>d>=date)||null; const prev=G.filter(d=>d<date).slice(-1)[0]||null;
  return { next, prev, md:next?daysBetween(date,next):null, after:prev?daysBetween(prev,date):null }; }
function gameLog(date){ return (S.fieldLogs||[]).find(l=>l.kind==='game' && l.date===date) || null; }
function gameHard(l){ return !!(l && l.status==='absolviert' && ((l.rpe||0)>=8 || l.contact==='hoch' || (l.snaps||0)>=50)); }
function gameSummary(l){ if(l.status==='ausgefallen') return 'nicht gespielt';
  return 'Anstrengung '+l.rpe+'/10'+(l.snaps!=null?' · '+l.snaps+' Snaps':'')+' · Kontakt '+((FIELD_CONTACT.find(x=>x[0]===l.contact)||[,l.contact])[1])+(l.pain>=3&&(l.regions||[]).length?' · Beschwerden: '+l.regions.map(r=>REGION_LABEL[r]||r).join(', '):''); }
function pushDefaults(){ return { subs:[], on:{ morning:true, readiness:true, evening:true, weekly:true }, hours:{ morning:7, readiness:16, evening:20, weekly:19 } }; }
function pushNormalize(p){ const d=pushDefaults(); p=(p&&typeof p==='object')?p:{};
  return { subs:Array.isArray(p.subs)?p.subs.filter(x=>x&&x.endpoint&&x.keys):[], on:Object.assign(d.on, p.on||{}), hours:Object.assign(d.hours, p.hours||{}) }; }
/* Wochenrückblick: wird mit der Vorschau gespeichert, der Versand am Sonntag liest ihn (push/erinnerungen.mjs im Datenrepo) */
function weekReview(mon){ const sun=addDays(mon,6), today=todayISO();
  const inW=d=>d>=mon && d<=sun;
  const done=loggedSessions().filter(s=>inW(sessionDate(s)));
  let planned=0; for(let i=0;i<7;i++){ const d=addDays(mon,i); const b=REF.plan?plBlockAt(d):null; if(b && plScheduledAt(b,d).tpl) planned++; }
  // Bestwerte: geschätztes 1RM dieser Woche über dem bisherigen Bestwert (Übungen aus dem Plan)
  const prs=[]; const ids=new Set(); done.forEach(s=>(s.plan||[]).forEach(p=>{ if(p.planner&&p.planner.dbId) ids.add(p.planner.dbId); }));
  ids.forEach(id=>{ let now=0, before=0; plHistory(id).forEach(h=>workSets(h.le).forEach(x=>{ if(!(x.kg>0)||!(x.reps>=1)||x.reps>10||x.rpe==null||x.rpe<6) return; const e=x.kg/pctRM(x.reps,x.rpe);
      if(inW(h.date)) now=Math.max(now,e); else if(h.date<mon) before=Math.max(before,e); }));
    if(now>0 && before>0 && now>before*1.005) prs.push({ name:(REF.exMap[id]||{}).name_de||id, kg:Math.round(now*2)/2 }); });
  prs.sort((a,b)=>b.kg-a.kg);
  const tests=(S.tests||[]).filter(t=>t.date && inW(t.date) && t.value!=null).map(t=>t.name+' '+fmtNum(t.value)+' '+(t.unit||''));
  const bwIn=(a,b)=>{ const L=(S.bodyweight||[]).filter(x=>x.kg!=null&&x.date>=a&&x.date<=b); return L.length?L.reduce((s,x)=>s+x.kg,0)/L.length:null; };
  const bw=bwIn(mon,sun), bwPrev=bwIn(addDays(mon,-7),addDays(mon,-1));
  let nutHit=0, nutDays=0; try{ if(NUTRITION_ON && REF.nut) for(let i=0;i<7;i++){ const d=addDays(mon,i); if(d>today) break; const plan=nutMealPlan(nutTargets(d)); if(!plan.length) continue; nutDays++;
    if(plan.every(t=>(nutMeal(d,t.slot.id)||{}).done)) nutHit++; } }catch(e){ nutDays=0; }
  let next=0, first=null; const nm=addDays(mon,7); for(let i=0;i<7;i++){ const d=addDays(nm,i); const b=REF.plan?plBlockAt(d):null; const t=b&&plScheduledAt(b,d).tpl; if(t){ next++; if(!first) first={ day:WD[weekdayOf(d)], tpl:t, wave:((b.week_wave||{})[plWeek(b,d)])||'' }; } }
  const G=apGames().filter(d=>d>=nm && d<=addDays(nm,6));
  return { week:mon, done:done.length, planned, prs:prs.slice(0,3), tests:tests.slice(0,3), bw:bw!=null?Math.round(bw*10)/10:null, bwDelta:bw!=null&&bwPrev!=null?Math.round((bw-bwPrev)*10)/10:null,
    nutHit, nutDays, next, first, game:G[0]||null }; }
/* Vorschau: welche Einheit an den nächsten 14 Tagen laut Plan fällig ist (nur Name, Hauptübungen, Dauer) */
function pushAgenda(){
  if(typeof REF==='undefined' || !REF.plan) return null;
  const today=todayISO(), days=[];
  for(let i=0;i<14;i++){ const d=addDays(today,i); const due=plDue(d);
    if(!due.block || !due.tpl || due.offday) continue;
    const t=plTemplate(due.block, due.tpl)||{};
    const main=(t.slots||[]).filter(x=>x.role==='main' && (!x.dose || x.dose[due.week])).map(x=>{ const id=(x.candidates||[])[0]; const e=REF.exMap[id]||{}; return e.name_de||e.name||id; }).filter(Boolean);
    days.push({ date:d, tpl:due.tpl, name:t.name||'', min:t.time_min||null, main }); }
  let review=null; try{ review=weekReview(mondayOf(today)); }catch(e){}
  return { from:today, days, review };
}
/* ---------- Ziele (im Verlauf) ---------- */
/* Fortschritt zum Ziel in %: vom ersten Test (Start) zum Ziel; bei Zeiten (s) ist weniger besser. Ohne vergleichbaren Messwert: null */
function goalVal(t){ return (t.unit==='kg' && t.reps>1 && t.reps<=10) ? Math.round(t.value*(1+t.reps/30)*2)/2 : t.value; }
/* Vorschau: die kommenden Einheiten dieser Woche (ab Sonntag bzw. nach der letzten Einheit: nächste Woche), so wie AOS sie heute plant.
   Gerechnet mit Readiness 3 und ohne Beschwerden; vor der Einheit passt AOS nach dem Check-in an. Nur Anzeige, nichts wird gespeichert. */
function weekUpcoming(today){ if(typeof REF==='undefined'||!REF.plan) return null;
  const pick=d=>{ const b=plBlockAt(d); if(!b) return []; return (plWeekPlan(b, plWeek(b,d)).upcoming||[]).filter(u=>u.date>today && u.tpl && plTemplate(b,u.tpl)).map(u=>Object.assign({ b }, u)); };
  let L=weekdayOf(today)===0?[]:pick(today), next=false;
  if(!L.length){ L=pick(addDays(mondayOf(today),7)); next=true; }
  return L.length ? { L, next } : null; }
/* Teamweite Daten gelten für alle gleich und ersetzen die entsprechenden Teile der Planerdaten */
function sbTeamOverlay(plan, team){ if(!plan || !team) return plan; ['season','phases','field','games'].forEach(k=>{ if(team[k]) plan[k]=team[k]; }); return plan; }

/* ===== Coach-Chat: Engine-Aktionen (AOS_DATA/docs/AOS_Coach_Chat_Architektur.md 3, 6.2) =====
   Jede Änderung, die der Chat vorschlagen darf, als eine Funktion. Dieselbe Funktion rechnet auf dem Server den Vorschlag
   (an einer Kopie der Daten) und führt ihn in der App nach „Übernehmen“ aus. Sie verändert nur S; Speichern und Anzeigen
   übernimmt die App. Ergebnis: { ok, fehler?, neuPlanen? }. Lasten, Übungen und Phasen setzt keine Aktion – das plant die Engine. */
const AOS_AKTIONEN=['tag_frei','tag_verschieben','tag_wie_geplant','heute_anpassen','einheitsdauer','trainingstage','termin','feld_eintragen'];
const AOS_CHOICES_MIN=[30,45,60,70,75,90,120];
const AOS_REGIONEN=Object.keys(REGION_LABEL);
function aosDatumOk(d, vor, nach){ if(!/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))) return false; const t=todayISO(); return d>=addDays(t,-(vor==null?7:vor)) && d<=addDays(t, nach==null?90:nach); }
function aosReplan(){ if(REF.plan && REF.ex) refSet(REF.plan, REF.ex, REF.at, { nut:REF.nut, food:REF.food, recipes:REF.recipes }); }
function aosCheckin(p){ const t=todayISO(); const d=p.datum||t;
  const inp={ date:d, readiness:null, sleep:null, pain:0, regions:[], avail:null, grip:false, noEquip:[], accept:{}, tpl:null, loc:null };
  if(p.readiness!=null) inp.readiness=Math.max(1,Math.min(5,Math.round(+p.readiness)));
  if(p.schlaf!=null) inp.sleep=Math.max(1,Math.min(5,Math.round(+p.schlaf)));
  if(p.schmerz!=null) inp.pain=Math.max(0,Math.min(10,Math.round(+p.schmerz)));
  if(Array.isArray(p.regionen)) inp.regions=p.regionen.filter(r=>AOS_REGIONEN.includes(r));
  if(p.minuten!=null) inp.avail=Math.max(20,Math.min(180,Math.round(+p.minuten)));
  if(Array.isArray(p.fehlt)) inp.noEquip=p.fehlt.map(String).slice(0,10);
  const L=(S.profile.locations||[]); const o=p.ort ? L.find(l=>l.id===p.ort || String(l.name||'').toLowerCase()===String(p.ort).toLowerCase()) : null;
  inp.loc=o ? o.id : locDefault(d);
  const due=plDue(d); inp.tpl=due.tpl; return inp; }
/* Einheit mit Tagesform anlegen – wie „Einheit übernehmen“ im Planer (plCommit), ohne Oberfläche */
function aosEinheitAnlegen(inp){ const P=plBuild(inp); if(P.error || !P.items.length) return { ok:false, fehler:P.error||'Keine Übungen in dieser Einheit.' };
  if(P.due.doneToday && P.inp.date===P.due.doneToday.plannedDate) return { ok:false, fehler:'Für diesen Tag ist schon eine Einheit erledigt.' };
  const s=plToSession(P);
  const old=S.sessions.find(o=>o.status==='geplant' && !o.log && o.plannedDate===inp.date && (o.planner || !(o.plan||[]).length));
  if(old){ s.id=old.id; s.createdAt=old.createdAt; S.sessions[S.sessions.indexOf(old)]=s; } else S.sessions.push(s);
  return { ok:true, session:s, P }; }
function aosAktion(a, p){ p=p||{}; const D=S.suggestionDecisions=S.suggestionDecisions||{}; const at=new Date().toISOString();
  if(!AOS_AKTIONEN.includes(a)) return { ok:false, fehler:'Unbekannte Aktion' };
  if(a==='tag_frei' || a==='tag_wie_geplant'){ if(!aosDatumOk(p.datum,0,60)) return { ok:false, fehler:'Datum nicht möglich (heute bis 60 Tage voraus)' };
    if(a==='tag_wie_geplant') delete D['sched|'+p.datum];
    else D['sched|'+p.datum]={ at, title:'Trainingstag '+fmtDate(p.datum)+' geändert', status:'geändert', tpl:null };
    return { ok:true }; }
  if(a==='tag_verschieben'){ if(!aosDatumOk(p.von,0,60) || !aosDatumOk(p.nach,0,60) || p.von===p.nach) return { ok:false, fehler:'Datum nicht möglich' };
    const due=plDue(p.von); const tpl=due.tpl || (due.block && plScheduledAt(due.block,p.von).tpl); if(!tpl) return { ok:false, fehler:'An diesem Tag ist keine Einheit geplant' };
    if(plBlockAt(p.nach)!==due.block) return { ok:false, fehler:'Verschieben nur innerhalb desselben Blocks' };
    if(plDue(p.nach).doneToday) return { ok:false, fehler:'Am Zieltag ist schon eine Einheit erledigt' };
    D['sched|'+p.von]={ at, title:'Trainingstag '+fmtDate(p.von)+' geändert', status:'geändert', tpl:null };
    D['sched|'+p.nach]={ at, title:'Trainingstag '+fmtDate(p.nach)+' geändert', status:'geändert', tpl };
    return { ok:true }; }
  if(a==='heute_anpassen'){ const d=p.datum||todayISO(); if(!aosDatumOk(d,0,7)) return { ok:false, fehler:'Tagesform nur für heute bis 7 Tage voraus' };
    return aosEinheitAnlegen(aosCheckin(Object.assign({}, p, { datum:d }))); }
  if(a==='einheitsdauer'){ const m=+p.minuten; if(!AOS_CHOICES_MIN.includes(m)) return { ok:false, fehler:'Erlaubt: '+AOS_CHOICES_MIN.join(', ')+' Minuten' };
    S.profile.sessionMin=m; return { ok:true, neuPlanen:true }; }
  if(a==='trainingstage'){ const t=(p.tage||[]).map(x=>String(x).toUpperCase()).filter(x=>DAY_KEYS.includes(x)); if(!t.length) return { ok:false, fehler:'Mindestens ein Trainingstag' };
    S.profile.trainingDays=DAY_KEYS.filter(k=>t.includes(k)); return { ok:true, neuPlanen:true }; }
  if(a==='termin'){ const kind=p.art==='spiel'?'game':'event'; if(!aosDatumOk(p.datum,0,365)) return { ok:false, fehler:'Datum nicht möglich' };
    const time=/^\d{1,2}:\d{2}$/.test(String(p.zeit||''))?String(p.zeit).padStart(5,'0'):''; if(kind==='game' && !time) return { ok:false, fehler:'Für ein Spiel braucht es die Kickoff-Zeit' };
    S.calendar=S.calendar||[]; S.calendar.push({ id:uid('cal'), kind, date:p.datum, time, title:String(p.titel||'').slice(0,80), place:'', createdAt:at });
    return { ok:true, neuPlanen:kind==='game' }; }
  if(a==='feld_eintragen'){ if(!aosDatumOk(p.datum,14,0)) return { ok:false, fehler:'Feldtraining nur für die letzten 14 Tage' }; const i=Math.round(+p.intensitaet);
    if(!(i>=1 && i<=5)) return { ok:false, fehler:'Intensität 1–5' }; const c=fieldCfg()||{};
    const rec={ id:uid('fld'), date:p.datum, status:'absolviert', intensity:i, rpe:i*2, durationMin:c.duration_min||90, createdAt:at };
    S.fieldLogs=S.fieldLogs||[]; const k=S.fieldLogs.findIndex(l=>l.date===rec.date && l.kind!=='game');
    if(k>=0){ rec.id=S.fieldLogs[k].id; rec.createdAt=S.fieldLogs[k].createdAt; S.fieldLogs[k]=rec; } else S.fieldLogs.push(rec);
    return { ok:true }; }
  return { ok:false, fehler:'Unbekannte Aktion' }; }
/* Kurzbeschreibung eines Tages für Vorschau und Antworten: Einheit, erledigt, frei */
function aosTagText(d){ const due=plDue(d); const wd=WD[weekdayOf(d)]+' '+fmtDate(d).slice(0,6);
  if(due.doneToday) return wd+': erledigt';
  if(due.block && due.tpl && !due.offday) return wd+': '+plTplName(due.block, due.tpl, due.week);
  return wd+': frei'; }

// ---- Server-Schnittstelle ----
export function aosSetData(d){ S = d; }
export function aosGetData(){ return S; }
export function aosSetToday(t){ __TODAY = t || null; }
export { SCHEMA_VERSION, SEED_TIME, slug, WD, WD_LONG, STATUS_LABEL, uid, pad, isoOf, todayISO, parseISO, addDays, mondayOf, weekdayOf, fmtDate, daysBetween, num, fmtNum, clone, seedData, FRESH_TIME, freshData, S, migrate, cleanupLegacy, validateData, LOC_EQ, LOC_MOVE, LOC_ALWAYS, EQ_NAME, locWordPos, locParse, locSummary, locBlocks, locDefault, locById, exTitle, repMin, defaultNutrition, SYNC_ARRAYS, syncRecords, applyRecords, newDeviceId, syncStampAll, syncMigrateLegacy, sessionDate, loggedSessions, NUTRITION_ON, exDb, restRange, REF, GM, gmMeta, gmFit, gmUse, GM_SPEED, gmOff, GM_BACKOFF_WT, refSet, plDropStale, POS_GROUP, GROUP_NAME, GOAL_STD, STD_LIFTS, DAY_KEYS, LEGACY_TRAINING_DAYS, posMix, groupMix, trainingDays, schedFromDays, ensureProfileDefaults, bwNow, goalLiftKey, stdGoals, activeGoals, apReq, sprintThrTxt, refCfg, refTestVal, sprintDist, sprintTime, sprintFit, sprintProfile, hpoM, jumpProfile, refProfilePrefs, returnMode, AP_PROFILE, AP_SLOTS_IN, AP_WAVE_LABEL, AP_SLOTS, apWeekTypes, apUsedIn, apPick, apSlotDose, apEmphasis, ENTRY_NAME, entryWeek1, entryInfo, entryInfoActive, entryWeeksIn, apBuildBlock, apGames, apInSeason, apGenerate, TP, INJ_NAME, EXP_LIST, TP_VARIANT, TP_SPEC, TP_IN_MAP, TP_POS_SLOTS, apUseGroups, tpGroupVar, tpContext, tpRel, tpList, tpRank, UW_NAME, uwRule, uwCaps, uwTransfer, uwHome, uwScore, uwRank, uwWhy, PH_ORD, tpAllowed, tpPick, tpPickMain, tpFieldDay, tpTemplates, tpDose, tpCondDose, tpFieldDose, TP_LOWER_PAT, tpPflicht, tpSprintNote, WDKEY, plPhase, plBlockAt, plNextTraining, plSchedOverride, plScheduledAt, plSlotItem, plSeq, plTplName, plWeekPlan, wkRedistTxt, LEARN, median, learn, plDurFactor, ROLE_REST_LABEL, fmtSec, restWarnings, SESSION_MAX_MIN, sessionMax, sessionLimit, plGroup, plPairable, plPair, slotRamp, pairSec, plEst, plTier, plFit, plFirstSession, plCurrentBlock, plWeek, plTemplate, plCap, plSessions, deloadSignals, isDone, plDue, plHistory, workSets, topKg, maxRpe, setsTxt, repTargets, allMet, lastDecision, plInc, roundDown, START_EST, perHand, plStartEst, RPE_PCT, pctRM, RMP, rmProfile, rmModel, pctRMp, rmProfileTxt, plE1RM, TEST_LIFT, plTestE1RM, plBackoffPct, plWarmup, plLoad, EQUIP_LABEL, REGION_LABEL, metricOf, repsNum, perSide, slotSec, contactsOf, plBuild, plToSession, NUT, MAC, r5, r10, nutDayCfg, bwAvg, nutCorridor, nutAdjust, nutWeight, nutAutoType, nutAutoTypeGym, nutTargets, nutMealPlan, nutMeal, fieldCfg, fieldLog, isFieldDay, fieldActive, FIELD_CONTACT, FIELD_INT, fieldInt, fieldHard, fieldSummary, LOAD_UP, sessLoad, extLoad, loadBetween, loadRatio, gameNear, gameLog, gameHard, gameSummary, pushDefaults, pushNormalize, weekReview, pushAgenda, goalVal, weekUpcoming, sbTeamOverlay, AOS_AKTIONEN, AOS_CHOICES_MIN, AOS_REGIONEN, aosDatumOk, aosReplan, aosCheckin, aosEinheitAnlegen, aosAktion, aosTagText };
