-- YA-FE Connect · schéma initial
-- Projet Supabase DÉDIÉ à YA-FE (ne pas l'appliquer sur la base d'Odyssée Connect).
-- A coller dans Supabase > SQL Editor, puis « Run ».
--
-- Principe de sécurité :
--  - le public lit seulement ce qui est publié (programme, exposants, annonces) ;
--  - le public peut seulement AJOUTER des demandes (exposant, avis, signalement), jamais les lire ;
--  - les organisateurs (table organisateurs) ont tous les droits, après connexion.

create extension if not exists pgcrypto;

-- ---------- Organisateurs ----------
create table if not exists public.organisateurs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  nom        text not null,
  role       text not null default 'editeur' check (role in ('admin','editeur')),
  cree_le    timestamptz not null default now()
);

create or replace function public.est_organisateur() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.organisateurs where user_id = auth.uid());
$$;
revoke all on function public.est_organisateur() from public;
grant execute on function public.est_organisateur() to anon, authenticated;

-- ---------- Contenus publiés ----------
create table if not exists public.programme (
  id          uuid primary key default gen_random_uuid(),
  jour        date not null check (jour between '2026-12-18' and '2027-01-03'),
  heure       time not null,
  zone        text not null check (zone in ('entree','podium','foraine','exposants','saveurs','enfants','eco','secours','services')),
  categorie   text not null check (categorie in ('concert','officiel','famille','enfants','eco')),
  titre_fr    text not null check (char_length(titre_fr) between 2 and 120),
  titre_en    text check (char_length(titre_en) <= 120),
  texte_fr    text check (char_length(texte_fr) <= 400),
  texte_en    text check (char_length(texte_en) <= 400),
  vedette     boolean not null default false,
  a_confirmer boolean not null default false,
  publie      boolean not null default true,
  maj_le      timestamptz not null default now()
);
create index if not exists programme_jour on public.programme (jour, heure);

create table if not exists public.exposants (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null check (char_length(nom) between 2 and 120),
  categorie   text not null check (categorie in ('artisanat','mode','local','beaute','saveurs','services','eco')),
  stand       text check (char_length(stand) <= 20),
  texte_fr    text check (char_length(texte_fr) <= 300),
  texte_en    text check (char_length(texte_en) <= 300),
  telephone   text check (char_length(telephone) <= 30),
  publie      boolean not null default true,
  maj_le      timestamptz not null default now()
);

create table if not exists public.annonces (
  id          uuid primary key default gen_random_uuid(),
  texte_fr    text not null check (char_length(texte_fr) between 2 and 300),
  texte_en    text check (char_length(texte_en) <= 300),
  urgente     boolean not null default false,
  publie      boolean not null default true,
  cree_le     timestamptz not null default now()
);

-- ---------- Demandes du public (écriture seule) ----------
create table if not exists public.demandes_exposant (
  id          uuid primary key default gen_random_uuid(),
  entreprise  text not null check (char_length(entreprise) between 2 and 120),
  contact     text not null check (char_length(contact) between 2 and 80),
  telephone   text not null check (telephone ~ '^[+0-9 ]{8,20}$'),
  categorie   text not null check (categorie in ('artisanat','mode','local','beaute','saveurs','services','eco')),
  message     text check (char_length(message) <= 600),
  statut      text not null default 'nouvelle' check (statut in ('nouvelle','contactee','acceptee','refusee')),
  cree_le     timestamptz not null default now()
);

create table if not exists public.avis (
  id          uuid primary key default gen_random_uuid(),
  note        smallint not null check (note between 1 and 5),
  commentaire text check (char_length(commentaire) <= 500),
  langue      text not null default 'fr' check (langue in ('fr','en')),
  cree_le     timestamptz not null default now()
);

create table if not exists public.signalements (
  id          uuid primary key default gen_random_uuid(),
  zone        text not null check (zone in ('entree','podium','foraine','exposants','saveurs','enfants','eco','secours','services')),
  type        text not null check (type in ('dechets','poubelle_pleine','toilettes','securite','autre')),
  details     text check (char_length(details) <= 300),
  traite      boolean not null default false,
  cree_le     timestamptz not null default now()
);

-- ---------- Règles d'accès (RLS) ----------
alter table public.organisateurs     enable row level security;
alter table public.programme         enable row level security;
alter table public.exposants         enable row level security;
alter table public.annonces          enable row level security;
alter table public.demandes_exposant enable row level security;
alter table public.avis              enable row level security;
alter table public.signalements      enable row level security;

-- Lecture publique des contenus publiés
drop policy if exists programme_lecture on public.programme;
create policy programme_lecture on public.programme for select using (publie or public.est_organisateur());
drop policy if exists exposants_lecture on public.exposants;
create policy exposants_lecture on public.exposants for select using (publie or public.est_organisateur());
drop policy if exists annonces_lecture on public.annonces;
create policy annonces_lecture on public.annonces  for select using (publie or public.est_organisateur());

-- Gestion par les organisateurs
drop policy if exists programme_gestion on public.programme;
create policy programme_gestion on public.programme for all to authenticated using (public.est_organisateur()) with check (public.est_organisateur());
drop policy if exists exposants_gestion on public.exposants;
create policy exposants_gestion on public.exposants for all to authenticated using (public.est_organisateur()) with check (public.est_organisateur());
drop policy if exists annonces_gestion on public.annonces;
create policy annonces_gestion on public.annonces  for all to authenticated using (public.est_organisateur()) with check (public.est_organisateur());

-- Le public ajoute, seuls les organisateurs lisent et traitent
drop policy if exists demandes_ajout on public.demandes_exposant;
create policy demandes_ajout on public.demandes_exposant for insert to anon, authenticated with check (statut = 'nouvelle');
drop policy if exists demandes_gestion on public.demandes_exposant;
create policy demandes_gestion on public.demandes_exposant for all to authenticated using (public.est_organisateur()) with check (public.est_organisateur());
drop policy if exists avis_ajout on public.avis;
create policy avis_ajout on public.avis for insert to anon, authenticated with check (true);
drop policy if exists avis_lecture on public.avis;
create policy avis_lecture on public.avis for select to authenticated using (public.est_organisateur());
drop policy if exists signal_ajout on public.signalements;
create policy signal_ajout on public.signalements for insert to anon, authenticated with check (traite = false);
drop policy if exists signal_gestion on public.signalements;
create policy signal_gestion on public.signalements for all to authenticated using (public.est_organisateur()) with check (public.est_organisateur());

-- Un organisateur voit la liste des organisateurs ; seul un admin la modifie (via le tableau Supabase)
drop policy if exists orga_lecture on public.organisateurs;
create policy orga_lecture on public.organisateurs for select to authenticated using (public.est_organisateur());

-- Privilèges de table (les règles RLS ci-dessus filtrent ensuite ligne par ligne).
-- Supabase accorde tout par défaut à anon et authenticated : on repart de zéro.
revoke all on public.organisateurs, public.programme, public.exposants, public.annonces,
  public.demandes_exposant, public.avis, public.signalements from anon, authenticated;
grant select on public.programme, public.exposants, public.annonces to anon, authenticated;
grant insert, update, delete on public.programme, public.exposants, public.annonces to authenticated;
grant insert on public.demandes_exposant, public.avis, public.signalements to anon, authenticated;
grant select, update, delete on public.demandes_exposant, public.avis, public.signalements to authenticated;
grant select on public.organisateurs to authenticated;

-- ---------- Premier organisateur ----------
-- 1. Supabase > Authentication > Users > « Add user » (e-mail + mot de passe).
-- 2. Puis, en remplaçant l'e-mail :
--    insert into public.organisateurs (user_id, nom, role)
--    select id, 'Nom Prénom', 'admin' from auth.users where email = 'organisateur@exemple.com';
