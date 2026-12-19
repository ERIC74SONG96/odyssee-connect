-- Tests de la migration 033 : trace du consentement des inscrits (non bloquant).
\set ON_ERROR_STOP on
begin;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000330e01', 'evenement', 'soiree', 'Soirée 33', true, 'soiree-33', current_date + 4, 'participation');
set local role anon;
do $t$ declare b1 jsonb; b2 jsonb; begin
  b1 := public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000330e01', 'nom', 'Un', 'prenom', 'Awa', 'telephone', '+32470330001', 'consentement', true));
  b2 := public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000330e01', 'nom', 'Deux', 'prenom', 'Ali', 'telephone', '+32470330002'));
  if b1 ->> 'reference' is null or b2 ->> 'reference' is null then raise exception 'ÉCHEC : inscription refusée'; end if;
  perform set_config('t33.r1', b1 ->> 'reference', true); perform set_config('t33.r2', b2 ->> 'reference', true);
end $t$;
reset role;
do $t$ begin
  if (select consentement_le from public.participations where reference = current_setting('t33.r1')) is null then raise exception 'ÉCHEC : consentement non tracé'; end if;
  if (select consentement_le from public.participations where reference = current_setting('t33.r2')) is not null then raise exception 'ÉCHEC : consentement inventé'; end if;
end $t$;
rollback;
\echo 'verifier_033 : OK'
