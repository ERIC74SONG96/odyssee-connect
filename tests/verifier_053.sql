-- Tests de la migration 053 : journal des comptes publics, limite de billets par adresse.
\set ON_ERROR_STOP on
begin;
-- 1. Création d'un compte : tracée dans le journal, sans adresse
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000053a1', 'compte53@exemple.be');
do $t$ begin
  if not exists (select 1 from public.odyris_journal where action = 'compte_public_cree' and cible = '00000000-0000-0000-0000-0000000053a1') then
    raise exception 'ÉCHEC : création du compte non tracée';
  end if;
  if exists (select 1 from public.odyris_journal where action = 'compte_public_cree' and details::text like '%compte53%') then
    raise exception 'ÉCHEC : adresse e-mail écrite dans le journal';
  end if;
end $t$;

-- 2. Limite : 5 billets actifs par adresse et par événement
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu) values
  ('00000000-0000-0000-0000-000000530e01', 'evenement', 'soiree', 'Soirée 53', true, 'soiree-53', current_date + 5, 'participation', 'Salle');
set local role anon;
do $t$ declare i int; r jsonb; begin
  for i in 1..5 loop
    r := public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000530e01', 'prenom', 'Ana' || i, 'nom', 'Test',
           'telephone', '+32470000053', 'email', case when i = 3 then 'ANA53@Exemple.be' else 'ana53@exemple.be' end, 'personnes', 1, 'consentement', true));
  end loop;
  begin
    perform public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000530e01', 'prenom', 'Ana6', 'nom', 'Test',
           'telephone', '+32470000053', 'email', ' ana53@exemple.be ', 'personnes', 1, 'consentement', true));
    raise exception 'ÉCHEC : sixième billet accepté pour la même adresse';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%5 billets%' then raise exception 'ÉCHEC : message inattendu (%)', sqlerrm; end if;
  end;
  -- une autre adresse passe
  perform public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000530e01', 'prenom', 'Bob', 'nom', 'Test',
           'telephone', '+32470000054', 'email', 'bob53@exemple.be', 'personnes', 2, 'consentement', true));
end $t$;
reset role;
-- un billet annulé libère une place
update public.participations set statut = 'annule'
 where id = (select id from public.participations where evenement_id = '00000000-0000-0000-0000-000000530e01' and lower(email) = 'ana53@exemple.be' limit 1);
set local role anon;
do $t$ begin
  perform public.creer_billet(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000530e01', 'prenom', 'Ana7', 'nom', 'Test',
           'telephone', '+32470000053', 'email', 'ana53@exemple.be', 'personnes', 1, 'consentement', true));
end $t$;
reset role;
do $t$ begin
  if (select count(*) from public.participations where evenement_id = '00000000-0000-0000-0000-000000530e01' and statut <> 'annule' and lower(email) = 'ana53@exemple.be') <> 5 then
    raise exception 'ÉCHEC : décompte des billets actifs';
  end if;
end $t$;
\echo 'verifier_053 : OK'
rollback;
