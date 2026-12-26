-- Tests de la migration 055 : consultation d'une inscription plafonnée.
\set ON_ERROR_STOP on
begin;
insert into public.inscriptions (reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, paiement_avant)
values ('ODY-55A001', 'Test55', 'P', '+237690055001', date '1990-01-01', 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', now() + interval '48 hours');
set local role anon;
do $t$ declare n int; i int; begin
  select count(*) into n from public.consulter_inscription('ODY-55A001', '+237 690 055 001');
  if n <> 1 then raise exception 'ÉCHEC : bonne référence non trouvée'; end if;
  for i in 1..10 loop
    select count(*) into n from public.consulter_inscription('ODY-55X' || lpad(i::text, 3, '0'), '+237690055001');
  end loop;
  begin
    perform public.consulter_inscription('ODY-55A001', '+237690055001');
    raise exception 'ÉCHEC : onzième essai accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  -- un autre numéro n'est pas bloqué
  select count(*) into n from public.consulter_inscription('ODY-55Z999', '+237690055002');
  if n <> 0 then raise exception 'ÉCHEC : résultat inattendu'; end if;
end $t$;
reset role;
do $t$ begin
  if exists (select 1 from public.tentatives_consultation where tel_hash like '%690055001%') then raise exception 'ÉCHEC : numéro en clair'; end if;
  if has_table_privilege('anon', 'public.tentatives_consultation', 'select') then raise exception 'ÉCHEC : table lisible'; end if;
end $t$;
\echo 'verifier_055 : OK'
rollback;
