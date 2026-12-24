-- Tests de la migration 045 : comptes personnels (billets et courses retrouvés sur tout appareil).
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000045a1', 'awa45@exemple.be'), ('00000000-0000-0000-0000-0000000045a2', 'bob45@exemple.be'),
  ('00000000-0000-0000-0000-0000000045a3', 'owner45@exemple.be')
on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000045a000', 'org-45', 'Organisation 45') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000045a000', '00000000-0000-0000-0000-0000000045a3', 'owner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000450e01', 'evenement', 'soiree', 'Soirée 45', true, 'soiree-45', '00000000-0000-0000-0000-00000045a000', current_date + 5, 'participation');
create temp table b45 (nom text, ref text, jeton text) on commit drop;
grant all on b45 to anon, authenticated;
update public.reglages_inscriptions set ouvertes = true where id = 1;

-- 1. Awa, connectée, s'inscrit en demandant le rattachement ; Bob, connecté, sans le demander ; un anonyme
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a1';
do $t$ declare r jsonb; begin
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', '00000000-0000-0000-0000-000000450e01', 'prenom', 'Awa', 'nom', 'Quarante', 'telephone', '+32470450001', 'lier_compte', true));
  insert into b45 values ('awa', r ->> 'reference', r ->> 'jeton');
  if (select count(*) from jsonb_array_elements(public.mes_billets())) <> 1 then raise exception 'ÉCHEC : billet non rattaché au compte'; end if;
  if public.mes_billets() -> 0 ->> 'jeton' <> r ->> 'jeton' then raise exception 'ÉCHEC : jeton du QR absent du compte'; end if;
  if public.mes_billets() -> 0 -> 'evenement' ->> 'slug' <> 'soiree-45' then raise exception 'ÉCHEC : événement absent'; end if;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a2';
do $t$ declare r jsonb; begin
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', '00000000-0000-0000-0000-000000450e01', 'prenom', 'Bob', 'nom', 'Quarante', 'telephone', '+32470450002'));
  insert into b45 values ('bob', r ->> 'reference', r ->> 'jeton');
  if jsonb_array_length(public.mes_billets()) <> 0 then raise exception 'ÉCHEC : rattachement sans demande'; end if;
  -- Bob ne voit pas le billet d'Awa
  if public.mes_billets()::text like '%Awa%' then raise exception 'ÉCHEC : billet d''un autre compte visible'; end if;
end $t$;
reset role;
set local role anon;
set local request.jwt.uid = '';
do $t$ declare r jsonb; begin
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', '00000000-0000-0000-0000-000000450e01', 'prenom', 'Anon', 'nom', 'Quarante', 'telephone', '+32470450003', 'lier_compte', true));
  insert into b45 values ('anon', r ->> 'reference', r ->> 'jeton');
  begin perform public.mes_billets(); raise exception 'ÉCHEC : anon lit des billets';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
do $t$ begin
  if exists (select 1 from public.participations where reference = (select ref from b45 where nom = 'anon') and compte_id is not null) then
    raise exception 'ÉCHEC : billet anonyme rattaché'; end if;
end $t$;

-- 2. Bob rattache son billet (bon jeton) ; jeton faux ignoré ; billet d'Awa (autre compte) ignoré
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a2';
do $t$ declare n int; begin
  n := public.rattacher_billets(jsonb_build_array(
        jsonb_build_object('reference', (select ref from b45 where nom = 'bob'), 'jeton', (select jeton from b45 where nom = 'bob')),
        jsonb_build_object('reference', (select ref from b45 where nom = 'anon'), 'jeton', repeat('a', 64)),
        jsonb_build_object('reference', (select ref from b45 where nom = 'awa'), 'jeton', (select jeton from b45 where nom = 'awa'))));
  if n <> 1 then raise exception 'ÉCHEC : rattachement attendu 1, obtenu %', n; end if;
  if jsonb_array_length(public.mes_billets()) <> 1 or public.mes_billets() -> 0 ->> 'prenom' <> 'Bob' then raise exception 'ÉCHEC : billet de Bob absent'; end if;
end $t$;
reset role;
do $t$ begin
  if (select compte_id from public.participations where reference = (select ref from b45 where nom = 'awa')) <> '00000000-0000-0000-0000-0000000045a1' then
    raise exception 'ÉCHEC : billet d''Awa pris par Bob'; end if;
end $t$;

-- 3. Renvoi du billet par l'organisateur : le compte d'Awa reçoit le nouveau QR
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a3'; set local request.jwt.aal = 'aal2';
do $t$ declare r jsonb; begin
  r := public.org_renvoyer_billet('00000000-0000-0000-0000-000000450e01', (select ref from b45 where nom = 'awa'));
  update b45 set jeton = r ->> 'jeton' where nom = 'awa';
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a1';
do $t$ begin
  if public.mes_billets() -> 0 ->> 'jeton' <> (select jeton from b45 where nom = 'awa') then raise exception 'ÉCHEC : nouveau QR absent du compte'; end if;
end $t$;
reset role;
-- Nouveau jeton posé autrement (sans passer par org_renvoyer_billet) : l'ancien jeton gardé est effacé
update public.participations set jeton_hash = public._empreinte(repeat('b', 64)) where reference = (select ref from b45 where nom = 'bob');
do $t$ begin
  if exists (select 1 from public.billets_comptes b join public.participations p on p.id = b.participation_id where p.reference = (select ref from b45 where nom = 'bob')) then
    raise exception 'ÉCHEC : jeton périmé gardé'; end if;
end $t$;

-- 4. Course : inscription connectée avec rattachement, puis rattachement par référence + téléphone
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a1';
do $t$ declare base jsonb := '{"nom":"Quarante","prenom":"Awa","telephone":"+237690450001","email":"a@exemple.cm","sexe":"F","distance":"10","categorie":"travailleur","urgence_nom":"U","urgence_tel":"+237690450002","consentement":true,"consentement_version":"2026-11-25","date_naissance":"1990-01-01","reglement":true,"reglement_version":"10km-2027-v1"}';
        r record; begin
  select * into r from public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || jsonb_build_object('cle_envoi', gen_random_uuid(), 'lier_compte', true));
  if r.reference is null or r.montant is null then raise exception 'ÉCHEC : inscription mal formée'; end if;
  if jsonb_array_length(public.mes_courses()) <> 1 then raise exception 'ÉCHEC : course non rattachée'; end if;
end $t$;
reset role;
set local role anon;
do $t$ declare base jsonb := '{"nom":"Quarante","prenom":"Bob","telephone":"+237690450003","email":"b@exemple.cm","sexe":"M","distance":"5","categorie":"etudiant","urgence_nom":"U","urgence_tel":"+237690450004","consentement":true,"consentement_version":"2026-11-25","date_naissance":"1995-01-01","reglement":true,"reglement_version":"10km-2027-v1"}';
        r record; begin
  select * into r from public.creer_inscription('{"email":"test@exemple.be"}'::jsonb || base || jsonb_build_object('cle_envoi', gen_random_uuid()));
  insert into b45 values ('course-bob', r.reference, null);
end $t$;
reset role;
-- Rattachement par l'adresse e-mail CONFIRMÉE du compte : Bob (b@exemple.cm) n'a pas encore confirmé
update auth.users set email = 'b@exemple.cm', email_confirmed_at = null where id = '00000000-0000-0000-0000-0000000045a2';
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a2';
do $t$ begin
  if public.rattacher_mes_courses() <> 0 then raise exception 'ÉCHEC : rattachement sans e-mail confirmé'; end if;
end $t$;
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000045a2';
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a2';
do $t$ begin
  if public.rattacher_mes_courses() <> 1 then raise exception 'ÉCHEC : course de Bob non rattachée par son e-mail confirmé'; end if;
  if jsonb_array_length(public.mes_courses()) <> 1 then raise exception 'ÉCHEC : course de Bob absente'; end if;
end $t$;
-- Awa (autre adresse) ne prend rien, même avec la référence et le bon téléphone : la fonction n'existe plus
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a1';
do $t$ begin
  if to_regprocedure('public.rattacher_course(text,text)') is not null then raise exception 'ÉCHEC : rattachement par téléphone encore présent'; end if;
  if jsonb_array_length(public.mes_courses()) <> 1 then raise exception 'ÉCHEC : Awa voit une course qui n''est pas à elle'; end if;
end $t$;

-- 5. Profil
do $t$ begin
  perform public.enregistrer_mon_profil('{"prenom":"Awa","nom":"Quarante","telephone":"+32 470 45 00 01","ville":"Bruxelles"}');
  if public.mon_compte() -> 'profil' ->> 'ville' <> 'Bruxelles' or public.mon_compte() ->> 'email' <> 'awa45@exemple.be' then raise exception 'ÉCHEC : profil'; end if;
  begin perform public.enregistrer_mon_profil('{"prenom":"Awa","nom":"Q","telephone":"abc"}'); raise exception 'ÉCHEC : téléphone invalide accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;

-- 6. Aucun accès direct aux tables
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a1';
do $t$ begin
  begin perform 1 from public.billets_comptes limit 1; raise exception 'ÉCHEC : billets_comptes lisible';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.profils_publics limit 1; raise exception 'ÉCHEC : profils_publics lisible';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

-- 7. Suppression : refusée pour un responsable d'organisation ; acceptée pour Bob (inscriptions gardées, détachées)
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a3';
do $t$ begin
  begin perform public.supprimer_mon_compte(); raise exception 'ÉCHEC : responsable supprimé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000045a2';
do $t$ begin perform public.supprimer_mon_compte(); end $t$;
reset role;
do $t$ begin
  if exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000045a2') then raise exception 'ÉCHEC : compte non supprimé'; end if;
  if not exists (select 1 from public.participations where reference = (select ref from b45 where nom = 'bob') and compte_id is null) then
    raise exception 'ÉCHEC : billet de Bob perdu ou encore rattaché'; end if;
end $t$;

\echo 'Migration 045 : tous les tests passent'
rollback;
