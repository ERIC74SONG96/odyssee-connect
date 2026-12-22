-- 039 · Retrait des dossards : une seule remise par dossard, traçable
-- Avant : deux agents pouvaient « remettre » le même dossard en même temps, sans erreur ni trace de qui l'a remis.
-- Après : verrou de la ligne, refus d'une seconde remise, agent et heure enregistrés, journal des remises et annulations.
-- L'annulation d'un retrait (correction d'erreur) exige la double authentification récente (comme les autres actions sensibles, 037).

alter table public.inscriptions add column if not exists retire_par uuid;

create table if not exists public.journal_retraits (
  id bigint generated always as identity primary key,
  inscription_id uuid not null references public.inscriptions(id) on delete cascade,
  action text not null check (action in ('remis', 'annule')),
  par uuid,
  fait_at timestamptz not null default now()
);
create index if not exists journal_retraits_inscription on public.journal_retraits (inscription_id);
alter table public.journal_retraits enable row level security;
revoke all on table public.journal_retraits from public, anon, authenticated;

create or replace function public.marquer_retrait(p_id uuid, p_retire boolean)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v public.inscriptions%rowtype;
begin
  perform public._exiger_staff();                       -- un non-membre de l'équipe est refusé avant tout
  if p_retire is null then raise exception 'Action de retrait invalide'; end if;   -- ni remise ni annulation implicite
  if not p_retire then perform public._exiger_staff_mfa(); end if;                 -- annulation : double authentification récente
  select * into v from public.inscriptions where id = p_id for update;
  if not found or v.statut <> 'paye' then raise exception 'Le dossard n''est remis qu''après paiement validé'; end if;
  if p_retire then
    if v.retire then
      raise exception 'Dossard déjà remis le % à %', to_char(v.retire_at at time zone 'Africa/Douala', 'DD/MM'), to_char(v.retire_at at time zone 'Africa/Douala', 'HH24:MI');
    end if;
    update public.inscriptions set retire = true, retire_at = now(), retire_par = auth.uid() where id = p_id;
    insert into public.journal_retraits (inscription_id, action, par) values (p_id, 'remis', auth.uid());
  else
    if not v.retire then raise exception 'Ce dossard n''a pas été remis'; end if;
    update public.inscriptions set retire = false, retire_at = null, retire_par = null where id = p_id;
    insert into public.journal_retraits (inscription_id, action, par) values (p_id, 'annule', auth.uid());
  end if;
end $$;
revoke all on function public.marquer_retrait(uuid, boolean) from public, anon;
grant execute on function public.marquer_retrait(uuid, boolean) to authenticated;
