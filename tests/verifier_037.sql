-- Tests de la migration 037 : double authentification obligatoire pour les actions sensibles de l'équipe.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000037a1', 'staff37@exemple.be'), ('00000000-0000-0000-0000-0000000037a2', 'public37@exemple.be') on conflict do nothing;
insert into public.staff (user_id, nom) values ('00000000-0000-0000-0000-0000000037a1', 'Équipe 37') on conflict do nothing;
set local role authenticated;
-- 1. Équipe SANS double authentification (aal1) : toutes les actions sensibles refusées
do $t$ declare f text; begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000037a1', true);
  perform set_config('request.jwt.aal', 'aal1', true);
  foreach f in array array[
    'select public.valider_paiement(gen_random_uuid())', 'select public.refuser_paiement(gen_random_uuid(), ''motif test'')',
    'select public.annuler_inscription(gen_random_uuid())', 'select public.valider_don(gen_random_uuid())',
    'select public.annuler_don(gen_random_uuid())', 'select public.maj_commande(gen_random_uuid(), ''expediee'')',
    'select public.maj_fonds(10, 1)', 'select public.anonymiser_inscriptions()'] loop
    begin execute f; raise exception 'ÉCHEC : sans MFA, accepté : %', f;
    exception when raise_exception then
      if sqlerrm not like '%double authentification%' then raise exception 'ÉCHEC : % → message inattendu : %', f, sqlerrm; end if;
    end;
  end loop;
end $t$;
-- 2. Équipe avec une double authentification trop ancienne (> 15 min) : refusé, demande de reconfirmer
do $t$ begin
  perform set_config('request.jwt.aal', 'aal2', true);
  perform set_config('request.jwt.mfa_ts', (extract(epoch from now()) - 3600)::text, true);
  begin perform public.maj_fonds(10, 1); raise exception 'ÉCHEC : MFA ancienne acceptée';
  exception when raise_exception then if sqlerrm not like 'Reconfirmez%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
end $t$;
-- 3. Équipe avec double authentification récente : l'action passe (le corps d'origine s'exécute)
do $t$ declare n integer; begin
  perform set_config('request.jwt.mfa_ts', extract(epoch from now())::text, true);
  perform public.maj_fonds(1234, 7);
  if (select collecte from public.fonds where id = 1) <> 1234 then raise exception 'ÉCHEC : maj_fonds n''a rien fait'; end if;
  -- anonymiser : la MFA passe, c'est la règle métier d'origine qui répond (preuve que le corps d'origine s'exécute)
  begin n := public.anonymiser_inscriptions();
  exception when raise_exception then if sqlerrm like '%double authentification%' or sqlerrm like 'Reconfirmez%' then raise exception 'ÉCHEC : MFA récente refusée (anonymiser)'; end if; end;
  begin perform public.valider_paiement(gen_random_uuid()); raise exception 'ÉCHEC : inscription inexistante validée';
  exception when raise_exception then if sqlerrm like '%double authentification%' or sqlerrm like 'Reconfirmez%' then raise exception 'ÉCHEC : MFA récente refusée'; end if; end;
end $t$;
-- 4. Personne hors équipe, même avec MFA : refusée comme avant (contrôle d'équipe en premier)
do $t$ begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000037a2', true);
  begin perform public.maj_fonds(1, 1); raise exception 'ÉCHEC : hors équipe accepté';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
end $t$;
reset role;
-- 5. Les cœurs d'origine ne sont plus appelables directement ; les enveloppes gardent leurs droits
do $t$ declare c text; begin
  foreach c in array array['_valider_paiement_coeur(uuid)', '_refuser_paiement_coeur(uuid, text)', '_annuler_inscription_coeur(uuid)',
    '_valider_don_coeur(uuid)', '_annuler_don_coeur(uuid)', '_maj_commande_coeur(uuid, text)', '_maj_fonds_coeur(integer, integer)', '_anonymiser_inscriptions_coeur()'] loop
    if has_function_privilege('authenticated', 'public.' || c, 'execute') or has_function_privilege('anon', 'public.' || c, 'execute') then
      raise exception 'ÉCHEC : % encore appelable', c; end if;
  end loop;
  if not has_function_privilege('authenticated', 'public.valider_paiement(uuid)', 'execute') then raise exception 'ÉCHEC : enveloppe sans droit'; end if;
  if has_function_privilege('anon', 'public.valider_paiement(uuid)', 'execute') then raise exception 'ÉCHEC : anon peut valider'; end if;
end $t$;
-- 6. Relançable : un 2e passage ne renomme pas l'enveloppe (le cœur reste le corps d'origine)
\i supabase/migrations/037_mfa_actions_equipe.sql
do $t$ begin
  if (select count(*) from pg_proc where proname like '\_valider\_paiement\_coeur%') <> 1 then raise exception 'ÉCHEC : cœurs en double'; end if;
  if position('_exiger_staff_mfa' in (select prosrc from pg_proc where proname = '_valider_paiement_coeur')) > 0 then raise exception 'ÉCHEC : le cœur a été remplacé par l''enveloppe'; end if;
end $t$;
rollback;
\echo 'verifier_037 : OK'
