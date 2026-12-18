-- Tests de la migration 023 (espace organisateur).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000023a1', 'owner-a23@exemple.cm'),
  ('00000000-0000-0000-0000-0000000023a2', 'lecteur-a23@exemple.cm'),
  ('00000000-0000-0000-0000-0000000023a3', 'scanner-a23@exemple.cm'),
  ('00000000-0000-0000-0000-0000000023b1', 'admin-b23@exemple.cm'),
  ('00000000-0000-0000-0000-0000000023c1', 'inconnu23@exemple.cm') on conflict do nothing;
insert into public.organisations (id, slug, nom) values
  ('00000000-0000-0000-0000-0000000a2300', 'org-a23', 'Organisation A23'),
  ('00000000-0000-0000-0000-0000000b2300', 'org-b23', 'Organisation B23') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000a2300', '00000000-0000-0000-0000-0000000023a1', 'owner'),
  ('00000000-0000-0000-0000-0000000a2300', '00000000-0000-0000-0000-0000000023a2', 'lecteur'),
  ('00000000-0000-0000-0000-0000000a2300', '00000000-0000-0000-0000-0000000023a3', 'scanner'),
  ('00000000-0000-0000-0000-0000000b2300', '00000000-0000-0000-0000-0000000023b1', 'admin') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, inscription, date_debut) values
  ('00000000-0000-0000-0000-00000e23a001', 'evenement', 'soiree', 'Soirée A23', true, 'soiree-a23', '00000000-0000-0000-0000-0000000a2300', 'participation', current_date + 20),
  ('00000000-0000-0000-0000-00000e23b001', 'evenement', 'forum',  'Forum B23',  true, 'forum-b23',  '00000000-0000-0000-0000-0000000b2300', 'participation', current_date + 20);
insert into public.participations (reference, evenement_id, nom, prenom, telephone, email, personnes, statut) values
  ('PAR-A23001', '00000000-0000-0000-0000-00000e23a001', 'Mbarga', 'Awa', '690112233', 'awa@exemple.cm', 2, 'inscrit'),
  ('PAR-A23002', '00000000-0000-0000-0000-00000e23a001', 'Kamga',  'Ben', '690445566', null, 1, 'inscrit'),
  ('PAR-B23001', '00000000-0000-0000-0000-00000e23b001', 'Secret', 'Bob', '690999999', null, 1, 'inscrit');

-- ---------- Anonyme : aucune fonction accessible ------------------------
set local role anon;
set local request.jwt.uid = '';
do $t$ begin
  begin perform public.org_tableau('00000000-0000-0000-0000-00000e23a001'); raise exception 'ÉCHEC : anon lit le tableau';
  exception when insufficient_privilege then null; end;
  begin perform public.org_inscrits('00000000-0000-0000-0000-00000e23a001'); raise exception 'ÉCHEC : anon lit les inscrits';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

-- ---------- Owner A -----------------------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000023a1';
do $t$ declare j jsonb; begin
  if public.mon_role_evenement('00000000-0000-0000-0000-00000e23a001') <> 'owner' then raise exception 'ÉCHEC : rôle owner'; end if;
  if public.mon_role_evenement('00000000-0000-0000-0000-00000e23b001') is not null then raise exception 'ÉCHEC : rôle chez B'; end if;
  if jsonb_array_length(public.mes_evenements_organisateur()) <> 1 then raise exception 'ÉCHEC : mes événements'; end if;
  j := public.org_tableau('00000000-0000-0000-0000-00000e23a001');
  if (j -> 'totaux' ->> 'personnes')::int <> 3 or (j -> 'totaux' ->> 'inscriptions')::int <> 2 then raise exception 'ÉCHEC : totaux %', j -> 'totaux'; end if;
  j := public.org_inscrits('00000000-0000-0000-0000-00000e23a001');
  if (j ->> 'total')::int <> 2 then raise exception 'ÉCHEC : liste A'; end if;
  if j::text like '%Secret%' then raise exception 'ÉCHEC : inscrit de B dans la liste de A'; end if;
  if (public.org_inscrits('00000000-0000-0000-0000-00000e23a001', '4455') ->> 'total')::int <> 1 then raise exception 'ÉCHEC : recherche téléphone'; end if;
  if (public.org_inscrits('00000000-0000-0000-0000-00000e23a001', 'awa@') ->> 'total')::int <> 1 then raise exception 'ÉCHEC : recherche e-mail'; end if;
  -- Pas d'accès à B
  begin perform public.org_inscrits('00000000-0000-0000-0000-00000e23b001'); raise exception 'ÉCHEC : A lit les inscrits de B';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin perform public.org_annuler_inscription('00000000-0000-0000-0000-00000e23b001', 'PAR-B23001'); raise exception 'ÉCHEC : A annule chez B';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  -- Une référence de B ne peut pas être annulée en passant l'événement de A
  begin perform public.org_annuler_inscription('00000000-0000-0000-0000-00000e23a001', 'PAR-B23001'); raise exception 'ÉCHEC : annulation croisée';
  exception when others then if sqlerrm not like 'Inscription introuvable%' then raise; end if; end;
  perform public.org_annuler_inscription('00000000-0000-0000-0000-00000e23a001', 'par-a23002');
  -- Textes et couleurs ; validation
  perform public.org_modifier_espace('00000000-0000-0000-0000-00000e23a001', jsonb_build_object('resume', 'Nouveau résumé', 'couleur', '#123456'));
  begin perform public.org_modifier_espace('00000000-0000-0000-0000-00000e23a001', jsonb_build_object('couleur', 'rouge')); raise exception 'ÉCHEC : couleur invalide acceptée';
  exception when others then if sqlerrm not like 'Couleur invalide%' then raise; end if; end;
  begin perform public.org_modifier_espace('00000000-0000-0000-0000-00000e23a001', jsonb_build_object('logo_url', 'http://x.cm/l.png')); raise exception 'ÉCHEC : logo http accepté';
  exception when others then if sqlerrm not like 'Le logo doit%' then raise; end if; end;
  begin perform public.org_modifier_espace('00000000-0000-0000-0000-00000e23a001', jsonb_build_object('resume', repeat('x', 301))); raise exception 'ÉCHEC : résumé trop long accepté';
  exception when others then if sqlerrm not like 'Champ trop long%' then raise; end if; end;
end $t$;
reset role;
do $t$ begin
  if (select statut from public.participations where reference = 'PAR-A23002') <> 'annule' then raise exception 'ÉCHEC : annulation non faite'; end if;
  if (select statut from public.participations where reference = 'PAR-B23001') <> 'inscrit' then raise exception 'ÉCHEC : B modifié'; end if;
  if (select publie from public.evenements where id = '00000000-0000-0000-0000-00000e23a001') is not true then raise exception 'ÉCHEC : publication modifiée'; end if;
  if (select titre from public.evenements where id = '00000000-0000-0000-0000-00000e23a001') <> 'Soirée A23' then raise exception 'ÉCHEC : titre modifié'; end if;
  if (select couleur from public.evenements where id = '00000000-0000-0000-0000-00000e23a001') <> '#123456' then raise exception 'ÉCHEC : couleur non enregistrée'; end if;
  if not exists (select 1 from public.odyris_journal where action = 'organisateur_liste_inscrits' and acteur = '00000000-0000-0000-0000-0000000023a1') then
    raise exception 'ÉCHEC : consultation des inscrits non journalisée';
  end if;
end $t$;

-- ---------- Lecteur : lit, n'écrit pas ----------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000023a2';
do $t$ begin
  perform public.org_tableau('00000000-0000-0000-0000-00000e23a001');
  perform public.org_inscrits('00000000-0000-0000-0000-00000e23a001');
  begin perform public.org_annuler_inscription('00000000-0000-0000-0000-00000e23a001', 'PAR-A23001'); raise exception 'ÉCHEC : le lecteur annule';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin perform public.org_modifier_espace('00000000-0000-0000-0000-00000e23a001', '{}'::jsonb); raise exception 'ÉCHEC : le lecteur modifie';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
end $t$;

-- ---------- Scanner : ne voit pas la liste ------------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000023a3';
do $t$ begin
  if public.mon_role_evenement('00000000-0000-0000-0000-00000e23a001') <> 'scanner' then raise exception 'ÉCHEC : rôle scanner'; end if;
  begin perform public.org_inscrits('00000000-0000-0000-0000-00000e23a001'); raise exception 'ÉCHEC : le scanner lit la liste';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  begin perform public.org_tableau('00000000-0000-0000-0000-00000e23a001'); raise exception 'ÉCHEC : le scanner lit le tableau';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
  -- mais il peut toujours pointer (021)
  perform public.pointage_resume('00000000-0000-0000-0000-00000e23a001');
end $t$;

-- ---------- Connecté sans rôle ------------------------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000023c1';
do $t$ begin
  if public.mon_role_evenement('00000000-0000-0000-0000-00000e23a001') is not null then raise exception 'ÉCHEC : rôle inventé'; end if;
  if jsonb_array_length(public.mes_evenements_organisateur()) <> 0 then raise exception 'ÉCHEC : événements inventés'; end if;
  begin perform public.org_inscrits('00000000-0000-0000-0000-00000e23a001'); raise exception 'ÉCHEC : inconnu lit la liste';
  exception when others then if sqlerrm not like 'Accès réservé aux organisateurs%' then raise; end if; end;
end $t$;
reset role;

rollback;
\echo 'Tests 023 : OK'
