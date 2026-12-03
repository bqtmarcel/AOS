-- AOS · Ranglisten: Pound for Pound über den AOS-Kraftindex statt DOTS (03.12.2026)
-- Die Spalte score enthielt bisher DOTS-Werte. Damit keine alten und neuen Werte gemischt angezeigt werden,
-- werden die Scores geleert; jede App rechnet ihren Kraftindex beim nächsten Abgleich neu und lädt ihn hoch.
-- Werte (geschätztes 1RM) bleiben unverändert.
update public.rankings set score = null where score is not null;
comment on column public.rankings.score is 'AOS-Kraftindex (Last / KG^b × 10, Oba et al. 2014); nur Kraft-Disziplinen';
