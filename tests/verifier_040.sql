-- Tests de la migration 040 : acceptation du règlement exigée et tracée à l'inscription à la course.
\set ON_ERROR_STOP on
begin;
update public.reglages_inscriptions set ouvertes = true where id = 1;
set local role anon;
do $t$ declare base jsonb := '{"nom":"Regle","prenom":"R","telephone":"+237690040001","email":"r@exemple.cm","sexe":"F","distance":"10","categorie":"travailleur","urgence_nom":"U","urgence_tel":"+237690040002","consentement":true,"consentement_version":"2026-11-25","date_naissance":"1990-01-01"}';
        cle uuid := gen_random_uuid(); r1 text; r2 text; begin
  -- 1. Ancienne appli (pas de version du règlement) : refus clair
  begin perform public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || jsonb_build_object('cle_envoi', gen_random_uuid())); raise exception 'ÉCHEC : sans version acceptée';
  exception when raise_exception then if sqlerrm not like 'Version de l''appli trop ancienne%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 2. Case non cochée : refus
  begin perform public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || '{"reglement":false,"reglement_version":"10km-2027-v1"}' || jsonb_build_object('cle_envoi', gen_random_uuid())); raise exception 'ÉCHEC : règlement refusé accepté';
  exception when raise_exception then if sqlerrm not like '%règlement de la course est obligatoire' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 3. Version mal formée, puis version bien formée mais inconnue / plus en vigueur : refus, message exact
  begin perform public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || '{"reglement":true,"reglement_version":"x y;--"}' || jsonb_build_object('cle_envoi', gen_random_uuid())); raise exception 'ÉCHEC : version mal formée acceptée';
  exception when raise_exception then if sqlerrm not like 'Version de l''appli trop ancienne%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  begin perform public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || '{"reglement":true,"reglement_version":"version-inconnue"}' || jsonb_build_object('cle_envoi', gen_random_uuid())); raise exception 'ÉCHEC : version inconnue acceptée';
  exception when raise_exception then if sqlerrm not like 'Version de l''appli trop ancienne%' then raise exception 'ÉCHEC : message inattendu : %', sqlerrm; end if; end;
  -- 4. Acceptation : inscription créée, renvoi (même clé) = même inscription
  select reference into r1 from public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || '{"reglement":true,"reglement_version":"10km-2027-v1"}' || jsonb_build_object('cle_envoi', cle));
  select reference into r2 from public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || '{"reglement":true,"reglement_version":"10km-2027-v1"}' || jsonb_build_object('cle_envoi', cle));
  if r1 is null or r1 <> r2 then raise exception 'ÉCHEC : renvoi idempotent cassé'; end if;
  perform set_config('odc.ref40', r1, true);
end $t$;
reset role;
do $t$ begin
  if (select reglement_version from public.inscriptions where reference = current_setting('odc.ref40')) <> '10km-2027-v1'
     or (select reglement_accepte_le from public.inscriptions where reference = current_setting('odc.ref40')) is null
    then raise exception 'ÉCHEC : acceptation non tracée (ou écrasée par le renvoi)'; end if;
  if has_function_privilege('anon', 'public._creer_inscription_coeur(jsonb)', 'execute') then raise exception 'ÉCHEC : cœur appelable'; end if;
  if has_table_privilege('anon', 'public.reglements_course', 'insert') then raise exception 'ÉCHEC : règlements modifiables par le public'; end if;
  -- Une seule version active à la fois
  begin insert into public.reglements_course (version, actif) values ('10km-2027-v9', true); raise exception 'ÉCHEC : deux versions actives';
  exception when unique_violation then null; end;
end $t$;
-- Relance de la migration après publication d'une nouvelle version : aucune erreur, la nouvelle reste la seule active
update public.reglements_course set actif = false where version = '10km-2027-v1';
insert into public.reglements_course (version, actif) values ('10km-2027-v2', true);
-- La ligne v1 disparaît : c'est le cas où l'ancien « on conflict (version) do nothing » heurtait l'index « une seule active »
delete from public.reglements_course where version = '10km-2027-v1';
\i supabase/migrations/040_reglement_course.sql
do $t$ begin
  if (select string_agg(version, ',') from public.reglements_course where actif) <> '10km-2027-v2' then raise exception 'ÉCHEC : relance a changé la version active'; end if;
  if exists (select 1 from public.reglements_course where version = '10km-2027-v1') then raise exception 'ÉCHEC : relance a recréé la v1'; end if;
end $t$;
rollback;
\echo 'verifier_040 : OK (règlement exigé, version et date tracées, renvoi idempotent)'
