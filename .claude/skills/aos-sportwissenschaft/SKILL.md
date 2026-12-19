---
name: aos-sportwissenschaft
description: Verbindliche Regeln, wie AOS trainingswissenschaftliches Wissen recherchiert, bewertet und als Vorschlag ablegt. Nutzen bei jeder Recherche zu Training, Periodisierung, Kraft/Power/Speed, Richtungswechsel, Verletzungsprävention, In-Season, Taper oder Amateursport; vor jeder Änderung an Lernbasis, plan.json, Übungsdatenbank oder Trainingspfaden, die sich auf Studien stützt; bei der monatlichen Evidenz-Recherche und bei Umsetzungs-Sessions für freigegebene Vorschläge.
---

# AOS Sportwissenschaft – Recherche, Bewertung, Freigabe

Eigener Skill des Projekts (keine Fremdquelle). Er legt fest, wie neues Trainingswissen in AOS kommt: **finden → prüfen → Vorschlag → Freigabe durch den Admin → eigene Umsetzungs-Session.** Ohne Freigabe ändert keine Recherche die Planung.

Dieses Repo ist öffentlich. Der Skill enthält keine Werte eines Athleten. Persönliche Daten, Grenzwerte einzelner Athleten und die Vorschläge selbst liegen im privaten Datenrepo `AOS_DATA`.

## 1. Wo was liegt

| Was | Ort |
|---|---|
| Vorschläge (offen / angenommen / abgelehnt) | `AOS_DATA/docs/evidenz/vorschlaege/`, `angenommen/`, `abgelehnt/` |
| Übersicht aller Vorschläge mit Status | `AOS_DATA/docs/evidenz/README.md` |
| Bereits geprüfte Quellen (Duplikatprüfung) | `AOS_DATA/docs/evidenz/quellenregister.md` |
| Vorlage für einen Vorschlag | `AOS_DATA/docs/evidenz/VORLAGE.md` |
| Evidenzstufen, Abwägung der Muster | Sessionplaner-Spezifikation 18.1 (`AOS_DATA/docs`) |
| Profi-Daten, Amateur-Niveau | Sessionplaner-Spezifikation 19.1 und 19.2 |
| Sprung- und Sprintvolumen je Phase | Sessionplaner-Spezifikation 3.5 |
| Lernbasis | `AOS_DATA/docs/AOS_Planungswissen.json` |
| Parameter der Engine | `AOS_DATA/planner/plan.json` (`rules.gelernte_muster`, `rules.referenzen`, Phasen) |
| Positionsgruppen | `AOS_DATA/docs/AOS_Trainingspfade.json`, `AOS_DATA/db/AOS_Uebungsdatenbank.json` |

Vor jeder Recherche: `quellenregister.md` und `README.md` lesen. Eine Quelle, die dort schon steht, wird nicht neu bewertet, außer es gibt eine Aktualisierung (neue Version, Korrektur, Rückzug).

## 2. Rangfolge der Quellen

1. **Meta-Analysen und systematische Reviews** (inkl. Umbrella-Reviews, Netzwerk-Meta-Analysen)
2. **Positionspapiere** von NSCA, ACSM, IOC (auch CSCCa, UEFA/FIFA-Konsens, wenn fachlich passend)
3. **Football-spezifische Studien** (College, NFL, Europa)
4. **Andere Teamsportarten** (Rugby, Fußball, Australian Football, Handball, Basketball)
5. **Praxisquellen**: hochgeladene Trainingspläne und Coach-Vorlagen. Nur als Praxismuster (wie wird gebaut), **nie als Beleg** für eine Wirkung.

Eine Aussage wird aus der höchsten verfügbaren Stufe begründet. Einzelstudien (Stufe 3/4) dürfen eine Übersichtsarbeit präzisieren (z. B. Positionsbezug), ihr aber nicht widersprechen, ohne dass der Widerspruch im Vorschlag offen steht.

## 3. Werkzeuge

1. **PubMed-Connector** (`search_articles`, `get_article_metadata`) und **Consensus-Connector** (`search`) zuerst. Kurze Suchbegriffe, Englisch, nach Übersichtsarbeiten zuerst suchen („meta-analysis“, „systematic review“ in den Suchbegriffen).
2. **Websuche nur ergänzend**: Positionspapiere, Volltexte, Verlagsseiten, Rückzugsprüfung.
3. **Jede Aussage mit DOI oder Link.** Ohne DOI/Link kein Beleg.
4. **Rückzug prüfen:** In den PubMed-Metadaten `notices` lesen (retraction, expression of concern, correction). Zurückgezogene Studien **nie verwenden**, auch nicht als Zusatzbeleg; im Quellenregister unter „Nicht verwenden“ eintragen. Bei „expression of concern“ höchstens Stufe C, mit Hinweis. Korrekturen lesen, ob sie die Aussage betreffen.
5. Zahlen nur aus Abstract oder Volltext, mit Angabe woher. Nichts schätzen, ohne es als Schätzung zu kennzeichnen.

## 4. Evidenzstufen (wie Sessionplaner 18.1)

| Stufe | Bedeutung |
|---|---|
| **A** | mehrere Übersichtsarbeiten, einheitliches Ergebnis |
| **B** | gute Studienlage, Wirkung hängt von Kontext oder Person ab (auch: eine gute Meta-Analyse, andere uneinheitlich) |
| **C** | plausibel, wenig direkte Daten |

Herabstufen, wenn: fast nur Nachwuchs- oder Untrainierten-Daten, sehr kleine Studienzahl, hohe Heterogenität ohne Erklärung, Ergebnis nur im Vorher-Nachher-Vergleich (nicht gegen Kontrollgruppe). Positionspapiere zählen als B, wenn sie nicht selbst systematisch belegt sind.

## 5. Übertrag auf AOS

AOS-Athleten sind **immer Amateure** (Spezifikation 19.2). Für jede Erkenntnis festhalten:

- **Population der Studien:** Sportart, Niveau, Alter, Geschlecht, Trainingsstand.
- **Gilt für:** Positionsgruppe(n) (OL, DL, LB, TE, RB, WR, DB, QB), Phase (P1–P5, In-Season), Erfahrung (Einsteiger / fortgeschritten), Kraftniveau (e1RM/Körpergewicht, wenn relevant), nötige Ausstattung oder Feldzugang.
- **Profi-Daten nie 1:1** (Spezifikation 19.1): nie als Ziel; absolute Werte nur niveaugleich; Elite-Werte nur über den Amateur-Faktor; Planwirkung aus Referenzen nur über die Reihenfolge von Übungskandidaten.
- **Konservativ übertragen:** Wenn eine Wirkung nur bei Trainierten oder Starken gezeigt ist, gilt sie in AOS erst ab „fortgeschritten“ bzw. ab einer Kraftschwelle. Bei Unsicherheit die vorsichtigere Dosierung.
- Wirkung immer als **Option mit Abwägung** (Spezifikation 18.1: Gruppenpassung, Erfahrung, Phase, Readiness, Kraftniveau, Budget je Einheit, Zeitbudget), nie als Pflicht für alle.

## 6. Feste Grenzen

Keine Recherche hebt diese Grenzen auf. Ein Vorschlag, der eine davon berührt, wird als **„berührt feste Grenze“** markiert und braucht die ausdrückliche Zustimmung des Admins zu genau diesem Punkt; ohne sie wird er nicht umgesetzt.

1. **Kein Training bis zum Versagen** (kein AMRAP, keine Sätze bis zum Muskelversagen).
2. **RPE-Obergrenzen je Phase** wie in `plan.json` (`rpe_cap` der Phasen und des Einstiegs). Kein Vorschlag erhöht sie.
3. **Obergrenzen für Sprungkontakte und Sprintvolumen** (Spezifikation 3.5, Wiedereinstieg 19.6): keine Erhöhung der Spannen, Steigerung von Woche zu Woche höchstens wie dort festgelegt; Sprints und Schlitten zählen zum Sprintvolumen, Landungen zu den Kontakten.
4. **Maximale Einheitsdauer des Athleten** (Profilwert „Zeit pro Einheit“). Neues muss ins Zeitbudget passen oder etwas ersetzen.
5. **Keine Reißen-Varianten** (Snatch und Ableitungen).
6. **Keine medizinischen Ratschläge**: keine Diagnosen, keine Reha- oder Behandlungspläne, keine Aussagen zu Medikamenten. Verletzungsprävention nur als Trainingsinhalt für Gesunde; bei Beschwerden verweist AOS auf Ärztin/Arzt bzw. Physiotherapie.

Außerdem gelten die übrigen AOS-Grundregeln: freie Gewichte bevorzugt, Athletik vor Bodybuilding, Ausschlüsse der Positionsgruppen (Trainingspfade), Nutzerentscheidungen.

## 7. Ausgabeformat eines Vorschlags

Eine Datei je Vorschlag: `AOS_DATA/docs/evidenz/vorschlaege/EV-JJJJ-MM-NN-kurzname.md` (NN = laufende Nummer im Monat). Aufbau nach `VORLAGE.md`:

```
# EV-JJJJ-MM-NN · Titel
Status: offen · erstellt: TT.MM.JJJJ · Lauf: monatlich | von Hand

| Feld | Inhalt |
|---|---|
| Erkenntnis | ein Satz |
| Quellen | Autor Jahr, Typ, n Studien/Personen, [DOI](https://doi.org/…) – je Quelle eine Zeile |
| Evidenzstufe | A / B / C, mit Begründung in einem Satz |
| Population der Studien | Sportart, Niveau, Alter, Trainingsstand |
| Gilt in AOS für | Positionsgruppen · Phase · Erfahrung · Kraftniveau · Ausstattung |
| Betroffener Bereich | Regel (z. B. R4, 3.5, 19.6) · Übung (id) · Phase · Positionsgruppe |
| Konkrete Änderung | was genau in Lernbasis / plan.json / Übungsdatenbank / Trainingspfaden geändert würde |
| Erwartete Wirkung | was sich im Plan und beim Athleten ändert |
| Risiko | Belastung, Verletzung, Zeit, Fehlanwendung; feste Grenze berührt? ja/nein |
| Abgleich mit dem Stand | neu / bestätigt / widerspricht – mit Verweis auf die Stelle in AOS |

## Begründung
kurz, eigene Worte, keine langen Zitate

## Entscheidung
(leer lassen – trägt der Admin ein: angenommen / abgelehnt / zurückgestellt, Datum, Begründung)
```

Regeln: höchstens ein kurzes Zitat (< 15 Wörter) je Quelle, sonst eigene Worte. Keine Daten einzelner Athleten im Vorschlag, nur Gruppen und Profile. Abgleich „bestätigt“ heißt: AOS macht es schon so, nur der Beleg wird ins Quellenregister übernommen (keine Planänderung).

## 8. Ablauf

1. **Recherche** (monatliche Aufgabe oder von Hand): nach diesem Skill suchen und bewerten; Vorschlag in `vorschlaege/` ablegen; Zeile in `README.md` (Status „offen“); neue Quellen ins `quellenregister.md` (Status „vorgeschlagen“). Ändert **nie** `plan.json`, Übungsdatenbank, Trainingspfade, Lernbasis oder Code.
2. **Freigabe durch den Admin:** im GitHub-Issue oder im Chat „angenommen“, „abgelehnt“ oder „zurückgestellt“, bei Bedarf mit Einschränkung (z. B. nur für bestimmte Gruppen).
3. **Abgelehnt:** Datei nach `abgelehnt/` verschieben, Entscheidung mit Datum und Begründung eintragen, README und Quellenregister aktualisieren, Issue schließen. Keine Planänderung.
4. **Angenommen → eigene Umsetzungs-Session** (nie im selben Lauf wie die Recherche):
   1. Vorher-Stand sichern: `python tests/gruppen.py <Übungsdatenbank>` und die Prüfprofile (`tests/referenzen.py`, `tests/import.py`, Klicktest `tests/smoke.py`) laufen lassen und die geplanten Einheiten der Testprofile festhalten.
   2. Änderung umsetzen, nur über die vorgesehenen Wege: Lernbasis (`AOS_Planungswissen.json`) und `plan.json`; Übungsdatenbank bzw. Trainingspfade nur, wenn der Vorschlag es nennt; Gruppenregeln nur über `tools/tp-gen.py`. Code nur, wenn ohne Code nicht möglich, dann mit Migration und `./tools/bump-cache.sh` nach den Regeln in `CLAUDE.md`.
   3. Nachher: dieselben Tests; Unterschiede der Testprofile je Gruppe gegenüberstellen und prüfen, dass nur die erwarteten Stellen anders sind und keine feste Grenze verletzt ist.
   4. Dokumentation: Sessionplaner-Spezifikation (passender Abschnitt, z. B. 18.1-Tabelle), Quellenregister (Status „übernommen“), Datei nach `angenommen/` mit Entscheidung und Umsetzungsdatum, README, Projektdokumente im Claude-Projekt „AOS“ (z. B. Evidenzcheck), `ROADMAP.md` falls ein Task entsteht. Issue mit Kurzbericht schließen.
5. **Rückzug einer übernommenen Quelle:** sofort als neuen Vorschlag melden (Abgleich „widerspricht“), Quelle im Register auf „Nicht verwenden“.

## 9. Monatliche Recherche – Grenzen

- Themen: Football-S&C und die Themen der AOS-Planung (Periodisierung, Kraft/Power/Speed, Beschleunigung, Richtungswechsel, Verletzungsprävention je Position, In-Season, Taper, Amateursport).
- Suchfenster: Veröffentlichungen seit dem letzten Lauf (Datum in `README.md`), zusätzlich ältere Übersichtsarbeiten, wenn ein Thema noch keine Quelle im Register hat.
- **Höchstens 5 Vorschläge pro Lauf, nur Evidenz A oder B.** C-Funde höchstens als Zeile „beobachtet“ im Issue.
- Duplikate gegen `quellenregister.md` (DOI) und offene Vorschläge prüfen.
- Findet der Lauf nichts Relevantes, steht das kurz im Issue. Keine Vorschläge erzwingen.
- Je Lauf ein GitHub-Issue in `AOS_DATA` mit Zusammenfassung (Titel, Stufe, betroffener Bereich, Abgleich je Vorschlag; Links zu den Dateien).
