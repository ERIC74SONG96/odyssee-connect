-- Tests de la migration 038 : fausses déclarations de paiement (course).
\set ON_ERROR_STOP on
begin;
update public.reglages_inscriptions set ouvertes = true, quota = 100000 where id = 1;
-- Une inscription « en attente » valable par cas de test (numéro, référence)
create temp table t38 (ref text, tel text);
insert into t38 values ('ODY-38A001','+237690038001'),('ODY-38A002','+237690038001'),('ODY-38A003','+237690038001'),('ODY-38A004','+237690038001'),
                       ('ODY-38B001','+237690038002'),('ODY-38C001','+237690038003');
insert into public.inscriptions (reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, paiement_avant)
select ref, 'Test38', 'P' || right(ref, 4), tel, date '1990-01-01' + (row_number() over ())::int, 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', now() + interval '48 hours' from t38;
grant select on t38 to anon;
set local role anon;
-- 1. Trois déclarations avec le même numéro : acceptées ; la quatrième : refusée
do $t$ begin
  perform public.declarer_paiement('ODY-38A001', '+237 690 038 001', 'mtn', 'MTN-38-0001');
  perform public.declarer_paiement('ODY-38A002', '+237690038001', 'mtn', 'MTN-38-0002');
  perform public.declarer_paiement('ODY-38A003', '+237690038001', 'orange', 'OM-38-0003');
  begin perform public.declarer_paiement('ODY-38A004', '+237690038001', 'mtn', 'MTN-38-0004'); raise exception 'ÉCHEC : 4e déclaration acceptée';
  exception when raise_exception then if sqlerrm not like 'Trop de paiements déclarés%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- redéclarer la même inscription (correction d'identifiant) reste possible
  perform public.declarer_paiement('ODY-38A003', '+237690038001', 'orange', 'OM-38-0033');
  -- un autre numéro n'est pas gêné
  perform public.declarer_paiement('ODY-38B001', '+237690038002', 'mtn', 'MTN-38-0101');
end $t$;
reset role;
-- 2. Une déclaration de plus de 72 h ne tient plus de place ; payée ou récente : oui
do $t$ declare avant integer; apres integer; begin
  avant := public._places_prises();
  update public.inscriptions set paiement_declare_at = now() - interval '73 hours' where reference = 'ODY-38A001';
  apres := public._places_prises();
  if apres <> avant - 1 then raise exception 'ÉCHEC : déclaration expirée encore comptée (% → %)', avant, apres; end if;
  update public.inscriptions set statut = 'paye', paye_at = now() where reference = 'ODY-38A001';
  if public._places_prises() <> avant then raise exception 'ÉCHEC : inscription payée non comptée'; end if;
  update public.inscriptions set statut = 'paiement_declare' where reference = 'ODY-38A001';
end $t$;
-- 3. Coupe-circuit : 100 déclarations reçues dans l'heure → la suivante est refusée,
--    même si l'équipe en a déjà validé ou refusé (le compteur ne dépend pas du statut)
do $t$ declare n integer; begin
  select count(*) into n from public.journal_declarations_paiement where declare_at > now() - interval '1 hour';
  if n <> 5 then raise exception 'ÉCHEC : journal attendu 5 (4 acceptées + 1 redéclaration), obtenu %', n; end if;
  update public.inscriptions set statut = 'en_attente', paiement_declare_at = null where reference like 'ODY-38A%';
  insert into public.journal_declarations_paiement (declare_at) select now() from generate_series(1, 95);
  insert into public.journal_declarations_paiement (declare_at) select now() - interval '2 hours' from generate_series(1, 50);
end $t$;
set local role anon;
do $t$ begin
  begin perform public.declarer_paiement('ODY-38C001', '+237690038003', 'mtn', 'MTN-38-0201'); raise exception 'ÉCHEC : coupe-circuit inactif';
  exception when raise_exception then if sqlerrm not like 'Beaucoup de paiements%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
end $t$;
reset role;
do $t$ begin
  if has_table_privilege('anon', 'public.journal_declarations_paiement', 'select')
     or has_table_privilege('authenticated', 'public.journal_declarations_paiement', 'insert') then raise exception 'ÉCHEC : journal accessible'; end if;
end $t$;
-- 4. Le cœur n'est pas appelable directement ; l'enveloppe l'est par anon
do $t$ begin
  if has_function_privilege('anon', 'public._declarer_paiement_coeur(text, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._declarer_paiement_coeur(text, text, text, text)', 'execute') then raise exception 'ÉCHEC : cœur appelable'; end if;
  if not has_function_privilege('anon', 'public.declarer_paiement(text, text, text, text)', 'execute') then raise exception 'ÉCHEC : enveloppe fermée'; end if;
end $t$;
-- 5. Relançable
\i supabase/migrations/038_declarations_paiement.sql
do $t$ begin
  if position('Trop de paiements' in (select prosrc from pg_proc where proname = '_declarer_paiement_coeur')) > 0 then raise exception 'ÉCHEC : cœur remplacé'; end if;
end $t$;
rollback;
\echo 'verifier_038 : OK'
