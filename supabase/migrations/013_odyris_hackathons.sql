-- =====================================================================
-- Migration 013 : Odyris — registre des Hackathons par édition.
--
-- Deux tables :
--   hackathons             : les éditions (nom, lieu, date, statut).
--   hackathon_participants : les participants rattachés à une édition.
--
-- Fonctions (toutes SECURITY DEFINER, search_path fixé, révoquées de
-- PUBLIC/anon/authenticated, accordées à authenticated) :
--   Lecture  : odyris_hackathons_lister / odyris_hackathon_participants.
--   Éditions : odyris_hackathon_creer / odyris_hackathon_statut (staff),
--              odyris_hackathon_supprimer (ADMIN — suppression en cascade).
--   Partic.  : odyris_participant_ajouter / odyris_participant_laureat /
--              odyris_participant_retirer (staff), toutes journalisées.
--
-- Aucune action financière : staff suffit, pas de MFA. La suppression
-- d'une édition efface ses participants : réservée à l'admin. Relançable.
-- =====================================================================

-- ---------- Tables ---------------------------------------------------
create table if not exists public.hackathons (
  id         uuid primary key default gen_random_uuid(),
  nom        text not null,
  lieu       text,
  date_event date,
  statut     text not null default 'planifie',
  created_at timestamptz not null default now(),
  constraint hackathons_statut_chk check (statut in ('planifie','en_cours','termine'))
);

create table if not exists public.hackathon_participants (
  id           uuid primary key default gen_random_uuid(),
  hackathon_id uuid not null references public.hackathons(id) on delete cascade,
  nom          text not null,
  prenom       text,
  equipe       text,
  projet       text,
  role         text not null default 'participant',
  laureat      boolean not null default false,
  telephone    text,
  email        text,
  ville        text,
  created_at   timestamptz not null default now(),
  constraint hackathon_participants_role_chk check (role in ('participant','mentor','jury','organisation'))
);
create index if not exists hackathon_participants_edition_idx on public.hackathon_participants (hackathon_id);

-- RLS : lecture réservée au personnel ; aucune écriture directe (tout passe
-- par les fonctions SECURITY DEFINER ci-dessous).
alter table public.hackathons enable row level security;
alter table public.hackathon_participants enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.hackathons from public, anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.hackathon_participants from public, anon, authenticated;
drop policy if exists staff_lit_hackathons on public.hackathons;
create policy staff_lit_hackathons on public.hackathons for select using (public.est_staff());
drop policy if exists staff_lit_participants on public.hackathon_participants;
create policy staff_lit_participants on public.hackathon_participants for select using (public.est_staff());

-- ---------- Lectures -------------------------------------------------
create or replace function public.odyris_hackathons_lister()
returns table (id uuid, nom text, lieu text, date_event date, statut text,
               nb_participants bigint, nb_laureats bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_staff() then raise exception 'Accès réservé au personnel'; end if;
  return query
    select h.id, h.nom, h.lieu, h.date_event, h.statut,
           (select count(*) from public.hackathon_participants p where p.hackathon_id = h.id),
           (select count(*) from public.hackathon_participants p where p.hackathon_id = h.id and p.laureat),
           h.created_at
      from public.hackathons h
     order by h.date_event desc nulls last, h.created_at desc;
end $$;
revoke all on function public.odyris_hackathons_lister() from public, anon, authenticated;
grant execute on function public.odyris_hackathons_lister() to authenticated;

create or replace function public.odyris_hackathon_participants(p_hackathon_id uuid)
returns table (id uuid, nom text, prenom text, equipe text, projet text, role text,
               laureat boolean, telephone text, email text, ville text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_staff() then raise exception 'Accès réservé au personnel'; end if;
  return query
    select p.id, p.nom, p.prenom, p.equipe, p.projet, p.role,
           p.laureat, p.telephone, p.email, p.ville, p.created_at
      from public.hackathon_participants p
     where p.hackathon_id = p_hackathon_id
     order by coalesce(p.equipe, '~'), p.nom, p.prenom;
end $$;
revoke all on function public.odyris_hackathon_participants(uuid) from public, anon, authenticated;
grant execute on function public.odyris_hackathon_participants(uuid) to authenticated;

-- ---------- Éditions -------------------------------------------------
create or replace function public.odyris_hackathon_creer(p_nom text, p_lieu text default null, p_date date default null)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_nom text := btrim(coalesce(p_nom, '')); v_id uuid;
begin
  perform public._exiger_staff();
  if v_nom = '' then raise exception 'Le nom de l''édition est requis'; end if;
  insert into public.hackathons (nom, lieu, date_event)
    values (v_nom, nullif(btrim(coalesce(p_lieu, '')), ''), p_date)
    returning id into v_id;
  perform public._odyris_log('hackathon_creer', v_nom, jsonb_build_object('lieu', p_lieu, 'date', p_date));
  return v_id;
end $$;
revoke all on function public.odyris_hackathon_creer(text, text, date) from public, anon, authenticated;
grant execute on function public.odyris_hackathon_creer(text, text, date) to authenticated;

create or replace function public.odyris_hackathon_statut(p_id uuid, p_statut text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_statut text := lower(coalesce(p_statut, '')); v_nom text;
begin
  perform public._exiger_staff();
  if v_statut not in ('planifie','en_cours','termine') then raise exception 'Statut invalide'; end if;
  update public.hackathons set statut = v_statut where id = p_id returning nom into v_nom;
  if not found then raise exception 'Édition introuvable'; end if;
  perform public._odyris_log('hackathon_statut', v_nom, jsonb_build_object('statut', v_statut));
end $$;
revoke all on function public.odyris_hackathon_statut(uuid, text) from public, anon, authenticated;
grant execute on function public.odyris_hackathon_statut(uuid, text) to authenticated;

-- Suppression d'une édition = efface aussi ses participants (cascade) :
-- action destructrice, réservée à l'administrateur.
create or replace function public.odyris_hackathon_supprimer(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_nom text;
begin
  if not public.est_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  delete from public.hackathons where id = p_id returning nom into v_nom;
  if not found then raise exception 'Édition introuvable'; end if;
  perform public._odyris_log('hackathon_supprimer', v_nom, '{}'::jsonb);
end $$;
revoke all on function public.odyris_hackathon_supprimer(uuid) from public, anon, authenticated;
grant execute on function public.odyris_hackathon_supprimer(uuid) to authenticated;

-- ---------- Participants --------------------------------------------
create or replace function public.odyris_participant_ajouter(
  p_hackathon_id uuid, p_nom text, p_prenom text default null, p_equipe text default null,
  p_projet text default null, p_role text default 'participant', p_laureat boolean default false,
  p_telephone text default null, p_email text default null, p_ville text default null)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_nom text := btrim(coalesce(p_nom, '')); v_role text := lower(coalesce(p_role, 'participant')); v_id uuid;
begin
  perform public._exiger_staff();
  if v_nom = '' then raise exception 'Le nom du participant est requis'; end if;
  if v_role not in ('participant','mentor','jury','organisation') then raise exception 'Rôle invalide'; end if;
  if not exists (select 1 from public.hackathons where id = p_hackathon_id) then
    raise exception 'Édition introuvable';
  end if;
  insert into public.hackathon_participants
      (hackathon_id, nom, prenom, equipe, projet, role, laureat, telephone, email, ville)
    values (p_hackathon_id, v_nom, nullif(btrim(coalesce(p_prenom,'')),''),
            nullif(btrim(coalesce(p_equipe,'')),''), nullif(btrim(coalesce(p_projet,'')),''),
            v_role, coalesce(p_laureat, false), nullif(btrim(coalesce(p_telephone,'')),''),
            nullif(btrim(coalesce(p_email,'')),''), nullif(btrim(coalesce(p_ville,'')),''))
    returning id into v_id;
  perform public._odyris_log('participant_ajouter', v_nom,
           jsonb_build_object('hackathon_id', p_hackathon_id, 'equipe', p_equipe, 'role', v_role));
  return v_id;
end $$;
revoke all on function public.odyris_participant_ajouter(uuid, text, text, text, text, text, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.odyris_participant_ajouter(uuid, text, text, text, text, text, boolean, text, text, text) to authenticated;

create or replace function public.odyris_participant_laureat(p_id uuid, p_laureat boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_nom text;
begin
  perform public._exiger_staff();
  update public.hackathon_participants set laureat = coalesce(p_laureat, false)
   where id = p_id returning nom into v_nom;
  if not found then raise exception 'Participant introuvable'; end if;
  perform public._odyris_log('participant_laureat', v_nom, jsonb_build_object('laureat', coalesce(p_laureat, false)));
end $$;
revoke all on function public.odyris_participant_laureat(uuid, boolean) from public, anon, authenticated;
grant execute on function public.odyris_participant_laureat(uuid, boolean) to authenticated;

create or replace function public.odyris_participant_retirer(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_nom text;
begin
  perform public._exiger_staff();
  delete from public.hackathon_participants where id = p_id returning nom into v_nom;
  if not found then raise exception 'Participant introuvable'; end if;
  perform public._odyris_log('participant_retirer', v_nom, '{}'::jsonb);
end $$;
revoke all on function public.odyris_participant_retirer(uuid) from public, anon, authenticated;
grant execute on function public.odyris_participant_retirer(uuid) to authenticated;
