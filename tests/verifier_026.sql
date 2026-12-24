-- Tests de la migration 026 : une organisation crée ses événements (webinaire + lien de visio protégé).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000026a1', 'owner-a@exemple.be'),
  ('00000000-0000-0000-0000-0000000026a2', 'lecteur-a@exemple.be'),
  ('00000000-0000-0000-0000-0000000026b1', 'owner-b@exemple.be'),
  ('00000000-0000-0000-0000-0000000026d1', 'admin26@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000026d1', 'Admin Vingt-six', 'admin') on conflict do nothing;
insert into public.organisations (id, slug, nom) values
  ('00000000-0000-0000-0000-00000026a000', 'org-26-a', 'Organisation A'),
  ('00000000-0000-0000-0000-00000026b000', 'org-26-b', 'Organisation B') on conflict do nothing;
insert into public.organisations (id, slug, nom, statut) values ('00000000-0000-0000-0000-00000026c000', 'org-26-c', 'Organisation suspendue', 'suspendue') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000026a000', '00000000-0000-0000-0000-0000000026a1', 'owner'),
  ('00000000-0000-0000-0000-00000026a000', '00000000-0000-0000-0000-0000000026a2', 'lecteur'),
  ('00000000-0000-0000-0000-00000026b000', '00000000-0000-0000-0000-0000000026b1', 'owner'),
  ('00000000-0000-0000-0000-00000026c000', '00000000-0000-0000-0000-0000000026a1', 'owner') on conflict do nothing;
create temp table t26 (k text primary key, v text) on commit drop;
grant all on t26 to anon, authenticated;

-- ---------- 1. Le responsable de A crée un webinaire ----------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000026a1';
do $t$ declare r jsonb; m jsonb; begin
  m := public.mes_organisations();
  if jsonb_array_length(m) <> 1 or m -> 0 ->> 'slug' <> 'org-26-a' or m -> 0 ->> 'role' <> 'owner' then
    raise exception 'ÉCHEC : mes_organisations %', m;
  end if;
  r := public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object(
         'type', 'webinaire', 'titre', 'Webinaire : Éducation & Santé', 'date_debut', current_date + 10, 'heure_debut', '19:30',
         'date_texte', 'Mardi · 19h30', 'description', 'Un webinaire.', 'lien_visio', 'https://meet.google.com/abc-defg-hij'));
  if r ->> 'slug' !~ '^webinaire-education-sante-[0-9a-f]{4}$' then raise exception 'ÉCHEC : slug %', r; end if;
  insert into t26 values ('ev', r ->> 'id'), ('slug', r ->> 'slug');
  -- Erreurs de saisie
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('titre', 'Sans lien', 'date_debut', current_date + 3));
    raise exception 'ÉCHEC : webinaire sans lien accepté';
  exception when raise_exception then if sqlerrm not like '%lien Zoom%' then raise; end if; end;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('titre', 'X', 'date_debut', current_date + 3, 'lien_visio', 'http://zoom.us/j/1'));
    raise exception 'ÉCHEC : lien http accepté';
  exception when raise_exception then if sqlerrm not like '%https://%' then raise; end if; end;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('titre', 'X', 'date_debut', current_date - 1, 'lien_visio', 'https://zoom.us/j/1'));
    raise exception 'ÉCHEC : date passée acceptée';
  exception when raise_exception then if sqlerrm not like '%passée%' then raise; end if; end;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('type', 'atelier', 'en_ligne', false, 'titre', 'X', 'date_debut', current_date + 3));
    raise exception 'ÉCHEC : présentiel sans lieu accepté';
  exception when raise_exception then if sqlerrm not like '%lieu%' then raise; end if; end;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('type', 'course', 'titre', 'X', 'date_debut', current_date + 3, 'lien_visio', 'https://zoom.us/j/1'));
    raise exception 'ÉCHEC : type course accepté';
  exception when raise_exception then if sqlerrm not like '%Type%' then raise; end if; end;
  -- Un webinaire « sur place » est incohérent : refusé
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('type', 'webinaire', 'en_ligne', false, 'titre', 'X', 'date_debut', current_date + 3, 'lieu', 'Salle'));
    raise exception 'ÉCHEC : webinaire sur place accepté';
  exception when raise_exception then if sqlerrm not like 'Un webinaire se fait en ligne%' then raise; end if; end;
  -- Organisation suspendue : refus
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026c000', jsonb_build_object('titre', 'X', 'date_debut', current_date + 3, 'lien_visio', 'https://zoom.us/j/1'));
    raise exception 'ÉCHEC : organisation suspendue acceptée';
  exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  -- Un présentiel valide
  r := public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('type', 'atelier', 'en_ligne', false, 'titre', 'Atelier', 'date_debut', current_date + 4, 'lieu', 'Salle 1', 'ville', 'Bruxelles', 'lien_visio', 'https://zoom.us/j/1'));
  if (select lien_visio from public.evenements where id = (r ->> 'id')::uuid) is not null then raise exception 'ÉCHEC : lien gardé pour un présentiel'; end if;
  -- Lecture et modification du lien par l'organisateur
  if public.org_visio((select v from t26 where k = 'ev')::uuid) ->> 'lien_visio' <> 'https://meet.google.com/abc-defg-hij' then raise exception 'ÉCHEC : org_visio'; end if;
  begin perform public.org_modifier_visio((select v from t26 where k = 'ev')::uuid, 'javascript:alert(1)'); raise exception 'ÉCHEC : lien invalide accepté';
  exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;

-- ---------- 2. Les autres ne peuvent pas -----------------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000026b1';
do $t$ begin
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('titre', 'Intrus', 'date_debut', current_date + 3, 'lien_visio', 'https://zoom.us/j/1'));
    raise exception 'ÉCHEC : le responsable de B crée chez A';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.org_visio((select v from t26 where k = 'ev')::uuid); raise exception 'ÉCHEC : B lit le lien de A';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000026a2';
do $t$ begin
  if jsonb_array_length(public.mes_organisations()) <> 0 then raise exception 'ÉCHEC : un lecteur peut créer'; end if;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', jsonb_build_object('titre', 'Lecteur', 'date_debut', current_date + 3, 'lien_visio', 'https://zoom.us/j/1'));
    raise exception 'ÉCHEC : un lecteur crée';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.org_modifier_visio((select v from t26 where k = 'ev')::uuid, 'https://zoom.us/j/2'); raise exception 'ÉCHEC : un lecteur modifie le lien';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000026d1';
do $t$ begin
  if jsonb_array_length(public.mes_organisations()) < 2 then raise exception 'ÉCHEC : le super-admin ne voit pas les organisations actives'; end if;
end $t$;
reset role;

-- ---------- 3. Public : l'événement est visible, le lien ne l'est pas -----
set local role anon;
set local request.jwt.uid = '';
do $t$ declare w record; j jsonb; r jsonb; begin
  select * into w from public.evenements_publics() where slug = (select v from t26 where k = 'slug');
  if w.id is null or w.type <> 'webinaire' or w.lieu <> 'En ligne' or w.organisation_nom <> 'Organisation A' then raise exception 'ÉCHEC : webinaire absent ou mal publié %', row_to_json(w); end if;
  if row_to_json(w)::text like '%meet.google%' then raise exception 'ÉCHEC : lien visible publiquement'; end if;
  j := public.espace_public((select v from t26 where k = 'slug'));
  if j::text like '%meet.google%' then raise exception 'ÉCHEC : lien visible dans espace_public'; end if;
  begin perform public.org_creer_evenement('00000000-0000-0000-0000-00000026a000', '{}'::jsonb); raise exception 'ÉCHEC : anonyme crée';
  exception when insufficient_privilege then null; end;
  -- Inscription puis lien
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', w.id, 'prenom', 'Ines', 'nom', 'Visio', 'telephone', '+32470002601'));
  insert into t26 values ('jeton', r ->> 'jeton'), ('ref', r ->> 'reference');
  if public.lien_visio_participant(w.id, repeat('a', 64)) ->> 'lien' is not null then raise exception 'ÉCHEC : faux jeton'; end if;
  if public.lien_visio_participant(w.id, 'pas un jeton') ->> 'lien' is not null then raise exception 'ÉCHEC : jeton mal formé'; end if;
  r := public.lien_visio_participant(w.id, r ->> 'jeton');
  if r ->> 'lien' <> 'https://meet.google.com/abc-defg-hij' then raise exception 'ÉCHEC : lien non remis à l''inscrit %', r; end if;
end $t$;
reset role;

do $t$ declare v_ev uuid := (select v from t26 where k = 'ev')::uuid; r jsonb; begin
  if (select arrivee_le from public.participations where reference = (select v from t26 where k = 'ref')) is null then
    raise exception 'ÉCHEC : ouverture du lien non comptée comme présence';
  end if;
  -- Un autre événement : le jeton ne sert pas
  if public.lien_visio_participant('00000000-0000-0000-0000-000000000000', (select v from t26 where k = 'jeton')) ->> 'lien' is not null then raise exception 'ÉCHEC : jeton accepté ailleurs'; end if;
  -- Événement terminé : plus de lien
  update public.evenements set fin_billets = now() - interval '1 minute' where id = v_ev;
  r := public.lien_visio_participant(v_ev, (select v from t26 where k = 'jeton'));
  if r ->> 'lien' is not null or r ->> 'raison' <> 'termine' then raise exception 'ÉCHEC : lien remis après la fin %', r; end if;
  update public.evenements set fin_billets = null where id = v_ev;
  -- Inscription annulée : plus de lien
  update public.participations set statut = 'annule' where reference = (select v from t26 where k = 'ref');
  if public.lien_visio_participant(v_ev, (select v from t26 where k = 'jeton')) ->> 'lien' is not null then raise exception 'ÉCHEC : lien remis à une inscription annulée'; end if;
  -- Journal
  if not exists (select 1 from public.odyris_journal where action = 'organisation_creer_evenement') then raise exception 'ÉCHEC : création non journalisée'; end if;
end $t$;

rollback;
\echo 'verifier_026 : OK'
