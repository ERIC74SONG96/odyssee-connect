-- Tests de la migration 036 : contact affiché en bas du visuel.
\set ON_ERROR_STOP on
begin;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000036a000', 'org-36', 'Organisation 36') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, lieu, modules) values
  ('00000000-0000-0000-0000-000000360e01', 'evenement', 'soiree', 'Soirée 36', true, 'soiree-36', '00000000-0000-0000-0000-00000036a000', current_date + 3, 'Landen',
   jsonb_build_object('cadre_contact', '<b>+32 466 14 31 24</b> / +32 485 07 94 39 ; écrivez-moi ! 0123456789012345678901234567890', 'cadre_phrase', 'JE SERAI LÀ !')),
  ('00000000-0000-0000-0000-000000360e02', 'evenement', 'soiree', 'Soirée 36 bis', true, 'soiree-36-bis', '00000000-0000-0000-0000-00000036a000', current_date + 4, 'Landen', '{}'::jsonb);
set local role anon;
do $t$ declare a record; b record; begin
  select * into a from public.evenements_publics() where slug = 'soiree-36';
  select * into b from public.evenements_publics() where slug = 'soiree-36-bis';
  if a.cadre_contact is null or char_length(a.cadre_contact) > 48 or a.cadre_contact ~ '[^0-9+ /.()-]' or a.cadre_contact !~ '^\+32 466 14 31 24' then
    raise exception 'ÉCHEC : contact non nettoyé (%)', a.cadre_contact; end if;
  if a.cadre_phrase is distinct from 'JE SERAI LÀ !' then raise exception 'ÉCHEC : phrase perdue (%)', a.cadre_phrase; end if;
  if b.cadre_contact is not null then raise exception 'ÉCHEC : contact inventé (%)', b.cadre_contact; end if;
end $t$;
reset role;
-- Données CMCI : appliquées une fois, sans écraser un contact choisi
delete from public.evenements where slug = 'cmci-nouvel-an-2027' and not exists (select 1 from public.participations p where p.evenement_id = evenements.id);
update public.evenements set slug = 'cmci-ancien-test-36' where slug = 'cmci-nouvel-an-2027';
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, lieu, modules) values
  ('00000000-0000-0000-0000-000000360e03', 'evenement', 'soiree', 'CMCI test', true, 'cmci-nouvel-an-2027', current_date + 5, 'Landen', '{"cadre_phrase": "JE SERAI LÀ !"}');
\i supabase/migrations/036_contact_visuel.sql
do $t$ declare m jsonb; begin
  select modules into m from public.evenements where id = '00000000-0000-0000-0000-000000360e03';
  if m ->> 'cadre_contact' <> '+32 466 14 31 24 / +32 485 07 94 39' or m ->> 'cadre_phrase' <> 'JE SERAI LÀ !' then raise exception 'ÉCHEC : données CMCI (%)', m; end if;
  update public.evenements set modules = modules || '{"cadre_contact": "+32 400 00 00 00"}' where id = '00000000-0000-0000-0000-000000360e03';
end $t$;
\i supabase/migrations/036_contact_visuel.sql
do $t$ begin
  if (select modules ->> 'cadre_contact' from public.evenements where id = '00000000-0000-0000-0000-000000360e03') <> '+32 400 00 00 00' then
    raise exception 'ÉCHEC : 036 écrase le contact choisi'; end if;
end $t$;
rollback;
\echo 'verifier_036 : OK'
