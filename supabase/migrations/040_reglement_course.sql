-- 040 · Course : preuve côté serveur de l'acceptation du règlement (et de l'aptitude déclarée)
-- Revue zone 8 (B8-05) : le formulaire exige la case « J'accepte le règlement de la course et je certifie être apte »,
-- mais le serveur n'en gardait aucune trace. Désormais l'inscription exige cette acceptation et enregistre
-- sa date et la version du règlement. Les téléphones avec une ancienne version de l'appli reçoivent
-- « Version de l'appli trop ancienne. Rechargez la page. » (même message que pour la clé d'envoi, 004).
-- Enveloppe (comme 037/038) : le cœur d'origine est renommé, inchangé, sans droits. Relançable.

alter table public.inscriptions add column if not exists reglement_accepte_le timestamptz;
alter table public.inscriptions add column if not exists reglement_version text;

-- Version du règlement en vigueur, fixée côté serveur (une seule active). Changer de règlement =
-- insérer la nouvelle version et la rendre active, puis mettre à jour REGLEMENT_VERSION dans l'appli.
create table if not exists public.reglements_course (
  version text primary key check (version ~ '^[A-Za-z0-9._-]{1,32}$'),
  actif boolean not null default false,
  publie_le timestamptz not null default now()
);
create unique index if not exists reglements_course_un_actif on public.reglements_course (actif) where actif;
alter table public.reglements_course enable row level security;
revoke all on table public.reglements_course from public, anon, authenticated;
-- Amorçage seulement si la table est vide : une relance après publication d'une nouvelle version
-- ne doit ni réactiver l'ancienne ni heurter l'index « une seule active ».
insert into public.reglements_course (version, actif)
select '10km-2027-v1', true where not exists (select 1 from public.reglements_course);

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_creer_inscription_coeur') then
    alter function public.creer_inscription(jsonb) rename to _creer_inscription_coeur;
  end if;
end $$;
revoke all on function public._creer_inscription_coeur(jsonb) from public, anon, authenticated;

create or replace function public.creer_inscription(p jsonb)
returns table (reference text, montant integer, don integer)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare v_version text := p ->> 'reglement_version'; r record;
begin
  -- La version envoyée doit être exactement celle du règlement en vigueur (pas seulement bien formée)
  if v_version is null or not exists (select 1 from public.reglements_course c where c.version = v_version and c.actif) then
    raise exception 'Version de l''appli trop ancienne. Rechargez la page.';
  end if;
  if coalesce(p ->> 'reglement', '') <> 'true' then
    raise exception 'L''acceptation du règlement de la course est obligatoire';
  end if;
  for r in select * from public._creer_inscription_coeur(p) loop
    -- Première acceptation seulement (un renvoi après coupure réseau renvoie la même inscription)
    update public.inscriptions i set reglement_accepte_le = now(), reglement_version = v_version
     where i.reference = r.reference and i.reglement_accepte_le is null;
    reference := r.reference; montant := r.montant; don := r.don;
    return next;
  end loop;
end $$;
revoke all on function public.creer_inscription(jsonb) from public;
grant execute on function public.creer_inscription(jsonb) to anon, authenticated;
