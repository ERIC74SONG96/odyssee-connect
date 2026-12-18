-- Tests de la migration 029 : onglet « Équipe » de l'espace organisateur.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000029a1', 'owner29@exemple.be'), ('00000000-0000-0000-0000-0000000029a2', 'admin29@exemple.be'),
  ('00000000-0000-0000-0000-0000000029a3', 'scan29@exemple.be'), ('00000000-0000-0000-0000-0000000029a4', 'lect29@exemple.be'),
  ('00000000-0000-0000-0000-0000000029b1', 'autre29@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000029a000', 'org-29', 'Organisation 29'), ('00000000-0000-0000-0000-00000029b000', 'org-29b', 'Autre 29') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut) values
  ('00000000-0000-0000-0000-000000290e01', 'evenement', 'soiree', 'Soirée 29', true, 'soiree-29', '00000000-0000-0000-0000-00000029a000', current_date + 5);
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000029a000', '00000000-0000-0000-0000-0000000029a1', 'owner'), ('00000000-0000-0000-0000-00000029a000', '00000000-0000-0000-0000-0000000029a2', 'admin'),
  ('00000000-0000-0000-0000-00000029a000', '00000000-0000-0000-0000-0000000029a3', 'scanner'), ('00000000-0000-0000-0000-00000029a000', '00000000-0000-0000-0000-0000000029a4', 'lecteur'),
  ('00000000-0000-0000-0000-00000029b000', '00000000-0000-0000-0000-0000000029b1', 'owner');
insert into public.invitations_equipe (organisation_id, evenement_id, role, jeton_hash, email, expire_le) values
  ('00000000-0000-0000-0000-00000029a000', '00000000-0000-0000-0000-000000290e01', 'scanner', public._empreinte(repeat('9', 64)), 'cache@exemple.be', now() + interval '1 day');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029a1';
do $t$ declare r jsonb; begin
  r := public.org_equipe('00000000-0000-0000-0000-000000290e01');
  if jsonb_array_length(r -> 'membres') <> 4 or r -> 'membres' -> 0 ->> 'role' <> 'owner' or (r -> 'membres' -> 0 ->> 'moi')::boolean is not true then raise exception 'ÉCHEC : équipe %', r; end if;
  if r::text like '%autre29%' then raise exception 'ÉCHEC : membre d''une autre organisation visible'; end if;
  if jsonb_array_length(r -> 'invitations') <> 1 or r::text like '%cache@%' or r::text ~ '[0-9a-f]{64}' then raise exception 'ÉCHEC : invitation exposée %', r; end if;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029a2';
do $t$ begin perform public.org_equipe('00000000-0000-0000-0000-000000290e01'); end $t$;   -- admin : autorisé
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029a3';
do $t$ begin
  begin perform public.org_equipe('00000000-0000-0000-0000-000000290e01'); raise exception 'ÉCHEC : accueil (scanner) voit l''équipe';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029a4';
do $t$ begin
  begin perform public.org_equipe('00000000-0000-0000-0000-000000290e01'); raise exception 'ÉCHEC : lecteur voit l''équipe';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029b1';
do $t$ begin
  begin perform public.org_equipe('00000000-0000-0000-0000-000000290e01'); raise exception 'ÉCHEC : responsable d''une autre organisation voit l''équipe';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000029a1';
do $t$ begin
  begin perform public.org_equipe('00000000-0000-0000-0000-0000000029ff'); raise exception 'ÉCHEC : événement inexistant accepté';
  exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
do $t$ begin
  if not exists (select 1 from public.odyris_journal where action = 'organisateur_voir_equipe') then raise exception 'ÉCHEC : consultation non journalisée'; end if;
end $t$;
rollback;
\echo 'verifier_029 : OK'
