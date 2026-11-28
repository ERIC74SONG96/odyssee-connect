-- =====================================================================
-- Migration 016 : Odyris — messagerie interne de l'équipe.
--
-- Un canal d'équipe simple : les membres du personnel échangent des
-- messages (fil commun). Lecture et écriture réservées au staff.
--
-- Fonctions (SECURITY DEFINER, search_path fixé, révoquées de
-- PUBLIC/anon/authenticated, accordées à authenticated) :
--   odyris_messages_lister (staff) : les N derniers messages (anciens -> récents).
--   odyris_message_poster (staff)  : publie un message (auteur = soi).
--   odyris_message_supprimer       : supprime son propre message ; un admin
--                                    peut supprimer n'importe lequel. Journalisé.
--
-- Pas d'action financière, pas de MFA. Relançable.
-- =====================================================================

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  auteur      uuid,
  auteur_nom  text,
  texte       text not null,
  -- clock_timestamp() (heure réelle d'insertion) et non now() (heure de début
  -- de transaction) : garantit un ordre stable même pour des messages proches.
  created_at  timestamptz not null default clock_timestamp()
);
create index if not exists messages_created_idx on public.messages (created_at);

alter table public.messages enable row level security;
revoke insert, update, delete, truncate, references, trigger on public.messages from public, anon, authenticated;
drop policy if exists staff_lit_messages on public.messages;
create policy staff_lit_messages on public.messages for select using (public.est_staff());

-- ---------- Lecture --------------------------------------------------
create or replace function public.odyris_messages_lister(p_limite int default 100)
returns table (id uuid, auteur uuid, auteur_nom text, texte text, created_at timestamptz, est_moi boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_lim int := least(greatest(coalesce(p_limite, 100), 1), 300);
begin
  if not public.est_staff() then raise exception 'Accès réservé au personnel'; end if;
  return query
    select t.id, t.auteur, t.auteur_nom, t.texte, t.created_at, (t.auteur = auth.uid())
      from (
        select m.* from public.messages m
         order by m.created_at desc, m.id desc
         limit v_lim
      ) t
     order by t.created_at asc, t.id asc;
end $$;
revoke all on function public.odyris_messages_lister(int) from public, anon, authenticated;
grant execute on function public.odyris_messages_lister(int) to authenticated;

-- ---------- Publier --------------------------------------------------
create or replace function public.odyris_message_poster(p_texte text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_texte text := btrim(coalesce(p_texte, '')); v_nom text; v_id uuid;
begin
  perform public._exiger_staff();
  if v_texte = '' then raise exception 'Message vide'; end if;
  if length(v_texte) > 2000 then raise exception 'Message trop long (2000 caractères maximum)'; end if;
  select nom into v_nom from public.staff where user_id = auth.uid();
  insert into public.messages (auteur, auteur_nom, texte)
    values (auth.uid(), v_nom, v_texte)
    returning id into v_id;
  return v_id;
end $$;
revoke all on function public.odyris_message_poster(text) from public, anon, authenticated;
grant execute on function public.odyris_message_poster(text) to authenticated;

-- ---------- Supprimer (le sien ; admin : n'importe lequel) ----------
create or replace function public.odyris_message_supprimer(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_auteur uuid;
begin
  perform public._exiger_staff();
  select auteur into v_auteur from public.messages where id = p_id;
  if not found then raise exception 'Message introuvable'; end if;
  if v_auteur is distinct from auth.uid() and not public.est_admin() then
    raise exception 'Vous ne pouvez supprimer que vos propres messages';
  end if;
  delete from public.messages where id = p_id;
  perform public._odyris_log('message_supprimer', p_id::text, '{}'::jsonb);
end $$;
revoke all on function public.odyris_message_supprimer(uuid) from public, anon, authenticated;
grant execute on function public.odyris_message_supprimer(uuid) to authenticated;
