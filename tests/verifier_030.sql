-- Tests de la migration 030 : plus aucune fonction de public sans search_path fixe.
\set ON_ERROR_STOP on
do $t$ declare v text; begin
  select string_agg(p.proname, ', ') into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f'
     and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- fonctions d'extensions (pgcrypto…)
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%');
  if v is not null then raise exception 'ÉCHEC : fonctions sans search_path fixe : %', v; end if;
  if public._chiffres('+32 (0) 470-12') <> '32047012' then raise exception 'ÉCHEC : _chiffres a changé'; end if;
end $t$;
\echo 'verifier_030 : OK'
