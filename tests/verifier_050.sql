-- Tests de la migration 050 : accueil en direct détaillé (refus, agent, compteur par agent).
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000050a1', 'owner50@exemple.be'), ('00000000-0000-0000-0000-0000000050a2', 'scan50@exemple.be'),
  ('00000000-0000-0000-0000-0000000050a3', 'lect50@exemple.be')
on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000050a000', 'org-50', 'Organisation 50') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000050a000', '00000000-0000-0000-0000-0000000050a1', 'owner'),
  ('00000000-0000-0000-0000-00000050a000', '00000000-0000-0000-0000-0000000050a2', 'scanner'),
  ('00000000-0000-0000-0000-00000050a000', '00000000-0000-0000-0000-0000000050a3', 'lecteur');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000500e01', 'evenement', 'soiree', 'Soirée 50', true, 'soiree-50', '00000000-0000-0000-0000-00000050a000', current_date, 'participation');
insert into public.participations (id, evenement_id, reference, prenom, nom, telephone, personnes, statut, arrivee_le) values
  ('00000000-0000-0000-0000-0000005000f1', '00000000-0000-0000-0000-000000500e01', 'PAR-50A1', 'Awa', 'Un', '+32470500001', 1, 'present', now() - interval '1 minute'),
  ('00000000-0000-0000-0000-0000005000f2', '00000000-0000-0000-0000-000000500e01', 'PAR-50A2', 'Bob', 'Deux', '+32470500002', 1, 'inscrit', null);
insert into public.pointages (evenement_id, participation_id, agent, resultat, created_at) values
  ('00000000-0000-0000-0000-000000500e01', '00000000-0000-0000-0000-0000005000f1', '00000000-0000-0000-0000-0000000050a2', 'accepte', now() - interval '1 minute'),
  ('00000000-0000-0000-0000-000000500e01', '00000000-0000-0000-0000-0000005000f1', '00000000-0000-0000-0000-0000000050a2', 'deja', now() - interval '30 seconds'),
  ('00000000-0000-0000-0000-000000500e01', null, '00000000-0000-0000-0000-0000000050a1', 'invalide', now() - interval '20 seconds');
-- Un autre événement : ses refus ne doivent jamais apparaître
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000500e02', 'evenement', 'soiree', 'Autre 50', true, 'autre-50', '00000000-0000-0000-0000-00000050a000', current_date, 'participation');
insert into public.pointages (evenement_id, participation_id, agent, resultat, created_at) values
  ('00000000-0000-0000-0000-000000500e02', null, '00000000-0000-0000-0000-0000000050a2', 'invalide', now() - interval '10 seconds');

set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000050a3';   -- lecteur
do $t$ declare r jsonb; begin
  r := public.accueil_direct('00000000-0000-0000-0000-000000500e01');
  if r -> 'arrivees' -> 0 ->> 'agent' <> 'scan50@exemple.be' then raise exception 'ÉCHEC : agent de l''arrivée %', r -> 'arrivees'; end if;
  if jsonb_array_length(r -> 'refus') <> 2 then raise exception 'ÉCHEC : refus %', r -> 'refus'; end if;
  if r -> 'refus' -> 0 ->> 'resultat' <> 'invalide' or r -> 'refus' -> 1 ->> 'prenom' <> 'Awa' then raise exception 'ÉCHEC : ordre ou contenu des refus %', r -> 'refus'; end if;
  if r -> 'agents' -> 0 ->> 'agent' <> 'scan50@exemple.be' or (r -> 'agents' -> 0 ->> 'entrees')::int <> 1 or (r -> 'agents' -> 0 ->> 'refus')::int <> 1 then raise exception 'ÉCHEC : agents %', r -> 'agents'; end if;
  if r::text like '%+3247050%' then raise exception 'ÉCHEC : téléphone renvoyé'; end if;
  r := public.accueil_direct('00000000-0000-0000-0000-000000500e01', clock_timestamp());
  if jsonb_array_length(r -> 'refus') <> 0 then raise exception 'ÉCHEC : anciens refus renvoyés'; end if;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000050a1';   -- responsable : autorisé, mêmes chiffres
do $t$ declare r jsonb; begin
  r := public.accueil_direct('00000000-0000-0000-0000-000000500e01');
  if jsonb_array_length(r -> 'refus') <> 2 or jsonb_array_length(r -> 'agents') <> 2 then raise exception 'ÉCHEC : responsable %', r; end if;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000050a2';   -- scanner : refusé
do $t$ begin
  begin perform public.accueil_direct('00000000-0000-0000-0000-000000500e01'); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
\echo 'verifier_050 : OK'
rollback;
