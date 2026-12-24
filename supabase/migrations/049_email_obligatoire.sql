-- 049 : adresse e-mail obligatoire (et valide) à l'inscription, en plus du téléphone déjà obligatoire.
--
-- Couvre toutes les inscriptions publiques : billet d'un événement (creer_billet), ancienne
-- inscription sans billet (creer_participation), activité d'un espace d'organisation
-- (creer_participation_activite), bénévolat (creer_benevole) et course (creer_inscription). Le contrôle est fait par la base :
-- un appel direct à l'API sans adresse est refusé comme le formulaire de l'appli.
-- Les fonctions existantes deviennent des fonctions internes (_…_v048), appelées par l'enveloppe.

create or replace function public._email_inscription(p jsonb) returns text
language plpgsql immutable set search_path = public, pg_temp as $$
declare v text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  if v = '' then raise exception 'Adresse e-mail obligatoire'; end if;
  if char_length(v) > 120 or v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Adresse e-mail invalide';
  end if;
  if btrim(coalesce(p ->> 'telephone', '')) = '' then raise exception 'Numéro de téléphone obligatoire'; end if;
  return v;
end $$;
revoke all on function public._email_inscription(jsonb) from public, anon, authenticated;

-- Renommage idempotent : seulement si l'ancienne version n'a pas déjà été mise de côté.
do $$
declare f text;
begin
  foreach f in array array['creer_billet', 'creer_participation', 'creer_participation_activite', 'creer_benevole', 'creer_inscription'] loop
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = '_' || f || '_v048') then
      execute format('alter function public.%I(jsonb) rename to %I', f, '_' || f || '_v048');
    end if;
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = '_' || f || '_v048') then
      raise exception 'Migration 049 : _%_v048 introuvable après renommage', f;
    end if;
    execute format('revoke all on function public.%I(jsonb) from public, anon, authenticated', '_' || f || '_v048');
  end loop;
end $$;

create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public._creer_billet_v048(p || jsonb_build_object('email', public._email_inscription(p)));
end $$;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public._creer_participation_v048(p || jsonb_build_object('email', public._email_inscription(p)));
end $$;

create or replace function public.creer_participation_activite(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public._creer_participation_activite_v048(p || jsonb_build_object('email', public._email_inscription(p)));
end $$;

create or replace function public.creer_benevole(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return public._creer_benevole_v048(p || jsonb_build_object('email', public._email_inscription(p)));
end $$;

create or replace function public.creer_inscription(p jsonb)
returns table (reference text, montant integer, don integer)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  return query select * from public._creer_inscription_v048(p || jsonb_build_object('email', public._email_inscription(p)));
end $$;

revoke all on function public.creer_inscription(jsonb) from public, anon, authenticated;
grant execute on function public.creer_inscription(jsonb) to anon, authenticated;
revoke all on function public.creer_billet(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation_activite(jsonb) from public, anon, authenticated;
revoke all on function public.creer_benevole(jsonb) from public, anon, authenticated;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;
grant execute on function public.creer_participation(jsonb) to anon, authenticated;
grant execute on function public.creer_participation_activite(jsonb) to anon, authenticated;
grant execute on function public.creer_benevole(jsonb) to anon, authenticated;
