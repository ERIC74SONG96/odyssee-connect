-- =====================================================================
-- Migration 014 : correctif odyris_personnel_lister.
--
-- Dans Supabase, auth.users.email est de type character varying(255),
-- alors que la fonction déclare la colonne de retour « email text ».
-- À l'exécution, Postgres lève « structure of query does not match
-- function result type ». On caste explicitement u.email::text pour que
-- la structure renvoyée corresponde à la signature. Aucun autre
-- changement de comportement. Relançable.
-- =====================================================================

create or replace function public.odyris_personnel_lister()
returns table (user_id uuid, email text, nom text, role text, created_at timestamptz, est_moi boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  return query
    select s.user_id, u.email::text, s.nom, s.role, s.created_at, (s.user_id = auth.uid())
      from public.staff s
      left join auth.users u on u.id = s.user_id
     order by s.created_at asc;
end $$;
revoke all on function public.odyris_personnel_lister() from public, anon, authenticated;
grant execute on function public.odyris_personnel_lister() to authenticated;
