---
name: AOS – Athlete Operating System
description: Footballspezifische S&C-Coaching-App der Red Tigers Vienna, iPhone-first, nur dunkel.
colors:
  tiger-red: "#f60100"
  tiger-red-deep: "#c40000"
  chrome-white: "#e6e7e9"
  chrome-ink: "#121315"
  pitch-black: "#0d0e10"
  locker-graphite: "#141517"
  bench-steel: "#1c1e21"
  bench-steel-top: "#212428"
  steel-raised: "#26292d"
  steel-highlight: "#2f3237"
  text-primary: "#ececee"
  text-secondary: "#b4b7bc"
  text-muted: "#8f9298"
  text-faint: "#7d8086"
  steel-mid: "#5d6066"
  signal-silver: "#d4d6da"
  chrome-fade: "#a9adb3"
  chrome-1: "#ffffff"
  chrome-2: "#eef0f2"
  chrome-3: "#e9ebee"
  chrome-4: "#dfe2e6"
  chrome-5: "#d3d6da"
  chrome-6: "#c6c9ce"
  chrome-7: "#c3c7cd"
  chrome-8: "#f4f5f7"
  chrome-press-1: "#d9dce0"
  chrome-press-2: "#c2c6cc"
  chrome-press-3: "#d2d5da"
  tiger-red-light: "#ff5a4c"
  tiger-red-mid: "#e30a02"
  tiger-red-press: "#d40000"
  tiger-red-press-deep: "#b00000"
  shadow-ink: "rgba(0,0,0,.45)"
typography:
  micro:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: ".75rem"
    fontWeight: 500
  caption:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: ".8rem"
    fontWeight: 400
  small:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: ".85rem"
    fontWeight: 400
  control:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: ".9rem"
    fontWeight: 500
  body-lg:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  title-sm:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.15rem"
    fontWeight: 600
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 600
  title-lg:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.45rem"
    fontWeight: 700
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 750
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  number:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
  number-lg:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "2.4rem"
    fontWeight: 700
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: ".75rem"
    fontWeight: 650
    letterSpacing: "0.12em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  input:
    fontFamily: "-apple-system, BlinkMacSystemFont, SF Pro Text, Inter, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
  data:
    fontFamily: "SF Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "12px"
rounded:
  xs: "4px"
  sm: "6px"
  chip: "8px"
  control: "10px"
  card: "14px"
  panel: "16px"
spacing:
  card-gap: "12px"
  card-padding: "16px"
  touch-min: "44px"
components:
  button-primary:
    backgroundColor: "{colors.tiger-red}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-primary-active:
    backgroundColor: "{colors.tiger-red-deep}"
  button-secondary:
    backgroundColor: "{colors.steel-raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  chip:
    backgroundColor: "{colors.steel-raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.chip}"
    padding: "7px 12px"
    height: "40px"
  chip-selected:
    backgroundColor: "{colors.chrome-white}"
    textColor: "{colors.chrome-ink}"
  card:
    backgroundColor: "{colors.bench-steel}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-padding}"
  tab-active:
    backgroundColor: "{colors.tiger-red}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
---

# Design System: AOS – Athlete Operating System

## Overview

**Creative North Star: "Kabine vor dem Kickoff"**

AOS fühlt sich an wie die Kabine kurz vor dem Spiel: dunkel, ruhig, konzentriert. Flächen sind lackiertes Stahlgrau mit einer feinen Lichtkante oben, Bedienelemente glänzen wie Chrom, und genau ein Signal brennt rot: das Tiger-T, der aktive Tab, die eine Aktion, die jetzt zählt. Der Athlet soll beim Bedienen nicht nachdenken: Daten eintragen, loslegen.

Die App läuft im Gym, auf Armlänge, zwischen zwei Sätzen. Deshalb gilt Dichte nach Wichtigkeit: die Einheit des Tages und der Countdown zum Kickoff stehen groß, alles Weitere sitzt in Karten, deren Kopfzeile den wichtigsten Wert schon zeigt. Motto im Interface: „Play hard · finish strong“.

**Key Characteristics:**
- Nur dunkel, Tiefe aus Flächenstufen, Lichtkanten und weichen Schatten.
- Chrom (metallischer Verlauf) für Marke, Überschriften und gewählte Optionen.
- Tiger-Rot ausschließlich als Signal.
- Große, gut treffbare Bedienelemente (mindestens 44 px).
- Systemschrift (SF Pro) für Text, SF Mono nur für Messwerte und Diagrammachsen.

## Colors

Eine anthrazitfarbene Stahl-Palette mit Chrom als Licht und einem einzigen roten Signal.

### Primary
- **Tiger-Rot** (#f60100, Tiefe #c40000): Signalfarbe der Red Tigers. Blinkendes T im Kopf, aktiver Tab, die Hauptaktion einer Ansicht, Markierung des heutigen Tags. Als Lack-Verlauf mit Glanzkante.

### Neutral
- **Chrom-Weiß** (#e6e7e9) auf **Chrom-Tinte** (#121315): gewählte Chips, Fokusring, Markenwort als Chromverlauf.
- **Spielfeld-Schwarz** (#0d0e10): Seitenhintergrund, oben mit sanftem Lichtkegel.
- **Kabinen-Graphit** (#141517), **Bank-Stahl** (#1c1e21 → #212428), **Stahl erhöht** (#26292d), **Stahl-Licht** (#2f3237): Flächenstufen von hinten nach vorne.
- **Text** (#ececee), **Text sekundär** (#b4b7bc), **Text gedämpft** (#8f9298), **Text schwach** (#7d8086).
- **Haarlinien** (Weiß 8 % / 14 % / 22 % für Hover): Trenner und Ränder.
- **Stahl mittel** (#5d6066) und **Signal-Silber** (#d4d6da): die zwei Datenreihen in Diagrammen (Feld / Gym).
- **Chrom-Stufen** (#ffffff bis #c3c7cd, gedrückt #d9dce0 bis #c2c6cc) und **Chrom-Auslauf** (#a9adb3): Verläufe für Chrom-Elemente und Chrom-Text.
- **Tiger-Rot-Lack**: Verlauf #ff5a4c → #f60100 → #c40000 → #e30a02, gedrückt #d40000 → #b00000.

### Named Rules
**The Single Signal Rule.** Rot ist nur Signal: das T, der aktive Tab, eine Hauptaktion pro Ansicht, der heutige Tag. Keine roten Warnungen, keine roten Erfolge, keine roten Flächen zur Deko. Warnungen und Erfolge sprechen über Text, Gewicht und Chrom.

**The Steel Not Gray Rule.** Flächen sind keine flachen Grautöne, sondern Stahl mit Lichtkante (`--gloss` + Verlauf). Eine Karte ohne Lichtkante fällt aus dem System.

## Typography

**Display Font:** SF Pro Display (mit -apple-system, Inter, Helvetica Neue)
**Body Font:** SF Pro Text (gleicher Stapel)
**Label/Mono Font:** SF Mono, nur für Zahlen in Diagrammen und Tabellen

**Character:** Die Systemschrift des iPhones, damit AOS sich wie eine native App anfühlt; Charakter kommt aus Gewicht und Chrom, nicht aus einer Zierschrift.

### Hierarchy
- **Display** (750, 1.6rem, 1.15, −0.02em): Ansichtstitel („Übersicht“, „Training“) als Chromverlauf.
- **Title** (600–700, ~1.25–1.6rem): Titel der Tageskarte („Ruhetag“, Einheitsname), große Countdown-Zahl.
- **Body** (400, 15px, 1.5): Fließtext, Hinweise.
- **Control** (500, 0.9rem): Buttons und Chips.
- **Label** (650, 0.75rem, 0.12em, Großbuchstaben): Abschnittsüberschriften („DIESE WOCHE“).
- **Data** (SF Mono, 12px): Diagrammachsen.

**Stufen im Code** (`--fs-*` in `:root`): xs .75 · sm .8 · s .85 · ctl .9 · md 1 · lg 1.15 · xl 1.3 · 2xl 1.45 · display 1.6 · 3xl 2 · 4xl 2.4 rem; dazu Fließtext 15 px und Eingabefelder 16 px (verhindert Zoom am iPhone). Neue Schriftgrößen nur über diese Tokens.

### Named Rules
**The Arm's Length Rule.** Lesbarer Text nie unter 12 px (`--fs-xs`); Werte, die zwischen Sätzen gelesen werden, mindestens 15 px.

## Layout

Eine Spalte auf dem iPhone (Inhaltsbreite ~360 px, 16 px Rand), Karten im Abstand von 12 px. Fester Kopf mit Marke und Statuspunkt, schwebende Tab-Leiste unten mit fünf Ansichten (Übersicht, Training, Verlauf, Plan, Profil) und Safe-Area-Abstand. Ab 761 px wandert die Navigation in den Kopf, die Marke führt dort zur Übersicht. Kein Querscrollen; lange Tabellen scrollen in ihrem eigenen Rahmen.

## Elevation & Depth

Hybrid aus Flächenstufen und weichen Schatten. Jede erhabene Fläche trägt oben eine helle und unten eine dunkle Innenkante (`--edge`), darunter einen weichen Fallschatten (`--lift`). Eingabefelder liegen vertieft (`--well`). Schwebende Leisten (Tabs, Pausentimer) nutzen Unschärfe des Hintergrunds.

### Shadow Vocabulary
- **Lichtkante** (`inset 0 1px 0 rgba(255,255,255,.13), inset 0 -1px 0 rgba(0,0,0,.35)`): jede Karte, jeder Button.
- **Anheben** (`0 1px 2px rgba(0,0,0,.4), 0 10px 28px -8px rgba(0,0,0,.55)`): Karten.
- **Mulde** (`inset 0 2px 6px rgba(0,0,0,.55)`): Eingabefelder.
- **Rotes Glühen** (`0 8px 22px -8px rgba(246,1,0,.55)`): nur unter roten Signal-Elementen, bewusst gewollt.

## Shapes

Weich gerundete Rechtecke: Markierungen und Balken 4 px (`--r-xs`), Badges 6 px (`--r-sm`), Chips 8 px (`--r-chip`), Bedienelemente 10 px (`--r-ctl`), Karten 14 px (`--r-card`), Panels und Dialoge 16 px (`--r-panel`). Keine Kreise außer Statuspunkt und Diagrammpunkten. Ränder sind Haarlinien, nie dicker als 1 px.

## Components

### Buttons
- **Shape:** 10 px, mindestens 44 px hoch.
- **Primary:** Tiger-Rot-Lack mit Glanzkante, weiße Schrift, rotes Glühen; höchstens eine pro Ansicht.
- **Secondary:** Stahl-Verlauf mit Lichtkante, helle Schrift.
- **Active:** leicht verkleinert (scale .98), Rot wird dunkler.

### Chips
- **Style:** Stahl erhöht, Haarlinie, 8 px, 40 px hoch.
- **State:** gewählt = Chrom-Verlauf mit dunkler Schrift, fett. Nie rot.

### Cards / Containers
- **Corner Style:** 14 px.
- **Background:** Bank-Stahl-Verlauf mit Lichtkante.
- **Shadow Strategy:** Lichtkante + Anheben.
- **Internal Padding:** 16 px.
- **Aufklapp-Karten:** die ganze Kopfzeile ist Tippfläche (mindestens 48 px) und zeigt den wichtigsten Wert (letzter Wert + Veränderung).

### Navigation
- Schwebende Tab-Leiste unten, Unschärfe-Hintergrund, bewusst nur Symbole ohne Text (Entscheidung des Nutzers); aktiver Tab Tiger-Rot mit weißem Symbol.
- Grauer Punkt oben rechts im Kopf = Speicherstatus (antippbar).

### Tageskarte mit Countdown (Signature)
Große Karte mit Lichtkegel oben links: Datum und Phase klein, Tagestitel groß, darunter Countdown zum Kickoff als große Zahl und das Motto. Der emotionale Anker der App.

## Motion

Bewegung bestätigt, sie unterhält nicht: kurz, gleich für alle Reiter, nur `transform` und `opacity`. Grundlage: emil-design-eng, als reines CSS/Web Animations API (keine Library). Seit 08.12.2026.

- **Tokens** (`:root`): `--ease-out` cubic-bezier(.23,1,.32,1) für alles, was erscheint oder nachgibt; `--ease-io` cubic-bezier(.77,0,.175,1) für Bewegung auf der Fläche (Diagrammlinie, Phasenbalken); `--d-press` 140 ms, `--d-ui` 200 ms, `--d-in` 260 ms. Nie `ease-in`, nie `transition: all`.
- **Drücken:** Buttons und Chips scale .98, Tab-Symbole und Wochentage .94 (kleine Ziele). Textlinks und Aufklapp-Köpfe werden kurz blasser statt kleiner. Hover nur mit Maus (`@media (hover:hover) and (pointer:fine)`).
- **Reiterwechsel:** Inhalt blendet gestaffelt von unten ein (10 px, 280 ms, Abstände 35 → 15 ms, höchstens 7 Blöcke), der aktive Tab rastet ein. Nur beim Wechsel, nie beim Neuzeichnen nach einer Eingabe.
- **Auswahl:** gewählter Chip (Readiness, Beschwerden, Ort, Tage …) rastet mit kurzem Nachfedern ein (scale .93 → 1, 240 ms).
- **Aufklappen:** Plus wird zu Minus (gezeichnet), Inhalt gleitet 4 px herein; Planphasen-Pfeil dreht sich. Nur wenn selbst getippt.
- **Daten:** Diagrammlinien zeichnen sich (650 ms), Punkte folgen, Balken wachsen aus der Grundlinie, Phasenbalken deckt sich von links auf – beim Reiterwechsel und beim Aufklappen.
- **Schichten:** Dialog 220 ms aus scale .96, Meldung und Pausentimer fahren von unten ein und gehen schneller als sie kommen. Pausen-Fortschritt läuft gleichmäßig.
- **Abschluss „Finish strong“:** der einzige Moment mit Inszenierung – Krallen ziehen sich nacheinander, Text folgt.
- **Bewegung reduzieren:** nur sanftes Einblenden, keine Verschiebung, kein Skalieren.

## Do's and Don'ts

### Do:
- **Do** Rot nur für das T, den aktiven Tab, eine Hauptaktion pro Ansicht und den heutigen Tag verwenden.
- **Do** Ansichtstitel und Marke als Chromverlauf setzen (bewusst gewählt, Prüfer-Ausnahme).
- **Do** jede Fläche mit Lichtkante bauen (`--gloss` + `--edge`).
- **Do** Tippflächen mindestens 44 px hoch halten, Aufklapp-Karten über die ganze Kopfzeile antippbar.
- **Do** in Kopfzeilen Zahlen zeigen statt Mini-Diagrammen.

### Don't:
- **Don't** Rot für Warnungen, Erfolge, Ränder oder Flächen einsetzen.
- **Don't** einen hellen Modus bauen: AOS ist nur dunkel.
- **Don't** Text unter 12 px setzen.
- **Don't** farbige Leuchtschatten außer dem roten Glühen unter Signal-Elementen.
