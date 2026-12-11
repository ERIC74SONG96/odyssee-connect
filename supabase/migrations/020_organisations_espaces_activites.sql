-- =====================================================================
-- Migration 020 : plateforme multi-organisations (« application dans
-- l'application »).
--
-- Modèle validé par Claude, ChatGPT et Gemini (déc. 2026) :
--   ORGANISATION (client : L'Odyssée, un club, une école, une entreprise…)
--     → ESPACE ÉVÉNEMENT = une ligne de public.evenements (on réutilise la
--       table existante : mêmes IDs, mêmes liens #event/<slug>)
--       → ACTIVITÉS (webinaire, hackathon, course, atelier, conférence…).
--
-- Principes de sécurité :
--   - aucune écriture directe dans les tables : tout passe par des fonctions
--     SECURITY DEFINER (search_path fixé) qui vérifient les droits ;
--   - le rôle « super-admin » = administrateur Odyris (public.est_admin(),
--     lu en base), jamais une valeur venant du navigateur ;
--   - rôles locaux à une organisation : owner / admin / scanner / lecteur.
--     scanner et lecteur n'écrivent rien ;
--   - lecture publique limitée aux espaces ET activités publiés, via
--     espace_public(slug), sans données personnelles ni brouillons.
--
-- Non destructif : colonnes ajoutées nullables, parcours du 10 KM inchangé.
-- Relançable.
-- =====================================================================

-- ---------- 1. Tables -------------------------------------------------
create table if not exists public.organisations (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  nom            text not null check (char_length(nom) between 2 and 140),
  type           text not null default 'association'
                 check (type in ('association','ecole','universite','club','entreprise','institution','autre')),
  description    text check (char_length(description) <= 1000),
  logo_url       text check (logo_url is null or logo_url ~ '^https://'),
  couleur        text check (couleur is null or couleur ~ '^#[0-9A-Fa-f]{6}$'),
  couleur_accent text check (couleur_accent is null or couleur_accent ~ '^#[0-9A-Fa-f]{6}$'),
  site_web       text check (site_web is null or site_web ~ '^https://'),
  contact_email  text check (char_length(contact_email) <= 120),
  statut         text not null default 'active' check (statut in ('active','suspendue'))
);

create table if not exists public.membres_organisation (
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null check (role in ('owner','admin','scanner','lecteur')),
  created_at      timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index if not exists membres_organisation_user_idx on public.membres_organisation (user_id);

-- L'espace = l'événement existant, rattaché à une organisation.
alter table public.evenements
  add column if not exists organisation_id uuid references public.organisations(id) on delete restrict,
  add column if not exists modules jsonb not null default '{}'::jsonb,
  add column if not exists logo_url text check (logo_url is null or logo_url ~ '^https://');
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'evenements_modules_objet') then
    alter table public.evenements add constraint evenements_modules_objet check (jsonb_typeof(modules) = 'object');
  end if;
end $$;
create index if not exists evenements_organisation_idx on public.evenements (organisation_id);
comment on column public.evenements.modules is 'Configuration de l''espace : {"mini_app": true} active la vue « espace » avec ses activités.';

create table if not exists public.activites (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  evenement_id     uuid not null references public.evenements(id) on delete cascade,
  type             text not null check (type in ('webinaire','hackathon','course','atelier','conference','concours','billetterie','autre')),
  titre            text not null check (char_length(titre) between 1 and 140),
  resume           text check (char_length(resume) <= 300),
  description      text check (char_length(description) <= 5000),
  debut            timestamptz,
  fin              timestamptz,
  date_texte       text check (char_length(date_texte) <= 80),
  lieu             text check (char_length(lieu) <= 140),
  en_ligne         boolean not null default false,
  mode_inscription text not null default 'participation' check (mode_inscription in ('course','participation','externe','aucune')),
  -- Lien PUBLIC d'inscription chez l'organisateur, et seulement en mode 'externe'.
  -- Le lien privé d'accès à un webinaire n'est PAS stocké ici : il aura sa propre
  -- table, lisible par les seuls inscrits (étape 3).
  lien_inscription text check (lien_inscription is null or lien_inscription ~ '^https://'),
  places           integer check (places is null or places > 0),
  gratuit          boolean not null default true,
  ordre            integer not null default 0,
  publie           boolean not null default false,
  constraint activites_dates_chk check (fin is null or debut is null or fin >= debut),
  constraint activites_externe_chk check ((mode_inscription = 'externe') = (lien_inscription is not null))
);
create index if not exists activites_evenement_idx on public.activites (evenement_id, ordre);

-- Inscription à une activité précise (étape 1 : on réutilise participations).
alter table public.participations
  add column if not exists activite_id uuid references public.activites(id) on delete set null;
create index if not exists participations_activite_idx on public.participations (activite_id);
-- Doublon interdit aussi par la base (en plus du verrou de creer_participation_activite) :
-- même activité + même téléphone + même prénom + même nom, hors inscriptions annulées.
-- Les participations historiques (activite_id nul) ne sont pas concernées.
create unique index if not exists participations_activite_unique_idx on public.participations
  (activite_id, public._chiffres(telephone), lower(prenom), lower(nom))
  where activite_id is not null and statut <> 'annule';

-- ---------- 2. Fonctions de permission --------------------------------
create or replace function public.est_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_admin();
$$;

-- Vrai si l'utilisateur connecté a l'un des rôles demandés dans l'organisation
-- (rôles null = n'importe quel rôle).
create or replace function public.est_membre_org(p_org uuid, p_roles text[] default null) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.membres_organisation m
     where m.organisation_id = p_org and m.user_id = auth.uid()
       and (p_roles is null or m.role = any (p_roles)));
$$;

create or replace function public._peut_gerer_org(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.est_super_admin() or public.est_membre_org(p_org, array['owner','admin']);
$$;

revoke all on function public.est_super_admin()             from public, anon, authenticated;
revoke all on function public.est_membre_org(uuid, text[])  from public, anon, authenticated;
revoke all on function public._peut_gerer_org(uuid)         from public, anon, authenticated;
-- est_membre_org est appelée par les politiques RLS (droits de l'appelant) :
-- comme est_staff, elle doit être exécutable par anon et authenticated.
-- Elle ne renvoie qu'un booléen sur l'utilisateur connecté lui-même.
grant execute on function public.est_membre_org(uuid, text[]) to anon, authenticated;

-- ---------- 3. RLS ----------------------------------------------------
alter table public.organisations        enable row level security;
alter table public.membres_organisation enable row level security;
alter table public.activites            enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.organisations        from public, anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.membres_organisation from public, anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.activites            from public, anon, authenticated;

drop policy if exists lit_organisations on public.organisations;
create policy lit_organisations on public.organisations for select
  using (public.est_staff() or public.est_membre_org(id));

drop policy if exists lit_membres_organisation on public.membres_organisation;
create policy lit_membres_organisation on public.membres_organisation for select
  using (public.est_staff() or user_id = auth.uid() or public.est_membre_org(organisation_id, array['owner','admin']));

drop policy if exists lit_activites on public.activites;
create policy lit_activites on public.activites for select
  using (public.est_staff() or exists (select 1 from public.evenements e
           where e.id = evenement_id and e.organisation_id is not null and public.est_membre_org(e.organisation_id)));

-- Les membres d'une organisation voient aussi les brouillons de SES espaces.
drop policy if exists membres_lisent_evenements on public.evenements;
create policy membres_lisent_evenements on public.evenements for select
  using (organisation_id is not null and public.est_membre_org(organisation_id));

-- ---------- 4. Données de départ --------------------------------------
-- Tous les événements existants ont été créés par l'équipe de L'Odyssée
-- (enregistrer_evenement est réservé au personnel) : on les rattache à
-- l'organisation L'Odyssée. Seuls ceux sans organisation sont touchés.
insert into public.organisations (slug, nom, type, description)
values ('odyssee', 'L''Odyssée de l''environnement', 'association',
        'Association qui mobilise les jeunes pour l''environnement : courses solidaires, hackathons, actions de terrain.')
on conflict (slug) do nothing;

update public.evenements
   set organisation_id = (select id from public.organisations where slug = 'odyssee')
 where organisation_id is null;

-- Le 10 KM : une activité « course » qui pointe vers le parcours existant.
insert into public.activites (evenement_id, type, titre, resume, mode_inscription, gratuit, ordre, publie)
select e.id, 'course', '10 KM de Yaoundé — 3, 5 et 10 km',
       'Inscription, paiement Mobile Money et dossard : parcours habituel du 10 KM.', 'course', false, 0, true
  from public.evenements e
 where e.slug = '10km-yaounde-2027'
   and not exists (select 1 from public.activites a where a.evenement_id = e.id);

-- ---------- 5. Lecture publique ---------------------------------------
-- Liste des événements : on ajoute l'organisateur et l'indicateur mini_app ;
-- les couleurs de l'organisation servent si l'événement n'en a pas.
-- DROP nécessaire (type de retour modifié) : aucune vue ni fonction SQL n'en
-- dépend (le DROP échouerait sinon) ; les droits sont rétablis juste après.
drop function if exists public.evenements_publics();
create or replace function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.rubrique, e.type, e.titre, e.resume, e.description, e.date_debut, e.date_fin, e.date_texte, e.lieu, e.ville,
         e.inscription, e.lien, e.places,
         coalesce((select sum(p.personnes) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'), 0)::integer,
         e.dechets_kg, e.arbres, e.sensibilises, e.bilan, e.image, e.recycles_kg, e.lat, e.lng,
         e.slug, coalesce(e.couleur, o.couleur), coalesce(e.couleur_accent, o.couleur_accent),
         o.slug, o.nom, coalesce((e.modules ->> 'mini_app')::boolean, false)
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;

-- Un espace complet (la « mini-app ») : uniquement s'il est publié et que son
-- organisation est active ; seules les activités publiées sont renvoyées.
-- Aucune donnée personnelle, aucun brouillon, aucun champ interne.
create or replace function public.espace_public(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'slug', e.slug, 'titre', e.titre, 'type', e.type, 'resume', e.resume, 'description', e.description,
    'date_debut', e.date_debut, 'date_fin', e.date_fin, 'date_texte', e.date_texte, 'lieu', e.lieu, 'ville', e.ville,
    'image', e.image, 'logo_url', e.logo_url,
    'couleur', coalesce(e.couleur, o.couleur), 'couleur_accent', coalesce(e.couleur_accent, o.couleur_accent),
    -- Liste blanche : seules les clés de modules utiles à l'affichage sont publiques.
    'modules', jsonb_build_object('mini_app', coalesce((e.modules ->> 'mini_app')::boolean, false)),
    'organisation', jsonb_build_object('slug', o.slug, 'nom', o.nom, 'type', o.type, 'logo_url', o.logo_url, 'site_web', o.site_web),
    'activites', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'type', a.type, 'titre', a.titre, 'resume', a.resume, 'description', a.description,
               'debut', a.debut, 'fin', a.fin, 'date_texte', a.date_texte, 'lieu', a.lieu, 'en_ligne', a.en_ligne,
               'mode_inscription', a.mode_inscription,
               'lien_inscription', a.lien_inscription,   -- public par construction (contrainte activites_externe_chk)
               'places', a.places, 'gratuit', a.gratuit,
               'inscrits', (select coalesce(sum(p.personnes), 0) from public.participations p
                             where p.activite_id = a.id and p.statut <> 'annule'))
             order by a.ordre, a.debut nulls last, a.created_at)
        from public.activites a where a.evenement_id = e.id and a.publie), '[]'::jsonb))
    from public.evenements e
    join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.slug = p_slug and e.publie;
$$;
revoke all on function public.espace_public(text) from public, anon, authenticated;
grant execute on function public.espace_public(text) to anon, authenticated;

-- ---------- 6. Inscription à une activité -----------------------------
-- Réutilise participations (étape 2 : table d'inscriptions générique + billet QR).
create or replace function public.creer_participation_activite(p jsonb)
returns text language plpgsql volatile security definer set search_path = public as $$
-- Une inscription = une personne (pas d'inscription de groupe dans un espace).
-- Doublon = même téléphone + même prénom + même nom sur la même activité :
-- deux membres d'une famille qui partagent un numéro peuvent s'inscrire.
declare v_a public.activites; v_ev public.evenements; v_ref text; v_pris integer;
        v_tel    text := public._texte(p, 'telephone', 20, true);
        v_prenom text := public._texte(p, 'prenom', 80, true);
        v_nom    text := public._texte(p, 'nom', 80, true);
        v_email  text := public._texte(p, 'email', 120, false);
begin
  select a.* into v_a from public.activites a where a.id = (p ->> 'activite_id')::uuid and a.publie;
  if v_a.id is null then raise exception 'Activité introuvable'; end if;
  select e.* into v_ev from public.evenements e
    join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.id = v_a.evenement_id and e.publie;
  if v_ev.id is null then raise exception 'Activité introuvable'; end if;
  if v_a.mode_inscription <> 'participation' then raise exception 'L''inscription à cette activité se fait ailleurs'; end if;
  if coalesce(v_a.fin, v_a.debut) < now() then raise exception 'Cette activité est terminée'; end if;
  if coalesce((p ->> 'consentement')::boolean, false) is not true then
    raise exception 'Merci d''accepter la transmission de vos coordonnées à l''organisateur';
  end if;
  if not public._tel_valide(v_tel) then raise exception 'Numéro de téléphone invalide'; end if;
  -- E-mail facultatif ; s'il est fourni, il doit avoir un format valide.
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Adresse e-mail invalide';
  end if;
  perform pg_advisory_xact_lock(hashtext('activite-' || v_a.id::text));
  if exists (select 1 from public.participations x where x.activite_id = v_a.id and x.statut <> 'annule'
              and public._chiffres(x.telephone) = public._chiffres(v_tel)
              and lower(x.prenom) = lower(v_prenom) and lower(x.nom) = lower(v_nom)) then
    raise exception 'Vous êtes déjà inscrit à cette activité';
  end if;
  if v_a.places is not null then
    select coalesce(sum(personnes), 0) into v_pris from public.participations where activite_id = v_a.id and statut <> 'annule';
    if v_pris + 1 > v_a.places then raise exception 'Il ne reste plus de place'; end if;
  end if;
  v_ref := public._nouvelle_reference('PAR', 'participations');
  begin
    insert into public.participations (reference, evenement_id, activite_id, nom, prenom, telephone, email, personnes, message)
    values (v_ref, v_ev.id, v_a.id, v_nom, v_prenom, v_tel, v_email, 1, null);
  exception when unique_violation then
    raise exception 'Vous êtes déjà inscrit à cette activité';
  end;
  return v_ref;
end $$;
revoke all on function public.creer_participation_activite(jsonb) from public, anon, authenticated;
grant execute on function public.creer_participation_activite(jsonb) to anon, authenticated;

-- ---------- 7. Gestion (organisateurs et super-admin) -----------------
-- Organisations et membres : super-admin seulement à l'étape 1.
create or replace function public.enregistrer_organisation(p jsonb)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  if v_id is null then
    insert into public.organisations (slug, nom) values (lower(btrim(p ->> 'slug')), btrim(p ->> 'nom')) returning id into v_id;
  end if;
  update public.organisations set
    slug = lower(btrim(p ->> 'slug')), nom = btrim(p ->> 'nom'),
    type = coalesce(nullif(p ->> 'type', ''), 'association'),
    description = nullif(btrim(p ->> 'description'), ''), logo_url = nullif(btrim(p ->> 'logo_url'), ''),
    couleur = nullif(btrim(p ->> 'couleur'), ''), couleur_accent = nullif(btrim(p ->> 'couleur_accent'), ''),
    site_web = nullif(btrim(p ->> 'site_web'), ''), contact_email = nullif(btrim(p ->> 'contact_email'), ''),
    statut = coalesce(nullif(p ->> 'statut', ''), 'active')
  where id = v_id;
  if not found then raise exception 'Organisation introuvable'; end if;
  perform public._odyris_log('organisation_enregistrer', p ->> 'slug', jsonb_build_object('id', v_id));
  return v_id;
end $$;

create or replace function public.definir_membre_organisation(p_org uuid, p_user uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  if p_role is null then
    delete from public.membres_organisation where organisation_id = p_org and user_id = p_user;
  else
    insert into public.membres_organisation (organisation_id, user_id, role) values (p_org, p_user, p_role)
    on conflict (organisation_id, user_id) do update set role = excluded.role;
  end if;
  perform public._odyris_log('organisation_membre', p_org::text, jsonb_build_object('user', p_user, 'role', p_role));
end $$;

-- Activités : owner/admin de l'organisation de l'espace, ou super-admin.
-- L'organisation est toujours déduite de l'espace en base, jamais du navigateur.
create or replace function public.enregistrer_activite(p jsonb)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_ev uuid := (p ->> 'evenement_id')::uuid; v_org uuid;
begin
  if v_id is not null then select evenement_id into v_ev from public.activites where id = v_id; end if;
  select organisation_id into v_org from public.evenements where id = v_ev;
  if v_ev is null or v_org is null or not public._peut_gerer_org(v_org) then raise exception 'Accès réservé aux organisateurs de cet espace'; end if;
  if v_id is null then
    insert into public.activites (evenement_id, type, titre) values (v_ev, p ->> 'type', btrim(p ->> 'titre')) returning id into v_id;
  end if;
  update public.activites set
    type = p ->> 'type', titre = btrim(p ->> 'titre'),
    resume = nullif(btrim(p ->> 'resume'), ''), description = nullif(btrim(p ->> 'description'), ''),
    debut = nullif(p ->> 'debut', '')::timestamptz, fin = nullif(p ->> 'fin', '')::timestamptz,
    date_texte = nullif(btrim(p ->> 'date_texte'), ''), lieu = nullif(btrim(p ->> 'lieu'), ''),
    en_ligne = coalesce((p ->> 'en_ligne')::boolean, false),
    mode_inscription = coalesce(nullif(p ->> 'mode_inscription', ''), 'participation'),
    lien_inscription = nullif(btrim(p ->> 'lien_inscription'), ''), places = nullif(p ->> 'places', '')::integer,
    gratuit = coalesce((p ->> 'gratuit')::boolean, true), ordre = coalesce(nullif(p ->> 'ordre', '')::integer, 0),
    publie = coalesce((p ->> 'publie')::boolean, false)
  where id = v_id;
  return v_id;
end $$;

create or replace function public.supprimer_activite(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid;
begin
  select e.organisation_id into v_org from public.activites a join public.evenements e on e.id = a.evenement_id where a.id = p_id;
  if v_org is null or not public._peut_gerer_org(v_org) then raise exception 'Accès réservé aux organisateurs de cet espace'; end if;
  delete from public.activites where id = p_id;
end $$;

revoke all on function public.enregistrer_organisation(jsonb)                from public, anon, authenticated;
revoke all on function public.definir_membre_organisation(uuid, uuid, text)  from public, anon, authenticated;
revoke all on function public.enregistrer_activite(jsonb)                    from public, anon, authenticated;
revoke all on function public.supprimer_activite(uuid)                       from public, anon, authenticated;
grant execute on function public.enregistrer_organisation(jsonb)               to authenticated;
grant execute on function public.definir_membre_organisation(uuid, uuid, text) to authenticated;
grant execute on function public.enregistrer_activite(jsonb)                   to authenticated;
grant execute on function public.supprimer_activite(uuid)                      to authenticated;
