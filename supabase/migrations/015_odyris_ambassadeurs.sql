-- =====================================================================
-- Migration 015 : Odyris — registre des Ambassadeurs environnementaux
-- (titulaires de la carte « Odyssée de l'environnement »).
--
-- Distinct des candidatures (onglet Candidatures = demandes) : ici, les
-- personnes qui détiennent effectivement la carte.
--
-- Fonctions (SECURITY DEFINER, search_path fixé, révoquées de
-- PUBLIC/anon/authenticated, accordées à authenticated) :
--   Lecture : odyris_ambassadeurs_lister (staff, filtre statut optionnel).
--   Actions : creer / modifier (correction des champs) / statut (staff),
--             supprimer (ADMIN). Toutes journalisées.
--
-- Pas d'action financière : staff suffit, pas de MFA. Suppression
-- réservée à l'admin. Relançable.
-- =====================================================================

create table if not exists public.ambassadeurs (
  id            uuid primary key default gen_random_uuid(),
  nom           text not null,
  prenom        text,
  commune       text,
  numero_carte  text,
  date_remise   date,
  email         text,
  telephone     text,
  adresse       text,
  statut        text not null default 'actif',
  created_at    timestamptz not null default now(),
  constraint ambassadeurs_statut_chk check (statut in ('actif','suspendu','retire'))
);
create index if not exists ambassadeurs_statut_idx on public.ambassadeurs (statut);

alter table public.ambassadeurs enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.ambassadeurs from public, anon, authenticated;
drop policy if exists staff_lit_ambassadeurs on public.ambassadeurs;
create policy staff_lit_ambassadeurs on public.ambassadeurs for select using (public.est_staff());

-- ---------- Lecture --------------------------------------------------
create or replace function public.odyris_ambassadeurs_lister(p_statut text default null)
returns table (id uuid, nom text, prenom text, commune text, numero_carte text, date_remise date,
               email text, telephone text, adresse text, statut text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_staff() then raise exception 'Accès réservé au personnel'; end if;
  return query
    select a.id, a.nom, a.prenom, a.commune, a.numero_carte, a.date_remise,
           a.email, a.telephone, a.adresse, a.statut, a.created_at
      from public.ambassadeurs a
     where p_statut is null or a.statut = p_statut
     order by coalesce(a.commune, '~'), a.nom, a.prenom;
end $$;
revoke all on function public.odyris_ambassadeurs_lister(text) from public, anon, authenticated;
grant execute on function public.odyris_ambassadeurs_lister(text) to authenticated;

-- ---------- Création -------------------------------------------------
create or replace function public.odyris_ambassadeur_creer(
  p_nom text, p_prenom text default null, p_commune text default null, p_numero_carte text default null,
  p_date_remise date default null, p_email text default null, p_telephone text default null, p_adresse text default null)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_nom text := btrim(coalesce(p_nom, '')); v_id uuid;
begin
  perform public._exiger_staff();
  if v_nom = '' then raise exception 'Le nom de l''ambassadeur est requis'; end if;
  insert into public.ambassadeurs (nom, prenom, commune, numero_carte, date_remise, email, telephone, adresse)
    values (v_nom, nullif(btrim(coalesce(p_prenom,'')),''), nullif(btrim(coalesce(p_commune,'')),''),
            nullif(btrim(coalesce(p_numero_carte,'')),''), p_date_remise,
            nullif(btrim(coalesce(p_email,'')),''), nullif(btrim(coalesce(p_telephone,'')),''),
            nullif(btrim(coalesce(p_adresse,'')),''))
    returning id into v_id;
  -- Minimisation : on ne journalise pas le numéro de carte complet, seulement
  -- la commune et la présence d'une carte.
  perform public._odyris_log('ambassadeur_creer', v_nom,
           jsonb_build_object('commune', p_commune, 'carte_fournie', nullif(btrim(coalesce(p_numero_carte,'')),'') is not null));
  return v_id;
end $$;
revoke all on function public.odyris_ambassadeur_creer(text, text, text, text, date, text, text, text) from public, anon, authenticated;
grant execute on function public.odyris_ambassadeur_creer(text, text, text, text, date, text, text, text) to authenticated;

-- ---------- Modification (correction des champs) --------------------
create or replace function public.odyris_ambassadeur_modifier(
  p_id uuid, p_nom text, p_prenom text default null, p_commune text default null, p_numero_carte text default null,
  p_date_remise date default null, p_email text default null, p_telephone text default null, p_adresse text default null)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_nom text := btrim(coalesce(p_nom, ''));
begin
  perform public._exiger_staff();
  if v_nom = '' then raise exception 'Le nom de l''ambassadeur est requis'; end if;
  update public.ambassadeurs set
      nom = v_nom,
      prenom = nullif(btrim(coalesce(p_prenom,'')),''),
      commune = nullif(btrim(coalesce(p_commune,'')),''),
      numero_carte = nullif(btrim(coalesce(p_numero_carte,'')),''),
      date_remise = p_date_remise,
      email = nullif(btrim(coalesce(p_email,'')),''),
      telephone = nullif(btrim(coalesce(p_telephone,'')),''),
      adresse = nullif(btrim(coalesce(p_adresse,'')),'')
   where id = p_id;
  if not found then raise exception 'Ambassadeur introuvable'; end if;
  perform public._odyris_log('ambassadeur_modifier', v_nom, jsonb_build_object('id', p_id));
end $$;
revoke all on function public.odyris_ambassadeur_modifier(uuid, text, text, text, text, date, text, text, text) from public, anon, authenticated;
grant execute on function public.odyris_ambassadeur_modifier(uuid, text, text, text, text, date, text, text, text) to authenticated;

-- ---------- Statut ---------------------------------------------------
create or replace function public.odyris_ambassadeur_statut(p_id uuid, p_statut text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_statut text := lower(coalesce(p_statut, '')); v_nom text;
begin
  perform public._exiger_staff();
  if v_statut not in ('actif','suspendu','retire') then raise exception 'Statut invalide'; end if;
  update public.ambassadeurs set statut = v_statut where id = p_id returning nom into v_nom;
  if not found then raise exception 'Ambassadeur introuvable'; end if;
  perform public._odyris_log('ambassadeur_statut', v_nom, jsonb_build_object('statut', v_statut));
end $$;
revoke all on function public.odyris_ambassadeur_statut(uuid, text) from public, anon, authenticated;
grant execute on function public.odyris_ambassadeur_statut(uuid, text) to authenticated;

-- ---------- Suppression (ADMIN) -------------------------------------
create or replace function public.odyris_ambassadeur_supprimer(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_nom text;
begin
  if not public.est_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  delete from public.ambassadeurs where id = p_id returning nom into v_nom;
  if not found then raise exception 'Ambassadeur introuvable'; end if;
  perform public._odyris_log('ambassadeur_supprimer', v_nom, '{}'::jsonb);
end $$;
revoke all on function public.odyris_ambassadeur_supprimer(uuid) from public, anon, authenticated;
grant execute on function public.odyris_ambassadeur_supprimer(uuid) to authenticated;
