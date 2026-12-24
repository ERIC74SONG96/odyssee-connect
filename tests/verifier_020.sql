-- Tests de la migration 020 (organisations, espaces, activités).
-- Isolation entre organisations, rôles, lecture publique filtrée, inscription.
\set ON_ERROR_STOP on
begin;

-- ---------- Préparation (super-utilisateur) ---------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000020a1', 'owner-a@exemple.cm'),
  ('00000000-0000-0000-0000-0000000020a2', 'scanner-a@exemple.cm'),
  ('00000000-0000-0000-0000-0000000020a3', 'lecteur-a@exemple.cm'),
  ('00000000-0000-0000-0000-0000000020b1', 'admin-b@exemple.cm'),
  ('00000000-0000-0000-0000-0000000020c1', 'participant@exemple.cm'),
  ('00000000-0000-0000-0000-0000000020d1', 'superadmin@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values
  ('00000000-0000-0000-0000-0000000020d1', 'Super Admin Vingt', 'admin') on conflict do nothing;

insert into public.organisations (id, slug, nom) values
  ('00000000-0000-0000-0000-00000000a000', 'org-a-test', 'Organisation A'),
  ('00000000-0000-0000-0000-00000000b000', 'org-b-test', 'Organisation B') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000a000', '00000000-0000-0000-0000-0000000020a1', 'owner'),
  ('00000000-0000-0000-0000-00000000a000', '00000000-0000-0000-0000-0000000020a2', 'scanner'),
  ('00000000-0000-0000-0000-00000000a000', '00000000-0000-0000-0000-0000000020a3', 'lecteur'),
  ('00000000-0000-0000-0000-00000000b000', '00000000-0000-0000-0000-0000000020b1', 'admin') on conflict do nothing;

insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, modules, date_debut) values
  ('00000000-0000-0000-0000-0000000e0a01', 'evenement', 'forum', 'Espace A publié', true,  'esp-a-test', '00000000-0000-0000-0000-00000000a000', '{"mini_app":true,"cle_interne":"secret"}', current_date + 30),
  ('00000000-0000-0000-0000-0000000e0a02', 'evenement', 'forum', 'Espace A brouillon', false, 'esp-a-brouillon', '00000000-0000-0000-0000-00000000a000', '{}', current_date + 30),
  ('00000000-0000-0000-0000-0000000e0b01', 'evenement', 'forum', 'Espace B publié', true,  'esp-b-test', '00000000-0000-0000-0000-00000000b000', '{"mini_app":true}', current_date + 30);
insert into public.activites (id, evenement_id, type, titre, publie, places, debut, en_ligne, mode_inscription, lien_inscription) values
  ('00000000-0000-0000-0000-00000000ac01', '00000000-0000-0000-0000-0000000e0a01', 'webinaire', 'Webinaire A', true, 2, now() + interval '10 days', true, 'participation', null),
  ('00000000-0000-0000-0000-00000000ac02', '00000000-0000-0000-0000-0000000e0a01', 'atelier', 'Atelier A brouillon', false, null, now() + interval '10 days', false, 'participation', null),
  ('00000000-0000-0000-0000-00000000bc01', '00000000-0000-0000-0000-0000000e0b01', 'hackathon', 'Hackathon B', true, null, now() + interval '10 days', false, 'participation', null);

-- Un lien ne peut exister qu'en mode externe (aucun lien privé stockable ici)
do $t$ begin
  begin
    update public.activites set lien_inscription = 'https://exemple.cm/visio-privee' where id = '00000000-0000-0000-0000-00000000ac01';
    raise exception 'ÉCHEC : lien accepté hors mode externe';
  exception when check_violation then null; end;
  begin
    update public.activites set mode_inscription = 'externe' where id = '00000000-0000-0000-0000-00000000ac01';
    raise exception 'ÉCHEC : mode externe sans lien accepté';
  exception when check_violation then null; end;
end $t$;

-- ---------- 1. Données existantes après migration ---------------------
do $t$ begin
  if exists (select 1 from public.evenements where organisation_id is null) then
    raise exception 'ÉCHEC : des événements existants n''ont pas d''organisation';
  end if;
  if (select count(*) from public.organisations where slug = 'odyssee') <> 1 then raise exception 'ÉCHEC : organisation odyssee absente'; end if;
  if exists (select 1 from public.evenements where slug = '10km-yaounde-2027') and
     (select count(*) from public.activites a join public.evenements e on e.id = a.evenement_id
       where e.slug = '10km-yaounde-2027' and a.mode_inscription = 'course') <> 1 then
    raise exception 'ÉCHEC : activité course du 10 KM absente ou en double';
  end if;
end $t$;

-- ---------- 2. Anonyme ------------------------------------------------
set local role anon;
set local request.jwt.uid = '';
do $t$
declare j jsonb;
begin
  j := public.espace_public('esp-a-test');
  if j is null then raise exception 'ÉCHEC : espace publié introuvable'; end if;
  if jsonb_array_length(j -> 'activites') <> 1 then raise exception 'ÉCHEC : activité brouillon exposée (%)', j -> 'activites'; end if;
  if j -> 'activites' -> 0 ->> 'lien_inscription' is not null then raise exception 'ÉCHEC : lien divulgué'; end if;
  if j::text like '%secret%' or j -> 'modules' ? 'cle_interne' then raise exception 'ÉCHEC : paramètre interne de modules exposé'; end if;
  if (j -> 'modules' ->> 'mini_app')::boolean is not true then raise exception 'ÉCHEC : mini_app absent'; end if;
  if j::text like '%telephone%' or j::text like '%contact_email%' then raise exception 'ÉCHEC : donnée personnelle ou interne exposée'; end if;
  if j ->> 'organisation' is null or j -> 'organisation' ->> 'nom' <> 'Organisation A' then raise exception 'ÉCHEC : organisation absente'; end if;
  if public.espace_public('esp-a-brouillon') is not null then raise exception 'ÉCHEC : espace brouillon exposé'; end if;
  if (select count(*) from public.activites) <> 0 then raise exception 'ÉCHEC : anon lit la table activites'; end if;
  if (select count(*) from public.organisations) <> 0 then raise exception 'ÉCHEC : anon lit la table organisations'; end if;
  if (select count(*) from public.membres_organisation) <> 0 then raise exception 'ÉCHEC : anon lit les membres'; end if;
  -- Non-régression : toutes les colonnes historiques sont toujours renvoyées
  perform id, rubrique, type, titre, resume, description, date_debut, date_fin, date_texte, lieu, ville, inscription, lien, places, inscrits,
          dechets_kg, arbres, sensibilises, bilan, image, recycles_kg, lat, lng, slug, couleur, couleur_accent
     from public.evenements_publics();
  if exists (select 1 from public.evenements_publics() where slug = 'esp-a-brouillon') then raise exception 'ÉCHEC : brouillon listé'; end if;
  if not exists (select 1 from public.evenements_publics() where slug = 'esp-a-test' and mini_app and organisation_nom = 'Organisation A') then
    raise exception 'ÉCHEC : evenements_publics sans organisation/mini_app';
  end if;
  begin
    insert into public.activites (evenement_id, type, titre) values ('00000000-0000-0000-0000-0000000e0a01', 'atelier', 'Pirate');
    raise exception 'ÉCHEC : anon a écrit dans activites';
  exception when insufficient_privilege then null;
  end;
  begin perform public.enregistrer_activite('{}'::jsonb); raise exception 'ÉCHEC : anon a exécuté enregistrer_activite';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

-- Organisation suspendue : son espace disparaît de la lecture publique
reset role;
update public.organisations set statut = 'suspendue' where id = '00000000-0000-0000-0000-00000000b000';
set local role anon;
do $t$ begin
  if public.espace_public('esp-b-test') is not null then raise exception 'ÉCHEC : espace d''une organisation suspendue exposé'; end if;
  if exists (select 1 from public.evenements_publics() where slug = 'esp-b-test') then raise exception 'ÉCHEC : organisation suspendue listée'; end if;
end $t$;
reset role;
update public.organisations set statut = 'active' where id = '00000000-0000-0000-0000-00000000b000';
-- Droits vérifiés tels que la migration les laisse (aucun GRANT dans le test).
do $t$ begin
  if not has_function_privilege('anon', 'public.evenements_publics()', 'execute')
     or not has_function_privilege('authenticated', 'public.evenements_publics()', 'execute') then
    raise exception 'ÉCHEC : droits de evenements_publics perdus';
  end if;
end $t$;

-- ---------- 3. Organisateur B ne touche pas à A -----------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020b1';
do $t$ begin
  if exists (select 1 from public.activites a join public.evenements e on e.id = a.evenement_id
              where e.organisation_id = '00000000-0000-0000-0000-00000000a000') then
    raise exception 'ÉCHEC : B lit les activités de A';
  end if;
  if exists (select 1 from public.evenements where id = '00000000-0000-0000-0000-0000000e0a02') then
    raise exception 'ÉCHEC : B lit le brouillon de A';
  end if;
  if not exists (select 1 from public.activites where id = '00000000-0000-0000-0000-00000000bc01') then
    raise exception 'ÉCHEC : B ne lit pas ses propres activités';
  end if;
  begin
    perform public.enregistrer_activite(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-0000000e0a01', 'type', 'atelier', 'titre', 'Intrus'));
    raise exception 'ÉCHEC : B a créé une activité chez A';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin
    perform public.enregistrer_activite(jsonb_build_object('id', '00000000-0000-0000-0000-00000000ac01', 'evenement_id', '00000000-0000-0000-0000-0000000e0b01', 'type', 'atelier', 'titre', 'Détourné'));
    raise exception 'ÉCHEC : B a modifié une activité de A';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin perform public.supprimer_activite('00000000-0000-0000-0000-00000000ac01'); raise exception 'ÉCHEC : B a supprimé une activité de A';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin perform public.enregistrer_organisation(jsonb_build_object('slug', 'pirate', 'nom', 'Pirate')); raise exception 'ÉCHEC : B a créé une organisation';
  exception when others then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.definir_membre_organisation('00000000-0000-0000-0000-00000000a000', '00000000-0000-0000-0000-0000000020b1', 'owner');
    raise exception 'ÉCHEC : B s''est ajouté chez A';
  exception when others then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  -- B peut gérer son propre espace
  perform public.enregistrer_activite(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-0000000e0b01', 'type', 'atelier', 'titre', 'Atelier B'));
end $t$;
reset role;

-- ---------- 4. Scanner et lecteur de A n'écrivent rien ----------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020a2';
do $t$ begin
  if not exists (select 1 from public.activites where id = '00000000-0000-0000-0000-00000000ac02') then raise exception 'ÉCHEC : le scanner ne lit pas son organisation'; end if;
  begin perform public.enregistrer_activite(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-0000000e0a01', 'type', 'atelier', 'titre', 'X'));
    raise exception 'ÉCHEC : le scanner a écrit';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020a3';
do $t$ begin
  begin perform public.supprimer_activite('00000000-0000-0000-0000-00000000ac02'); raise exception 'ÉCHEC : le lecteur a supprimé';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
end $t$;

-- ---------- 5. Owner de A ---------------------------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020a1';
do $t$ declare v uuid; begin
  if not exists (select 1 from public.evenements where id = '00000000-0000-0000-0000-0000000e0a02') then raise exception 'ÉCHEC : owner ne voit pas son brouillon'; end if;
  v := public.enregistrer_activite(jsonb_build_object('evenement_id', '00000000-0000-0000-0000-0000000e0a01', 'type', 'conference', 'titre', 'Conférence A', 'publie', true));
  if (select organisation_id from public.evenements e join public.activites a on a.evenement_id = e.id where a.id = v) <> '00000000-0000-0000-0000-00000000a000' then
    raise exception 'ÉCHEC : activité rattachée à la mauvaise organisation';
  end if;
  perform public.supprimer_activite(v);
end $t$;

-- ---------- 6. Participant connecté, sans rôle ------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020c1';
do $t$ begin
  if (select count(*) from public.activites) <> 0 then raise exception 'ÉCHEC : un participant lit la table activites'; end if;
  if public.est_membre_org('00000000-0000-0000-0000-00000000a000') then raise exception 'ÉCHEC : participant vu comme membre'; end if;
end $t$;
reset role;

-- ---------- 7. Inscription à une activité ----------------------------
set local role anon;
set local request.jwt.uid = '';
do $t$ declare r text; begin
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
      'prenom', 'Awa', 'nom', 'Test', 'telephone', '690000001'));
    raise exception 'ÉCHEC : inscription sans consentement';
  exception when others then if sqlerrm not like 'Merci d''accepter%' then raise; end if; end;
  -- inscription valide avec un e-mail bien formé : acceptée (test positif de l'e-mail)
  r := public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
      'prenom', 'Awa', 'nom', 'Test', 'telephone', '690000001', 'email', 'awa@test.cm', 'consentement', true));
  if r is null then raise exception 'ÉCHEC : pas de référence'; end if;
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
      'prenom', 'Awa', 'nom', 'Test', 'telephone', '690000001', 'consentement', true));
    raise exception 'ÉCHEC : doublon accepté';
  exception when others then if sqlerrm not like 'Vous êtes déjà inscrit%' then raise; end if; end;
  -- e-mail fourni mais mal formé : refusé
  foreach r in array array['awa@', 'awa.test.cm', 'awa @test.cm', 'awa@test'] loop
    begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
        'prenom', 'Eva', 'nom', 'Test', 'telephone', '690000009', 'email', r, 'consentement', true));
      raise exception 'ÉCHEC : e-mail invalide accepté (%)', r;
    exception when others then if sqlerrm not like 'Adresse e-mail invalide%' then raise; end if; end;
  end loop;
  -- même numéro, autre membre de la famille : accepté
  perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
      'prenom', 'Ben', 'nom', 'Test', 'telephone', '690000001', 'personnes', 15, 'consentement', true));
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac01',
      'prenom', 'Cid', 'nom', 'Test', 'telephone', '690000002', 'consentement', true));
    raise exception 'ÉCHEC : quota dépassé';
  exception when others then if sqlerrm not like 'Il ne reste plus%' then raise; end if; end;
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000bc01',
      'prenom', '  ', 'nom', 'Test', 'telephone', '690000004', 'consentement', true));
    raise exception 'ÉCHEC : prénom vide accepté';
  exception when others then if sqlerrm not like 'Champ manquant%' then raise; end if; end;
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000bc01',
      'prenom', repeat('x', 81), 'nom', 'Test', 'telephone', '690000004', 'consentement', true));
    raise exception 'ÉCHEC : prénom trop long accepté';
  exception when others then if sqlerrm not like 'Champ trop long%' then raise; end if; end;
  begin perform public.creer_participation_activite(jsonb_build_object('email', 'test@exemple.be', 'activite_id', '00000000-0000-0000-0000-00000000ac02',
      'prenom', 'Cy', 'nom', 'Test', 'telephone', '690000003', 'consentement', true));
    raise exception 'ÉCHEC : inscription à une activité brouillon';
  exception when others then if sqlerrm not like 'Activité introuvable%' then raise; end if; end;
  if (public.espace_public('esp-a-test') -> 'activites' -> 0 ->> 'inscrits')::int <> 2 then raise exception 'ÉCHEC : compteur d''inscrits (personnes forcé à 1)'; end if;
end $t$;
reset role;

-- ---------- 7 bis. Doublon bloqué par la base elle-même ----------------
-- Insertion directe (hors fonction, comme une course entre deux transactions) :
-- l'index unique refuse le doublon (variante d'écriture du téléphone et casse du nom).
do $t$ begin
  begin
    insert into public.participations (reference, evenement_id, activite_id, nom, prenom, telephone, personnes)
    select 'PAR-TEST-DBL', a.evenement_id, a.id, 'TEST', 'awa', '690 000 001', 1
      from public.activites a where a.id = '00000000-0000-0000-0000-00000000ac01';
    raise exception 'ÉCHEC : doublon accepté par la base';
  exception when unique_violation then null; end;
end $t$;

-- ---------- 8. Super-admin --------------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000020d1';
do $t$ declare v uuid; begin
  -- L'équipe lit toutes les organisations (console « Tous les événements »)
  if (select count(*) from public.organisations where slug in ('org-a-test', 'org-b-test')) <> 2 then
    raise exception 'ÉCHEC : le super-admin ne lit pas toutes les organisations';
  end if;
  v := public.enregistrer_organisation(jsonb_build_object('slug', 'org-c-test', 'nom', 'Organisation C', 'type', 'club'));
  perform public.definir_membre_organisation(v, '00000000-0000-0000-0000-0000000020c1', 'admin');
  perform public.definir_membre_organisation(v, '00000000-0000-0000-0000-0000000020c1', null);
end $t$;
reset role;

rollback;
\echo 'Tests 020 : OK'
