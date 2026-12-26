-- Revue 2 n°90 : supprimer un événement efface ses billets, leurs liens aux comptes et ses pointages,
-- sans toucher aux billets d'un autre événement.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000de01', 'compte-sup@exemple.be') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu) values
  ('00000000-0000-0000-0000-00000000de0e', 'evenement', 'soiree', 'À supprimer', true, 'a-supprimer-de', current_date + 3, 'participation', 'Salle'),
  ('00000000-0000-0000-0000-00000000de0f', 'evenement', 'soiree', 'À garder', true, 'a-garder-de', current_date + 4, 'participation', 'Salle');
insert into public.participations (id, reference, evenement_id, nom, prenom, telephone) values
  ('00000000-0000-0000-0000-00000000dea1', 'PAR-SUPDE1', '00000000-0000-0000-0000-00000000de0e', 'N', 'P', '+32470000901'),
  ('00000000-0000-0000-0000-00000000dea2', 'PAR-SUPDE2', '00000000-0000-0000-0000-00000000de0f', 'N', 'P', '+32470000902');
insert into public.billets_comptes (participation_id, compte_id, jeton) values
  ('00000000-0000-0000-0000-00000000dea1', '00000000-0000-0000-0000-00000000de01', repeat('a', 64)),
  ('00000000-0000-0000-0000-00000000dea2', '00000000-0000-0000-0000-00000000de01', repeat('b', 64));
insert into public.pointages (evenement_id, participation_id, resultat) values
  ('00000000-0000-0000-0000-00000000de0e', '00000000-0000-0000-0000-00000000dea1', 'accepte'),
  ('00000000-0000-0000-0000-00000000de0f', '00000000-0000-0000-0000-00000000dea2', 'accepte');
delete from public.evenements where id = '00000000-0000-0000-0000-00000000de0e';
do $t$ begin
  if exists (select 1 from public.participations where id = '00000000-0000-0000-0000-00000000dea1') then raise exception 'ÉCHEC : billet resté'; end if;
  if exists (select 1 from public.billets_comptes where participation_id = '00000000-0000-0000-0000-00000000dea1') then raise exception 'ÉCHEC : lien au compte resté'; end if;
  if exists (select 1 from public.pointages where evenement_id = '00000000-0000-0000-0000-00000000de0e') then raise exception 'ÉCHEC : pointage resté'; end if;
  if not exists (select 1 from public.billets_comptes where participation_id = '00000000-0000-0000-0000-00000000dea2')
     or not exists (select 1 from public.pointages where evenement_id = '00000000-0000-0000-0000-00000000de0f') then
    raise exception 'ÉCHEC : l''autre événement a perdu des données';
  end if;
end $t$;
\echo 'verifier_suppression_evenement : OK'
rollback;
