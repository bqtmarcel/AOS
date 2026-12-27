# AOS – Roadmap bis zum Produktivbetrieb

Version 2 · Ziel: AOS so schnell wie möglich sicher für das ganze Team freigeben.
Fachliche Details: Spezifikationen in `AOS_DATA/docs`. Dieses Repo ist öffentlich: Hier stehen nur Aufgaben, keine persönlichen Werte.

**Leitbild:** AOS ist eine footballspezifische S&C-Coaching-KI für die Spieler der Red Tigers. Eine regelbasierte Engine plant für jeden Athleten vollautomatisch, abgestimmt auf seine Position und seine Daten. Im Coach-Chat übersetzt ein Sprachmodell nur Text in Engine-Befehle. Die App bleibt kompakt. Der Coach sieht alles, greift aber nicht in die Planung ein.

## So wird die Liste geführt

- `[ ]` offen · `[x]` erledigt, mit Datum am Ende (`✅ TT.MM.JJJJ`)
- 👤 = erledigt der Admin selbst · ohne Zeichen = erledigt Claude
- Erledigt heißt umgesetzt **und** geprüft.
- Keine Termine, nur die Reihenfolge: Stufe 1 → 2 → 3. Innerhalb einer Stufe geht alles parallel.

## Stufe 1 · Sicherheit und Betrieb

- [x] **H1** Eingeschleuster Code: Ein Spieler konnte über gespeicherte Werte Code in der Coach-Ansicht und in der Rangliste ausführen lassen. Ausgabe maskiert, Test mit einem Athleten voller Schadcode; kaputte Daten eines Athleten blockieren die Übersicht nicht mehr ✅ 27.12.2026
- [x] **H2** Zweite Sicherung im Browser: Es läuft nur das eigene App-Skript (Fingerabdruck in der Content-Security-Policy) ✅ 27.12.2026
- [x] **H3** Coach und Admin lesen nur noch Einheiten, Gewicht, Tests, Ziele und Profil (vorher alle Datenbereiche, auch Push-Abos); Grenzen für Datensatzgröße und Ranglisten-Einträge; gesperrte Konten ändern keine Ranglisten-Einträge ✅ 27.12.2026
- [x] **H4** Push-Versand nur an die echten Push-Dienste von Apple, Google, Mozilla und Microsoft, höchstens 10 Geräte je Athlet ✅ 27.12.2026
- [x] **H5** Tageslimit im Coach-Chat lässt sich nicht mehr durch gleichzeitige Anfragen umgehen (schützt das Kostenbudget) ✅ 27.12.2026
- [x] **H6** GitHub Actions „Datenbank“ und „Klicktest“ nur noch mit Leserechten aufs Repo ✅ 27.12.2026
- [ ] **M4.12** 👤 Eigenen E-Mail-Versand einrichten nach [`docs/EMAIL_VERSAND.md`](docs/EMAIL_VERSAND.md). Ohne ihn bekommen Spieler keine Einladung
- [ ] **H7** 👤 GitHub Pages umstellen: Settings → Pages → Source → **GitHub Actions** (einmalig, ein Tipp). Alles andere ist fertig und geprüft: Die Action „Klicktest“ testet, spielt dann die Datenbank ein und veröffentlicht erst danach. Bis zur Umstellung geht jeder Push weiter sofort an alle Nutzer
- [x] **H8** Backup jede Nacht statt wöchentlich, mit Konten und Ranglisten, 30 Tage aufbewahrt und dann automatisch gelöscht (nicht mehr in der Git-Historie, gelöschte Konten verschwinden damit auch aus den Backups). Wiederherstellung per Action, Anleitung `AOS_DATA/docs/WIEDERHERSTELLUNG.md`; in einer lokalen Nachbildung durchgespielt, Inhalt danach identisch ✅ 27.12.2026
- [x] **H9** Fremde Bausteine in den GitHub Actions beider Repos auf feste Versionen gesetzt ✅ 27.12.2026
- [ ] **H10** 👤 Zwei-Faktor-Anmeldung bei GitHub, Supabase und im E-Mail-Konto prüfen; alten GitHub-Token löschen (Settings → Developer settings → Personal access tokens)
- [x] **H11** Abmelden bietet „Abmelden und hier löschen“ für geteilte Geräte: sichert zuerst alles im Konto, entfernt dann Daten und Erinnerungen vom Gerät. Ohne Verbindung wird nichts gelöscht ✅ 27.12.2026
- [x] **H12** Persönliche Planungs- und Ernährungsregeln liest nur noch der Athlet selbst; Coach und Admin sehen im Konto nur Name, Rollen und Status ✅ 27.12.2026

## Stufe 2 · Pilot

- [ ] **M3.9** 👤 Fachliche Prüfung der Pläne P2–P5 in der Vergleichsansicht: Ein O-Liner trainiert erkennbar anders als ein Cornerback
- [ ] **M4.9** 👤 3–5 Pilot-Athleten einladen und eine Woche trainieren lassen
- [ ] **M4.10** Rückmeldungen umsetzen, auch zu Aufwärmen, Back-off-Lasten und Kontrastpaaren
- [ ] **M4.11** Abnahme: Onboarding ohne Hilfe geschafft · niemand sieht fremde Daten · Pläne passen zu Position und Ausstattung · Ranglisten zeigen nur Athleten mit Zustimmung · der Coach findet in unter einer Minute, wer seit 7 Tagen nicht trainiert hat und wessen Gewicht sich stark verändert

## Stufe 3 · Freigabe fürs Team

- [ ] **S.1** 👤 Alle Spieler und Coaches einladen

## Nach der Freigabe · Coach-Chat

Der Chat ist fertig gebaut, aber nicht nötig für den Start. Ohne API-Schlüssel antwortet er „noch nicht eingerichtet“, der Plan läuft normal.

- [ ] **C7** 👤 API-Schlüssel bei Anthropic anlegen (mit Ausgabenlimit), als GitHub-Secret `ANTHROPIC_API_KEY` eintragen, Action „Datenbank“ starten
- [ ] **C8** 👤 Pilot mit dem eigenen Konto: typische Sätze ausprobieren
- [ ] **C9** Prüfsatz mit echtem Modell (rund 60 Sätze, mindestens 95 % richtiges Werkzeug, keine erfundene Zahl)
- [ ] **C10** Freigabe fürs Team

## Später

- [ ] **L.1** Nachrichten Coach → Athlet: Bedarf mit dem Coach klären, dann entscheiden

## Erledigt (Einzelheiten in der Git-Historie dieser Datei)

- **M1 Neue Basis:** Datenbank, Login und Abgleich über Supabase ✅ 21.11.2026
- **M2 Engine personenneutral** ✅ 21.11.2026
- **M3 Positionsgruppen:** acht Gruppen, gelernte Muster, Anforderungsprofil, Übungswahl über Bewertung, kein Feldtraining (offen nur M3.9) ✅ 19.12.2026
- **M4 Einladungen und Onboarding:** Admin-Bereich, Einstieg, Datenexport und Kontolöschung, Erinnerungen, eigenes Trainingssystem übernehmen ✅ 04.12.2026
- **M5 Coach-Übersicht** ✅ 23.11.2026
- **M6 Ranglisten** mit AOS-Kraftindex ✅ 03.12.2026
- **E Evidenz-System:** läuft monatlich; neue Vorschläge gibt der Admin im Datenrepo frei ✅ 19.12.2026
- **C1–C6 Coach-Chat gebaut** ✅ 19.12.2026

## Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Ein Fehler trifft alle Athleten sofort | Klicktest vor jedem Push, bei Problemen zurück auf den letzten Stand; dauerhaft H7 |
| Datenverlust | Tägliches Backup, Daten zusätzlich auf den Geräten, geprobte Wiederherstellung |
| Positionspläne passen fachlich nicht | Prüfung M3.9 und Pilot vor der Freigabe |
