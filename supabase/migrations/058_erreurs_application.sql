-- =====================================================================
-- 058 · Relevé des erreurs de l'application (revue 1 n°96)
-- =====================================================================
-- Les erreurs JavaScript rencontrées par les visiteurs remontent dans une table à part
-- (jamais dans le journal d'audit). Aucune donnée personnelle : la version, la page
-- (route de l'application, sans paramètres), le message et l'endroit du code ; les
-- adresses e-mail et les longues suites de chiffres sont masquées avant l'enregistrement.
-- Une même erreur dans les 10 minutes augmente un compteur au lieu d'ajouter une ligne.
-- Plafond : 300 lignes nouvelles par heure pour toute l'application. Conservation 30 jours.
-- Lecture : administrateurs (Odyris, page « Journal »).
-- Non destructif, relançable.
-- =====================================================================

create table if not exists public.erreurs_application (
  id         bigint generated always as identity primary key,
  premiere   timestamptz not null default now(),
  derniere   timestamptz not null default now(),
  nombre     integer not null default 1,
  version    text,
  page       text,
  message    text not null,
  source     text,
  navigateur text
);
create index if not exists erreurs_application_derniere on public.erreurs_application (derniere desc);
alter table public.erreurs_application enable row level security;
revoke all on public.erreurs_application from public, anon, authenticated;

create or replace function public._masquer_erreur(p text, p_max integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
           '[[:cntrl:]]', ' ', 'g'),
           '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+', '[e-mail]', 'g'),
           '[0-9][0-9 .-]{5,}[0-9]', '[nombre]', 'g')), p_max), '');
$$;
revoke all on function public._masquer_erreur(text, integer) from public, anon, authenticated;

create or replace function public.signaler_erreur(p jsonb)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_msg text := public._masquer_erreur(p ->> 'message', 300);
        v_src text := public._masquer_erreur(regexp_replace(coalesce(p ->> 'source', ''), '[?#].*$', ''), 200);
        v_page text := public._masquer_erreur(regexp_replace(coalesce(p ->> 'page', ''), '[?=&].*$', ''), 80);
        v_ver text := nullif(left(regexp_replace(coalesce(p ->> 'version', ''), '[^a-z0-9.-]', '', 'g'), 40), '');   -- ex. odc-v106-4176230
        v_nav text := public._masquer_erreur(p ->> 'navigateur', 120);
begin
  if v_msg is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('erreurs-application'));
  update public.erreurs_application set nombre = least(nombre + 1, 1000000), derniere = now()
   where message = v_msg and source is not distinct from v_src and version is not distinct from v_ver
     and derniere > now() - interval '10 minutes';
  if found then return; end if;
  if (select count(*) from public.erreurs_application where premiere > now() - interval '1 hour') >= 300 then return; end if;
  insert into public.erreurs_application (version, page, message, source, navigateur)
  values (v_ver, v_page, v_msg, v_src, v_nav);
  if random() < 0.05 then delete from public.erreurs_application where derniere < now() - interval '30 days'; end if;
end $$;
revoke all on function public.signaler_erreur(jsonb) from public;
grant execute on function public.signaler_erreur(jsonb) to anon, authenticated;

create or replace function public.odyris_erreurs_lire(p_limit integer default 100)
returns table (premiere timestamptz, derniere timestamptz, nombre integer, version text, page text, message text, source text, navigateur text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.est_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  return query
    select e.premiere, e.derniere, e.nombre, e.version, e.page, e.message, e.source, e.navigateur
      from public.erreurs_application e
     where e.derniere > now() - interval '30 days'
     order by e.derniere desc
     limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;
revoke all on function public.odyris_erreurs_lire(integer) from public, anon, authenticated;
grant execute on function public.odyris_erreurs_lire(integer) to authenticated;
