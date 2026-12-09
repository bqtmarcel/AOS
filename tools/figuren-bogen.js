#!/usr/bin/env node
/* Übersichtsbogen aller Übungsfiguren (Start- und Endposition) zum Prüfen nach Änderungen.
   Aufruf:  node tools/figuren-bogen.js [Übungsdatenbank.json] [ausgabe.html]
   Mit Übungsdatenbank: meldet Übungen ohne Figur (Exit-Code 1), sonst alle Figuren aus index.html. */
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('/* ---------- Übungsfiguren'), b = html.indexOf("const FIG_VB=");
if (a < 0 || b < 0) { console.error('Figuren-Code in index.html nicht gefunden'); process.exit(2); }
const m = { exports: {} };
new Function('module', html.slice(a, b) + '\nmodule.exports={FIG,FIGS};')(m);
const { FIG, FIGS } = m.exports;
const db = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).exercises : null;
const names = db ? Object.fromEntries(db.map(e => [e.id, e.name_de])) : {};
const ids = db ? db.map(e => e.id) : Object.keys(FIGS);
const css = (html.match(/^\.exfig[^\n]*$/gm) || []).join('\n');
let out = '<!doctype html><meta charset="utf-8"><title>AOS Übungsfiguren</title><style>body{background:#141517;color:#ccc;font:12px -apple-system,sans-serif;margin:8px}'
  + '.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:8px}.c{background:#1c1e21;border-radius:8px;padding:6px}.c b{display:block;margin:2px 4px}.f{display:grid;grid-template-columns:1fr 1fr;gap:2px}' + css + '</style><div class="g">';
const missing = [];
for (const id of ids) {
  const sp = FIGS[id]; if (!sp) { missing.push(id); continue; }
  const n = FIG.nKeys(sp), st = sp.st || [0, n - 1];
  out += '<div class="c"><b>' + id + (names[id] ? ' – ' + names[id] : '') + '</b><div class="f">'
    + st.map(i => '<svg class="exfig" viewBox="0 -16 200 166">' + FIG.svg(sp, FIG.frameAt(sp, i)) + '</svg>').join('') + '</div></div>';
}
fs.writeFileSync(process.argv[3] || 'figuren-bogen.html', out + '</div>');
console.log(ids.length - missing.length + ' Figuren gezeichnet' + (missing.length ? ', ohne Figur: ' + missing.join(', ') : ''));
process.exit(missing.length ? 1 : 0);
