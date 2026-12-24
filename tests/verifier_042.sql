-- Tests de la migration 042 : consentement exigé par le serveur, pas d'énumération des références au pointage manuel.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000042a1', 'scan42@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000042a000', 'org-42', 'Organisation 42') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values ('00000000-0000-0000-0000-00000042a000', '00000000-0000-0000-0000-0000000042a1', 'scanner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000420e01', 'evenement', 'soiree', 'Soirée 42', true, 'soiree-42', '00000000-0000-0000-0000-00000042a000', current_date + 4, 'participation'),
  ('00000000-0000-0000-0000-000000420e02', 'evenement', 'soiree', 'Autre 42', true, 'autre-42', null, current_date + 4, 'participation');
set local role anon;
do $t$ declare b jsonb; begin
  -- 1. Sans accord : refusé, quelle que soit la forme
  begin perform public.creer_participation(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000420e01', 'nom', 'N', 'prenom', 'P', 'telephone', '+32470420001'));
    raise exception 'ÉCHEC : participation sans accord';
  exception when raise_exception then if sqlerrm not like '%accord%obligatoire%' then raise; end if; end;
  begin perform public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000420e01', 'nom', 'N', 'prenom', 'P', 'telephone', '+32470420001', 'consentement', 'non'));
    raise exception 'ÉCHEC : billet sans accord';
  exception when raise_exception then if sqlerrm not like '%accord%obligatoire%' then raise; end if; end;
  -- 2. Avec accord : accepté et tracé
  b := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000420e01', 'nom', 'N', 'prenom', 'P', 'telephone', '+32470420001', 'consentement', true));
  perform set_config('t42.ref', b ->> 'reference', true); perform set_config('t42.jeton', b ->> 'jeton', true);
  b := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'evenement_id', '00000000-0000-0000-0000-000000420e02', 'nom', 'A', 'prenom', 'Q', 'telephone', '+32470420002', 'consentement', 'on'));
  perform set_config('t42.ref2', b ->> 'reference', true); perform set_config('t42.jeton2', b ->> 'jeton', true);
end $t$;
reset role;
do $t$ begin
  if (select consentement_le from public.participations where reference = current_setting('t42.ref')) is null then raise exception 'ÉCHEC : accord non tracé'; end if;
  if has_function_privilege('anon', 'public._creer_participation_coeur(jsonb)', 'execute') then raise exception 'ÉCHEC : cœur exposé'; end if;
  -- Après deux passages de toutes les migrations (verifier_sql.sh) : une seule enveloppe, un seul cœur,
  -- et l'enveloppe est bien celle qui exige l'accord (pas le cœur d'origine resté sous le nom public)
  if (select count(*) from pg_proc where proname = 'creer_participation') <> 1
     or (select count(*) from pg_proc where proname = '_creer_participation_coeur') <> 1
     -- (049 ajoute une enveloppe « e-mail obligatoire » autour : _creer_participation_v048 → cœur)
     or ((select prosrc from pg_proc where proname = 'creer_participation') not like '%_creer_participation_coeur%'
         and (select prosrc from pg_proc where proname = '_creer_participation_v048') not like '%_creer_participation_coeur%')
    then raise exception 'ÉCHEC : état des fonctions après relance'; end if;
end $t$;
set local role authenticated;
do $t$ declare r jsonb; v_ev uuid := '00000000-0000-0000-0000-000000420e01'; begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000042a1', true);
  -- 3. Référence d'un autre événement tapée à la main : « invalide », pas « autre événement »
  r := public.pointer_billet(current_setting('t42.ref2'), v_ev, '0002');
  if r ->> 'resultat' <> 'invalide' then raise exception 'ÉCHEC : énumération possible %', r; end if;
  -- 4. QR d'un autre événement : message clair conservé
  r := public.pointer_billet('ODC|B|' || current_setting('t42.jeton2'), v_ev);
  if r ->> 'resultat' <> 'autre_evenement' then raise exception 'ÉCHEC : QR autre événement %', r; end if;
  -- 5. Le billet de l'événement passe toujours
  r := public.pointer_billet('ODC|B|' || current_setting('t42.jeton'), v_ev);
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : billet valide refusé %', r; end if;
end $t$;
rollback;
\echo 'verifier_042 : OK (accord exigé par le serveur, pas d''énumération au pointage manuel)'
