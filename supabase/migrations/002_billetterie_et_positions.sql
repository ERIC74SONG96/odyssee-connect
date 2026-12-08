-- YA-FE Connect · billetterie (Mobile Money + QR) et partage de position en direct
-- A appliquer après 001_schema_yafe.sql, sur le projet Supabase dédié à YA-FE.
--
-- Principe :
--  - les commandes et les billets ne sont écrits QUE par la fonction serveur « billetterie »
--    (clé service_role, jamais dans l'appli) après confirmation du paiement par l'opérateur ;
--  - le visiteur récupère ses billets avec l'identifiant de sa commande (uuid impossible à deviner) ;
--  - à l'entrée, un contrôleur connecté valide le billet : un billet ne passe qu'une fois.

-- Rôle « contrôleur » pour le personnel des entrées
alter table public.organisateurs drop constraint if exists organisateurs_role_check;
alter table public.organisateurs add constraint organisateurs_role_check check (role in ('admin','editeur','controleur'));

-- Les contrôleurs valident les entrées mais ne modifient pas les contenus : droits d'édition à part
create or replace function public.est_editeur() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.organisateurs where user_id = auth.uid() and role in ('admin','editeur'));
$$;
revoke all on function public.est_editeur() from public;
grant execute on function public.est_editeur() to anon, authenticated;
drop policy if exists programme_gestion on public.programme;
create policy programme_gestion on public.programme for all to authenticated using (public.est_editeur()) with check (public.est_editeur());
drop policy if exists exposants_gestion on public.exposants;
create policy exposants_gestion on public.exposants for all to authenticated using (public.est_editeur()) with check (public.est_editeur());
drop policy if exists annonces_gestion on public.annonces;
create policy annonces_gestion on public.annonces for all to authenticated using (public.est_editeur()) with check (public.est_editeur());
drop policy if exists demandes_gestion on public.demandes_exposant;
create policy demandes_gestion on public.demandes_exposant for all to authenticated using (public.est_editeur()) with check (public.est_editeur());
drop policy if exists signal_gestion on public.signalements;
create policy signal_gestion on public.signalements for all to authenticated using (public.est_editeur()) with check (public.est_editeur());
drop policy if exists avis_lecture on public.avis;
create policy avis_lecture on public.avis for select to authenticated using (public.est_editeur());

-- Les exposants peuvent avoir une position GPS (pour « Y aller » sur la carte)
alter table public.exposants add column if not exists lat double precision check (lat between -90 and 90);
alter table public.exposants add column if not exists lng double precision check (lng between -180 and 180);

-- ---------- Commandes ----------
create table if not exists public.commandes (
  id               uuid primary key default gen_random_uuid(),
  telephone        text not null check (telephone ~ '^237[0-9]{9}$'),
  lignes           jsonb not null,                 -- [{type, jour, qte, prix}]
  montant_billets  integer not null check (montant_billets >= 0),
  frais_service    integer not null check (frais_service >= 0),
  total            integer not null check (total = montant_billets + frais_service),
  statut           text not null default 'en_attente' check (statut in ('en_attente','payee','echouee','annulee')),
  operateur        text,
  reference        text unique,                    -- référence de l'opérateur de paiement
  cree_le          timestamptz not null default now(),
  payee_le         timestamptz
);
create index if not exists commandes_statut on public.commandes (statut, cree_le);

-- ---------- Billets ----------
create table if not exists public.billets (
  id           uuid primary key default gen_random_uuid(),
  commande_id  uuid not null references public.commandes(id) on delete cascade,
  type         text not null check (type in ('pass_jour','bracelet')),
  jour         date check (jour between '2026-12-18' and '2027-01-03'),
  code         text not null unique,               -- code court lisible (ex. YF-7K3Q9)
  statut       text not null default 'valide' check (statut in ('valide','utilise','annule')),
  utilise_le   timestamptz,
  controle_par uuid references auth.users(id),
  cree_le      timestamptz not null default now(),
  check ((type = 'pass_jour') = (jour is not null))
);
create index if not exists billets_commande on public.billets (commande_id);

alter table public.commandes enable row level security;
alter table public.billets   enable row level security;
revoke all on public.commandes, public.billets from anon, authenticated;
-- Lecture complète réservée aux organisateurs (suivi des ventes) ; aucune écriture directe.
drop policy if exists commandes_orga on public.commandes;
create policy commandes_orga on public.commandes for select to authenticated using (public.est_organisateur());
drop policy if exists billets_orga on public.billets;
create policy billets_orga on public.billets for select to authenticated using (public.est_organisateur());
grant select on public.commandes, public.billets to authenticated;

-- Le visiteur relit sa commande et ses billets avec l'identifiant de commande
create or replace function public.ma_commande(p_commande uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', c.id, 'statut', c.statut, 'total', c.total, 'frais_service', c.frais_service,
    'billets', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'type', b.type, 'jour', b.jour, 'code', b.code, 'statut', b.statut) order by b.cree_le)
                         from public.billets b where b.commande_id = c.id), '[]'::jsonb))
  from public.commandes c where c.id = p_commande;
$$;
revoke all on function public.ma_commande(uuid) from public;
grant execute on function public.ma_commande(uuid) to anon, authenticated;

-- Contrôle à l'entrée : un billet ne passe qu'une seule fois (verrou de ligne)
create or replace function public.valider_billet(p_billet uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.billets; aujourdhui date := (now() at time zone 'Africa/Douala')::date;
begin
  if not public.est_organisateur() then
    return jsonb_build_object('resultat', 'non_autorise');
  end if;
  select * into b from public.billets where id = p_billet for update;
  if not found then return jsonb_build_object('resultat', 'inconnu'); end if;
  if b.statut = 'annule' then return jsonb_build_object('resultat', 'annule', 'code', b.code); end if;
  if b.statut = 'utilise' then
    return jsonb_build_object('resultat', 'deja_utilise', 'code', b.code, 'type', b.type, 'utilise_le', b.utilise_le);
  end if;
  if b.type = 'pass_jour' and b.jour <> aujourdhui then
    return jsonb_build_object('resultat', 'mauvais_jour', 'code', b.code, 'jour', b.jour);
  end if;
  update public.billets set statut = 'utilise', utilise_le = now(), controle_par = auth.uid() where id = b.id;
  return jsonb_build_object('resultat', 'ok', 'code', b.code, 'type', b.type, 'jour', b.jour);
end $$;
revoke all on function public.valider_billet(uuid) from public, anon;
grant execute on function public.valider_billet(uuid) to authenticated;

-- Saisie manuelle du code court (QR illisible, écran cassé…)
create or replace function public.valider_billet_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.est_organisateur() then return jsonb_build_object('resultat', 'non_autorise'); end if;
  select id into v from public.billets where code = upper(trim(p_code));
  if v is null then return jsonb_build_object('resultat', 'inconnu'); end if;
  return public.valider_billet(v);
end $$;
revoke all on function public.valider_billet_code(text) from public, anon;
grant execute on function public.valider_billet_code(text) to authenticated;

-- Tableau des ventes pour l'espace organisation
create or replace function public.bilan_ventes()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.est_organisateur() then null else jsonb_build_object(
    'commandes_payees', (select count(*) from public.commandes where statut = 'payee'),
    'billets_pass_jour', (select count(*) from public.billets b join public.commandes c on c.id = b.commande_id where c.statut = 'payee' and b.type = 'pass_jour'),
    'billets_bracelet', (select count(*) from public.billets b join public.commandes c on c.id = b.commande_id where c.statut = 'payee' and b.type = 'bracelet'),
    'montant_billets', (select coalesce(sum(montant_billets), 0) from public.commandes where statut = 'payee'),
    'frais_service', (select coalesce(sum(frais_service), 0) from public.commandes where statut = 'payee'),
    'entrees_validees', (select count(*) from public.billets where statut = 'utilise'),
    'entrees_aujourdhui', (select count(*) from public.billets where statut = 'utilise' and (utilise_le at time zone 'Africa/Douala')::date = (now() at time zone 'Africa/Douala')::date)
  ) end;
$$;
revoke all on function public.bilan_ventes() from public, anon;
grant execute on function public.bilan_ventes() to authenticated;

-- ---------- Partage de position en direct (« retrouve-moi ») ----------
-- Le visiteur crée un partage (code public + secret gardé sur son téléphone) ;
-- son ami lit la position avec le code. Le partage expire au bout de 3 heures.
create table if not exists public.positions (
  code       text primary key check (code ~ '^[A-Z0-9]{8}$'),
  secret     text not null check (char_length(secret) >= 24),
  nom        text check (char_length(nom) <= 40),
  lat        double precision not null check (lat between -90 and 90),
  lng        double precision not null check (lng between -180 and 180),
  precision_m integer check (precision_m between 0 and 100000),
  maj_le     timestamptz not null default now(),
  expire_le  timestamptz not null default now() + interval '3 hours'
);
alter table public.positions enable row level security;
revoke all on public.positions from anon, authenticated;  -- accès uniquement par les fonctions ci-dessous

create or replace function public.partager_position(p_code text, p_secret text, p_nom text, p_lat double precision, p_lng double precision, p_precision integer)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.positions where expire_le < now();
  insert into public.positions (code, secret, nom, lat, lng, precision_m)
  values (p_code, p_secret, left(p_nom, 40), p_lat, p_lng, p_precision)
  on conflict (code) do update set lat = excluded.lat, lng = excluded.lng, precision_m = excluded.precision_m,
    nom = excluded.nom, maj_le = now()
  where public.positions.secret = p_secret and public.positions.expire_le > now();
  return found;
end $$;
create or replace function public.lire_position(p_code text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nom', nom, 'lat', lat, 'lng', lng, 'precision', precision_m, 'maj_le', maj_le)
  from public.positions where code = p_code and expire_le > now();
$$;
create or replace function public.arreter_partage(p_code text, p_secret text)
returns void language sql security definer set search_path = public as $$
  delete from public.positions where code = p_code and secret = p_secret;
$$;
revoke all on function public.partager_position(text, text, text, double precision, double precision, integer) from public;
revoke all on function public.lire_position(text) from public;
revoke all on function public.arreter_partage(text, text) from public;
grant execute on function public.partager_position(text, text, text, double precision, double precision, integer) to anon, authenticated;
grant execute on function public.lire_position(text) to anon, authenticated;
grant execute on function public.arreter_partage(text, text) to anon, authenticated;
