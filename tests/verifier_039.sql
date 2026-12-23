-- Tests de la migration 039 : une seule remise par dossard, traçable ; annulation sous double authentification.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000039a1', 'staff39@exemple.be') on conflict do nothing;
insert into public.staff (user_id, nom) values ('00000000-0000-0000-0000-0000000039a1', 'Équipe 39') on conflict do nothing;
insert into public.inscriptions (id, reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, dossard)
values ('00000000-0000-0000-0000-00000000039b', 'ODY-39R001', 'Retrait', 'R', '+237690039001', date '1990-01-01', 'F', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'paye', 3901),
       ('00000000-0000-0000-0000-00000000039c', 'ODY-39R002', 'Attente', 'A', '+237690039002', date '1990-01-02', 'F', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', null);
set local role authenticated;
do $t$ begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000039a1', true);
  perform set_config('request.jwt.aal', 'aal1', true);
  -- 1. Remise : un membre de l'équipe suffit, l'agent et l'heure sont enregistrés
  perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', true);
  -- 2. Seconde remise du même dossard : refusée
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', true); raise exception 'ÉCHEC : double remise acceptée';
  exception when raise_exception then if sqlerrm not like 'Dossard déjà remis le %' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 3. Inscription non payée : refusée
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039c', true); raise exception 'ÉCHEC : remise sans paiement';
  exception when raise_exception then if sqlerrm not like '%après paiement validé%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 4. Annulation sans double authentification : refusée
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', false); raise exception 'ÉCHEC : annulation sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 5. Annulation avec double authentification récente : acceptée, puis nouvelle remise possible
  perform set_config('request.jwt.aal', 'aal2', true);
  perform set_config('request.jwt.mfa_ts', extract(epoch from now())::text, true);
  perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', false);
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', false); raise exception 'ÉCHEC : annulation d''un dossard non remis';
  exception when raise_exception then if sqlerrm not like '%pas été remis%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', true);
  -- 7. Valeur vide (NULL) : refusée, sans rien changer (ni annulation implicite)
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', null); raise exception 'ÉCHEC : NULL accepté';
  exception when raise_exception then if sqlerrm <> 'Action de retrait invalide' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
end $t$;
reset role;
do $t$ begin
  if (select retire_par from public.inscriptions where id = '00000000-0000-0000-0000-00000000039b') is distinct from '00000000-0000-0000-0000-0000000039a1'::uuid
    then raise exception 'ÉCHEC : agent non enregistré'; end if;
  if not (select retire from public.inscriptions where id = '00000000-0000-0000-0000-00000000039b') then raise exception 'ÉCHEC : NULL a modifié le retrait'; end if;
  if (select string_agg(action, ',' order by id) from public.journal_retraits where inscription_id = '00000000-0000-0000-0000-00000000039b') <> 'remis,annule,remis'
    then raise exception 'ÉCHEC : journal incomplet'; end if;
  if has_table_privilege('authenticated', 'public.journal_retraits', 'select') then raise exception 'ÉCHEC : journal lisible'; end if;
  -- 6. Public : refusé
end $t$;
set local role anon;
do $t$ begin
  begin perform public.marquer_retrait('00000000-0000-0000-0000-00000000039b', true); raise exception 'ÉCHEC : anon accepté';
  exception when insufficient_privilege then null; end;
end $t$;
rollback;
\echo 'verifier_039 : OK (remise unique, traçable, annulation sous double authentification)'
