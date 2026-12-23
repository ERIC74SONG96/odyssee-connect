-- Tests de la migration 046 : accueil en direct.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000046a1', 'owner46@exemple.be'), ('00000000-0000-0000-0000-0000000046a2', 'scan46@exemple.be'),
  ('00000000-0000-0000-0000-0000000046a3', 'lect46@exemple.be'), ('00000000-0000-0000-0000-0000000046a4', 'autre46@exemple.be')
on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000046a000', 'org-46', 'Organisation 46') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000046a000', '00000000-0000-0000-0000-0000000046a1', 'owner'),
  ('00000000-0000-0000-0000-00000046a000', '00000000-0000-0000-0000-0000000046a2', 'scanner'),
  ('00000000-0000-0000-0000-00000046a000', '00000000-0000-0000-0000-0000000046a3', 'lecteur');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000460e01', 'evenement', 'soiree', 'Soirée 46', true, 'soiree-46', '00000000-0000-0000-0000-00000046a000', current_date, 'participation');
insert into public.participations (evenement_id, reference, prenom, nom, telephone, personnes, statut, arrivee_le) values
  ('00000000-0000-0000-0000-000000460e01', 'PAR-46A1', 'Awa', 'Un', '+32470460001', 2, 'present', now() - interval '1 minute'),
  ('00000000-0000-0000-0000-000000460e01', 'PAR-46A2', 'Bob', 'Deux', '+32470460002', 1, 'inscrit', null),
  ('00000000-0000-0000-0000-000000460e01', 'PAR-46A3', 'Cé', 'Trois', '+32470460003', 3, 'annule', now() - interval '2 minutes');

set local role authenticated;
-- Responsable : compteurs (annulés exclus) et arrivées sans téléphone
set local request.jwt.uid = '00000000-0000-0000-0000-0000000046a1';
do $t$ declare r jsonb; begin
  r := public.accueil_direct('00000000-0000-0000-0000-000000460e01');
  if (r -> 'compteurs' ->> 'inscrits')::int <> 3 or (r -> 'compteurs' ->> 'presents')::int <> 2 then raise exception 'ÉCHEC : compteurs %', r -> 'compteurs'; end if;
  if jsonb_array_length(r -> 'arrivees') <> 1 or r -> 'arrivees' -> 0 ->> 'prenom' <> 'Awa' then raise exception 'ÉCHEC : arrivées %', r -> 'arrivees'; end if;
  if r::text like '%+3247046%' then raise exception 'ÉCHEC : téléphone renvoyé'; end if;
  if (r ->> 'curseur')::timestamptz > clock_timestamp() - interval '14 seconds' then raise exception 'ÉCHEC : curseur sans recul'; end if;
  -- Depuis maintenant : rien de nouveau
  r := public.accueil_direct('00000000-0000-0000-0000-000000460e01', clock_timestamp());
  if jsonb_array_length(r -> 'arrivees') <> 0 then raise exception 'ÉCHEC : ancienne arrivée renvoyée'; end if;
end $t$;
-- Lecteur : autorisé ; scanner et compte extérieur : refusés
set local request.jwt.uid = '00000000-0000-0000-0000-0000000046a3';
do $t$ begin perform public.accueil_direct('00000000-0000-0000-0000-000000460e01'); end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000046a2';
do $t$ begin
  begin perform public.accueil_direct('00000000-0000-0000-0000-000000460e01'); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000046a4';
do $t$ begin
  begin perform public.accueil_direct('00000000-0000-0000-0000-000000460e01'); raise exception 'ÉCHEC : compte extérieur autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
set local role anon;
do $t$ begin
  begin perform public.accueil_direct('00000000-0000-0000-0000-000000460e01'); raise exception 'ÉCHEC : anonyme autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
\echo 'Migration 046 : tous les tests passent'
rollback;
