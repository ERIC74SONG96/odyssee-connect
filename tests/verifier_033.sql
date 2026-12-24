-- Tests de la migration 033 : trace du consentement des inscrits (exigé depuis 042).
\set ON_ERROR_STOP on
begin;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000330e01', 'evenement', 'soiree', 'Soirée 33', true, 'soiree-33', current_date + 4, 'participation');
set local role anon;
do $t$ declare b1 jsonb; b2 jsonb; begin
  b1 := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000330e01', 'nom', 'Un', 'prenom', 'Awa', 'telephone', '+32470330001', 'consentement', true));
  -- Depuis 042, sans accord l'inscription est refusée par le serveur (et non plus seulement non tracée)
  begin b2 := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000330e01', 'nom', 'Deux', 'prenom', 'Ali', 'telephone', '+32470330002'));
    raise exception 'ÉCHEC : inscription sans consentement acceptée';
  exception when raise_exception then if sqlerrm not like '%accord%obligatoire%' then raise; end if; end;
  begin b2 := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000330e01', 'nom', 'Deux', 'prenom', 'Ali', 'telephone', '+32470330002', 'consentement', false));
    raise exception 'ÉCHEC : consentement false accepté';
  exception when raise_exception then if sqlerrm not like '%accord%obligatoire%' then raise; end if; end;
  if b1 ->> 'reference' is null then raise exception 'ÉCHEC : inscription refusée'; end if;
  perform set_config('t33.r1', b1 ->> 'reference', true);
end $t$;
reset role;
do $t$ begin
  if (select consentement_le from public.participations where reference = current_setting('t33.r1')) is null then raise exception 'ÉCHEC : consentement non tracé'; end if;
end $t$;
rollback;
\echo 'verifier_033 : OK'
