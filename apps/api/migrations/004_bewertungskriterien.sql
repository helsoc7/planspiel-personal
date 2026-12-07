-- Abgehakte Bewertungskriterien je Gruppe und Runde (Indizes in die Kriterienliste der Runde).
alter table bewertungen add column kriterien jsonb not null default '[]';
