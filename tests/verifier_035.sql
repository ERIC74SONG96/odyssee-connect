-- Tests de la migration 035 : logo et phrase du visuel dans la liste publique des événements.
\set ON_ERROR_STOP on
begin;
insert into public.organisations (id, slug, nom, logo_url) values ('00000000-0000-0000-0000-00000035a000', 'org-35', 'Organisation 35', 'https://exemple.be/logo-org.png') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, lieu, modules) values
  ('00000000-0000-0000-0000-000000350e01', 'evenement', 'soiree', 'Soirée 35', true, 'soiree-35', '00000000-0000-0000-0000-00000035a000', current_date + 3, 'Landen',
   jsonb_build_object('cadre_phrase', E'  Je serai là !\n et encore beaucoup trop long  ', 'secret_interne', 'ne doit pas sortir')),
  ('00000000-0000-0000-0000-000000350e02', 'evenement', 'soiree', 'Soirée 35 bis', true, 'soiree-35-bis', '00000000-0000-0000-0000-00000035a000', current_date + 4, 'Landen', '{}'::jsonb);
update public.evenements set logo_url = 'https://exemple.be/logo-ev.png' where id = '00000000-0000-0000-0000-000000350e02';
set local role anon;
do $t$ declare a record; b record; begin
  select * into a from public.evenements_publics() where slug = 'soiree-35';
  select * into b from public.evenements_publics() where slug = 'soiree-35-bis';
  if a.logo_url is distinct from 'https://exemple.be/logo-org.png' then raise exception 'ÉCHEC : logo de l''organisation absent (%)', a.logo_url; end if;
  if b.logo_url is distinct from 'https://exemple.be/logo-ev.png' then raise exception 'ÉCHEC : le logo de l''événement ne prime pas (%)', b.logo_url; end if;
  if a.cadre_phrase is null or char_length(a.cadre_phrase) > 24 or a.cadre_phrase ~ '[[:cntrl:]]' or a.cadre_phrase !~ '^Je serai là !' then
    raise exception 'ÉCHEC : phrase non nettoyée (%)', a.cadre_phrase; end if;
  if b.cadre_phrase is not null then raise exception 'ÉCHEC : phrase inventée (%)', b.cadre_phrase; end if;
  if (select count(*) from public.evenements_publics() x where x.slug like 'soiree-35%') <> 2 then raise exception 'ÉCHEC : événements manquants'; end if;
end $t$;
reset role;
-- Les autres clés de modules ne sortent pas
do $t$ begin
  if exists (select 1 from public.evenements_publics() x where row_to_json(x)::text like '%secret_interne%' or row_to_json(x)::text like '%ne doit pas sortir%') then
    raise exception 'ÉCHEC : clé interne de modules exposée'; end if;
end $t$;
-- La mise à jour de données de 035 : appliquée sur un événement « cmci-nouvel-an-2027 », sans écraser un choix existant
-- (la base de test peut déjà contenir cet événement : on le met dans un état connu)
delete from public.evenements where slug = 'cmci-nouvel-an-2027'
   and not exists (select 1 from public.participations p where p.evenement_id = evenements.id);
update public.evenements set slug = 'cmci-ancien-test' where slug = 'cmci-nouvel-an-2027';
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, lieu, modules) values
  ('00000000-0000-0000-0000-000000350e03', 'evenement', 'soiree', 'CMCI test', true, 'cmci-nouvel-an-2027', current_date + 5, 'Landen', '{"mini_app": true}');
\i supabase/migrations/035_visuel_evenement.sql
do $t$ declare e record; begin
  select * into e from public.evenements where id = '00000000-0000-0000-0000-000000350e03';
  if e.logo_url <> 'https://inscription.odyssee-env.com/images/logo-cmci.png' or e.modules ->> 'cadre_phrase' <> 'JE SERAI LÀ !' or (e.modules ->> 'mini_app')::boolean is not true then
    raise exception 'ÉCHEC : données CMCI non appliquées (%, %)', e.logo_url, e.modules; end if;
  update public.evenements set logo_url = 'https://exemple.be/autre.png', modules = modules || '{"cadre_phrase": "AUTRE"}' where id = e.id;
end $t$;
\i supabase/migrations/035_visuel_evenement.sql
do $t$ begin
  if (select logo_url from public.evenements where id = '00000000-0000-0000-0000-000000350e03') <> 'https://exemple.be/autre.png'
     or (select modules ->> 'cadre_phrase' from public.evenements where id = '00000000-0000-0000-0000-000000350e03') <> 'AUTRE' then
    raise exception 'ÉCHEC : 035 écrase un choix de l''organisateur'; end if;
end $t$;
rollback;
\echo 'verifier_035 : OK'
