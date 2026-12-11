-- =====================================================================
-- 021 · Billets QR et pointage à l'entrée (tous les événements)
-- =====================================================================
-- Architecture validée avec ChatGPT et Gemini (décembre 2026) :
--   - le QR d'un participant contient un JETON ALÉATOIRE (122 bits et plus),
--     jamais la référence seule (devinable) ni de donnée personnelle ;
--   - la base ne garde que l'EMPREINTE SHA-256 du jeton ;
--   - le pointage se fait dans une fonction serveur, en une seule opération :
--     le 2e passage est refusé avec l'heure du premier ;
--   - droits : équipe Odyssée (staff) ou membre de l'organisation de
--     l'événement avec le rôle owner, admin ou scanner. Un scanner ne lit
--     jamais la liste des participants : il ne reçoit que le résultat du scan.
--   - historique de chaque tentative (accepté, déjà pointé, invalide).
-- Le scanner du retrait des dossards du 10 KM (QR ODC|REF|) n'est pas modifié.
-- Non destructif, relançable.
-- =====================================================================

-- ---------- 1. Types d'événements -------------------------------------
alter table public.evenements drop constraint if exists evenements_type_check;
alter table public.evenements add constraint evenements_type_check check (type in (
  'course','hackathon','forum','atelier','collecte','reboisement','recyclage','sensibilisation','autre',
  'soiree','conference','webinaire'));

-- ---------- 2. Billet et arrivée sur la participation -----------------
alter table public.participations
  add column if not exists jeton_hash  text,
  add column if not exists arrivee_le  timestamptz,
  add column if not exists arrivee_par uuid references auth.users(id) on delete set null;
create unique index if not exists participations_jeton_hash_idx on public.participations (jeton_hash) where jeton_hash is not null;
comment on column public.participations.jeton_hash is 'Empreinte SHA-256 (hex) du jeton du QR. Le jeton lui-même n''est jamais stocké.';

-- ---------- 3. Historique des scans -----------------------------------
create table if not exists public.pointages (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  evenement_id     uuid not null references public.evenements(id) on delete cascade,
  participation_id uuid references public.participations(id) on delete set null,
  agent            uuid references auth.users(id) on delete set null,
  resultat         text not null check (resultat in ('accepte','deja','invalide','autre_evenement','annule','verification','bloque')),
  manuel           boolean not null default false
);
alter table public.pointages add column if not exists manuel boolean not null default false;
do $$ begin
  alter table public.pointages drop constraint if exists pointages_resultat_check;
  alter table public.pointages add constraint pointages_resultat_check
    check (resultat in ('accepte','deja','invalide','autre_evenement','annule','verification','bloque'));
end $$;
create index if not exists pointages_evenement_idx on public.pointages (evenement_id, created_at desc);
alter table public.pointages enable row level security;
drop policy if exists staff_lit_pointages on public.pointages;
create policy staff_lit_pointages on public.pointages for select using (public.est_staff());
revoke all on public.pointages from anon, authenticated;
grant select on public.pointages to authenticated;   -- filtré par la règle ci-dessus

-- ---------- 4. Outils ---------------------------------------------------
create or replace function public._empreinte(p_jeton text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_jeton, 'UTF8')), 'hex');
$$;
revoke all on function public._empreinte(text) from public;

-- Qui peut pointer pour un événement : l'équipe Odyssée, ou un membre de
-- l'organisation de l'événement avec le rôle owner, admin ou scanner.
create or replace function public._peut_pointer(p_evenement uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.est_staff()
    or exists (select 1 from public.evenements e
                 join public.membres_organisation m on m.organisation_id = e.organisation_id
                where e.id = p_evenement and m.user_id = auth.uid() and m.role in ('owner','admin','scanner')));
$$;
revoke all on function public._peut_pointer(uuid) from public;

-- ---------- 5. Inscription avec billet ----------------------------------
-- Même règles que creer_participation (places, doublons, date, téléphone),
-- puis création d'un jeton aléatoire renvoyé UNE seule fois au participant.
create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_ref text; v_jeton text;
begin
  v_ref := public.creer_participation(p);
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.participations set jeton_hash = public._empreinte(v_jeton) where reference = v_ref;
  return jsonb_build_object('reference', v_ref, 'jeton', v_jeton);
end $$;
revoke all on function public.creer_billet(jsonb) from public;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;

-- ---------- 6. Pointage à l'entrée --------------------------------------
-- p_code : contenu du QR « ODC|B|<jeton> » ou, en secours, la référence
-- PAR-XXXXXX tapée par l'agent. Le secours exige aussi les 4 derniers chiffres
-- du téléphone de l'inscription (p_tel4), vérifiés ici sans jamais les révéler :
-- une référence seule (communiquée, partageable) ne suffit pas pour entrer.
-- Après 5 essais manuels erronés en 15 minutes pour une même inscription,
-- le secours est bloqué pour elle (le QR reste utilisable).
drop function if exists public.pointer_billet(text, uuid);
create or replace function public.pointer_billet(p_code text, p_evenement uuid, p_tel4 text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_code text := btrim(coalesce(p_code, '')); v_p public.participations; v_autre boolean := false; v_res text;
        v_manuel boolean := false; v_tel4 text := public._chiffres(coalesce(p_tel4, ''));
begin
  if not public._peut_pointer(p_evenement) then raise exception 'Accès réservé à l''équipe d''accueil de cet événement'; end if;
  if v_code ~ '^ODC\|B\|[0-9a-f]{64}\|?$' then
    select * into v_p from public.participations
     where jeton_hash = public._empreinte(split_part(v_code, '|', 3)) and evenement_id = p_evenement for update;
    if v_p.id is null then
      v_autre := exists (select 1 from public.participations where jeton_hash = public._empreinte(split_part(v_code, '|', 3)));
    end if;
  elsif upper(v_code) ~ '^PAR-[A-Z0-9]{4,12}$' then
    v_manuel := true;
    select * into v_p from public.participations where reference = upper(v_code) and evenement_id = p_evenement for update;
    if v_p.id is null then v_autre := exists (select 1 from public.participations where reference = upper(v_code)); end if;
  end if;

  if v_manuel and v_p.id is not null and (select count(*) from public.pointages x where x.participation_id = v_p.id and x.manuel
        and x.resultat = 'verification' and x.created_at > now() - interval '15 minutes') >= 5 then
    v_res := 'bloque';
  elsif v_manuel and v_p.id is not null and (length(v_tel4) <> 4 or right(public._chiffres(v_p.telephone), 4) <> v_tel4) then
    v_res := 'verification';
  elsif v_p.id is null then v_res := case when v_autre then 'autre_evenement' else 'invalide' end;
  elsif v_p.statut = 'annule' then v_res := 'annule';
  elsif v_p.arrivee_le is not null then v_res := 'deja';
  else
    update public.participations set arrivee_le = now(), arrivee_par = auth.uid(), statut = 'present'
     where id = v_p.id and arrivee_le is null returning * into v_p;
    v_res := 'accepte';
  end if;
  insert into public.pointages (evenement_id, participation_id, agent, resultat, manuel) values (p_evenement, v_p.id, auth.uid(), v_res, v_manuel);

  return jsonb_build_object('resultat', v_res,
    'prenom', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.prenom end,
    'initiale', case when v_p.id is not null and v_res in ('accepte','deja') then left(v_p.nom, 1) end,
    'personnes', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.personnes end,
    'reference', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.reference end,
    'arrivee_le', case when v_res in ('accepte','deja') then v_p.arrivee_le end);
end $$;
revoke all on function public.pointer_billet(text, uuid, text) from public;
grant execute on function public.pointer_billet(text, uuid, text) to authenticated;

-- Compteurs pour l'écran de l'agent : chiffres agrégés seulement.
create or replace function public.pointage_resume(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public._peut_pointer(p_evenement) then raise exception 'Accès réservé à l''équipe d''accueil de cet événement'; end if;
  return (select jsonb_build_object(
      'inscrits',  coalesce(sum(personnes) filter (where statut <> 'annule'), 0),
      'presents',  coalesce(sum(personnes) filter (where arrivee_le is not null and statut <> 'annule'), 0),
      'billets',   count(*) filter (where statut <> 'annule'),
      'pointes',   count(*) filter (where arrivee_le is not null and statut <> 'annule'))
    from public.participations where evenement_id = p_evenement);
end $$;
revoke all on function public.pointage_resume(uuid) from public;
grant execute on function public.pointage_resume(uuid) to authenticated;
