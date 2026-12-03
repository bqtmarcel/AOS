# Design-Audit AOS – 03.12.2026

Methode: impeccable `audit` (Referenz `.claude/skills/impeccable/reference/audit.md`), ohne Engine-Binary (Launcher nicht ausgeführt). Gemessen mit Playwright in iPhone-15-Emulation (Chromium, 393 px, 3×) mit dem neutralen Demo-Plan aus `tests/smoke.py`; alle fünf Ansichten, Hell/Dunkel. Keine JavaScript-Fehler.

## Gesamtwertung

| # | Bereich | Punkte | Wichtigster Befund |
|---|---|---|---|
| 1 | Barrierefreiheit | 3 | Viel Text unter 12 px (Datumsachsen, Wochenstreifen, „Tage“) |
| 2 | Performance | 3 | Eine Datei, keine Fremd-Libraries; 6× `backdrop-filter`, 47 Schatten |
| 3 | Theming | 2 | 44 Tokens, aber 105 Hex- und 77 rgba-Farben direkt im CSS, 91 Inline-Styles |
| 4 | Responsive | 3 | Kein Querscrollen, Safe-Area berücksichtigt; Aufklapp-Zeilen nur 20 px hoch antippbar |
| 5 | Umsetzung/Stimmigkeit | 3 | Eigenständige Linie (Anthrazit + Rot), kleinere Brüche (siehe unten) |
| **Summe** | | **14/20** | **Gut** – Schwachstelle Theming |

**Stimmigkeit (Verdict): bestanden.** Anthrazit-Metallic mit Rot als einzigem Akzent ist konsequent umgesetzt, kein generischer AI-Look (keine Lila-Verläufe, keine Karten-in-Karten-Orgie). Hell/Dunkel-Einstellung des Geräts wird ignoriert – bewusst nur dunkel, passt.

## Befunde nach Schwere (0× P0, 2× P1, 5× P2, 2× P3)

**[P1] Aufklapp-Zeilen nur 20 px hoch antippbar**
Ort: alle `<details>`/`summary` in Verlauf und Profil (z. B. „Körpergewicht“, „Persönliche Daten“). Die Karte wirkt ~50 px hoch, antippbar ist aber nur die Textzeile. Am iPhone mit verschwitzten Fingern daneben tippen → nichts passiert. Fix: Padding von `details` auf `summary` verlegen (ganze Karte = Tippfläche, min. 44 px). → `/impeccable adapt`

**[P1] Wichtige Infos hinter „+“ versteckt**
Verlauf und Profil bestehen fast nur aus zugeklappten Zeilen; Körpergewicht-Kurve, Testverlauf, Ziele sind erst nach Antippen sichtbar. Widerspricht dem Ziel „elementare Infos auf einen Blick“. Fix: je Bereich eine kompakte Vorschau (Mini-Kurve/letzter Wert + Trend) direkt in der Kopfzeile. → `/impeccable distill`, `/impeccable layout`

**[P2] Schrift unter 12 px** – Datumsachsen (11 px), Wochenstreifen (11,5 px), „Tage“ unter dem Countdown (10,6 px), Abschnittsüberschriften (11,8 px). Im Gym auf Armlänge schwer lesbar. Fix: Untergrenze 12 px, Daten-Labels 13 px. → `/impeccable typeset`

**[P2] Hart codierte Farben** – 182 Farbwerte direkt im CSS + 91 Inline-Styles neben 44 Tokens. Jede Design-Änderung (z. B. Rot-Ton) muss an vielen Stellen erfolgen. Fix: Farben auf Tokens umstellen, Inline-Styles in Klassen. → `/impeccable extract`, `/impeccable document`

**[P2] Doppelte Meldung ohne Anmeldung** – Übersicht zeigt „Nicht angemeldet“ als Banner und nochmals als Karten-Titel; der Rest des Bildschirms bleibt leer. Fix: eine Karte mit klarer Anmelde-Aktion. → `/impeccable onboard`

**[P2] Navigation nur mit Symbolen** – Die fünf Tabs unten haben keine sichtbaren Beschriftungen; „Verlauf“ (Kurven-Symbol) und „Plan“ (Kalender) sind nicht selbsterklärend. Fix: kleine Labels unter den Symbolen. → `/impeccable clarify`

**[P2] Unklare Elemente** – grauer Punkt oben rechts (Status?) ohne Erklärung; Titel „A – Unterkörper / B Oberkörper“ an Ruhetagen mischt zwei Einheiten; Phasennamen im Plan sind unterstrichen wie Links. → `/impeccable clarify`

**[P3] Kopfzeile** – „Athlete Operating System“ zweizeilig in 11 px kostet Höhe ohne Nutzen. → `/impeccable distill`

**[P3] Effekte** – 47 Schatten und 6 `backdrop-filter`; aktuell flüssig, bei langen Listen auf älteren iPhones beobachten. → `/impeccable optimize`

## Was gut ist
- Eigenständige, ruhige Gestaltung; Rot nur für aktiven Tab und Hauptaktion → klare Hierarchie.
- Große, gut treffbare Auswahl-Buttons im Check-in (Readiness 1–5, Ort, Beschwerden).
- Countdown + Motto als emotionaler Anker; Wochenstreifen gibt schnellen Überblick.
- Technik: `lang="de"`, Skip-Link, `prefers-reduced-motion`, `:focus-visible`, Safe-Area, kein Querscrollen, keine JS-Fehler, alle Buttons und Felder haben Namen.

## Erledigt (03.12.2026)
- ✅ [P1] Tippflächen: ganze Karte (`.pdet>summary`, min. 48 px) und alle inneren Aufklappzeilen (min. 44 px) antippbar, mit Tipp-Rückmeldung; Folgezeilen hängend eingerückt. Nachgemessen: keine Aufklappzeile mehr unter 24 px.
- ✅ [P1] Vorschauwerte in den Kopfzeilen: Körpergewicht mit Veränderung (z. B. „+1 kg in 7 Tagen“, Vergleich bis 28 Tage zurück), Wochenbelastung mit Vorwoche, Testergebnisse mit letztem Test und Differenz zum vorigen, Verlauf mit Datum der letzten Einheit. Bewusst Zahlen statt Mini-Diagrammen (impeccable: keine Sparklines als Platzhalter für Inhalt).

- ✅ [P2] Schrift: keine Schrift mehr unter 12 px (vorher bis 10,6 px); Schriftgrößen-Stufen `--fs-*` statt 30 verschiedener fester Werte.
- ✅ [P2] Theming: Rundungen (`--r-xs/sm/chip`), Diagramm- und Chromfarben, Hover-Linie und Abdunklung als Tokens; alle Farben in DESIGN.md dokumentiert. Design-Prüfer: 0 Abweichungen.
- ✅ Seitenbalken der Hinweisbox („Nicht angemeldet“) durch vollen Rahmen ersetzt (impeccable-Verbot).

- ✅ [P2] Doppelte Meldung: ohne Anmeldung nur noch die Tageskarte mit Erklärung und Anmelde-Button.
- ✅ [P2] Zusammengelegte Einheit: Hauptname groß, aufgenommene Einheit als eigene Zeile darunter („A – Unterkörper“ / „+ B Oberkörper“) statt eines langen Titels.
- ✅ [P2] Phasennamen im Plan: keine Link-Unterstreichung mehr, Pfeil (› / ▾) zeigt Auf-/Zuklappen, Tippfläche 44 px.
- ✅ [P3] Kopfzeile: „Athlete Operating System“ nur noch am Laptop (einzeilig), am iPhone nur „AOS“.
- ✅ Übungsbilder offline: eigener Bildspeicher im Service Worker (`aosimg-v1`), überdauert App-Updates.
- ✅ Effekte geprüft: 3 Glas-Flächen (Kopfzeile Laptop, Navigation, Pausenleiste) mit Blur, 47 Schatten. Scrollen mit 4-fach gedrosselter CPU: 16,7 ms je Bild, kein Ruckeln, kein Unterschied ohne Blur → bleibt. Neu: bei „Transparenz reduzieren“ (Systemeinstellung) volle Flächen statt Blur.
- Entschieden (Nutzer): Navigation unten bleibt ohne Text; grauer Punkt oben rechts = Speicherstatus (antippbar, mit Screenreader-Label) – kein Handlungsbedarf.

## Detector (impeccable detect, nach den Änderungen)
Drei bestehende Muster, nicht Teil dieser Änderung – Entscheidung offen, da teils gewollt (Metallic-Look):
- Verlaufs-Text in Überschriften (`background-clip:text`) → stattdessen Gewicht/Größe
- Roter Leucht-Schatten um aktive rote Buttons (`#f60100`) → neutrale Höhen-Schatten
- Streifen-Verlauf: Schraffur für nicht verfügbare Tage (`.day.unavail`), bedeutungstragend → als Ausnahme eingetragen
- Chromverlauf und rotes Glühen: vom Nutzer bestätigt, als Ausnahmen eingetragen

## Empfohlene Reihenfolge
1. ~~[P1] `/impeccable adapt` – Tippflächen der Aufklapp-Zeilen~~ ✅
2. ~~[P1] `/impeccable distill` – Vorschauwerte statt versteckter Inhalte~~ ✅
3. ~~[P2] `/impeccable typeset` – Mindestschriftgröße~~ ✅
4. ~~[P2] `/impeccable document` + `extract` – DESIGN.md und Farb-Tokens~~ ✅
5. ~~[P2] `/impeccable clarify` + `onboard` – Labels, Statuspunkt, Anmeldezustand~~ ✅ (Labels und Punkt bewusst so belassen)
6. `/impeccable polish` – Abschluss
