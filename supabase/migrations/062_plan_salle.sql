-- 062 · Plan de salle d'un événement (tables, chaises, placement des inscrits)
--
-- Un plan par événement, réservé à l'organisation : responsable et administrateur écrivent,
-- le lecteur consulte. Le compte « accueil » et le public n'y ont pas accès.
-- Le plan ne recopie ni nom, ni téléphone, ni e-mail des inscrits : seulement la référence de
-- l'inscription, la table et la chaise. Les noms viennent toujours de org_inscrits.
-- Il est supprimé avec l'événement. Aucune table ni fonction existante n'est modifiée.

create table if not exists public.plans_salle (
  evenement_id uuid primary key references public.evenements (id) on delete cascade,
  plan         jsonb not null check (jsonb_typeof(plan) = 'object'),
  version      integer not null default 1 check (version > 0),
  modifie_le   timestamptz not null default now(),
  modifie_par  uuid references auth.users (id) on delete set null
);
alter table public.plans_salle enable row level security;
revoke all on table public.plans_salle from public, anon, authenticated;

create or replace function public.org_plan_salle(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin', 'lecteur']);
begin
  return jsonb_build_object('role', v_role) || coalesce(
    (select jsonb_build_object('plan', s.plan, 'version', s.version, 'modifie_le', s.modifie_le)
       from public.plans_salle s where s.evenement_id = p_evenement),
    jsonb_build_object('plan', null, 'version', 0, 'modifie_le', null));
end $$;
revoke all on function public.org_plan_salle(uuid) from public, anon, authenticated;
grant execute on function public.org_plan_salle(uuid) to authenticated;

-- p_version = version lue par l'appareil (0 : aucun plan). Si quelqu'un a enregistré entre-temps,
-- rien n'est écrasé : la réponse porte « conflit » et le plan actuel.
create or replace function public.org_enregistrer_plan_salle(p_evenement uuid, p_plan jsonb, p_version integer)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        v_version integer; v_actuel public.plans_salle;
begin
  if p_plan is null or jsonb_typeof(p_plan) <> 'object' then raise exception 'Plan invalide'; end if;
  if octet_length(p_plan::text) > 400000 then raise exception 'Ce plan est trop grand'; end if;
  if coalesce(p_version, 0) = 0 then
    insert into public.plans_salle (evenement_id, plan, modifie_par) values (p_evenement, p_plan, auth.uid())
      on conflict (evenement_id) do nothing returning version into v_version;
  else
    update public.plans_salle set plan = p_plan, version = version + 1, modifie_le = now(), modifie_par = auth.uid()
     where evenement_id = p_evenement and version = p_version returning version into v_version;
  end if;
  if v_version is not null then return jsonb_build_object('conflit', false, 'version', v_version); end if;
  select * into v_actuel from public.plans_salle where evenement_id = p_evenement;
  return jsonb_build_object('conflit', true, 'version', coalesce(v_actuel.version, 0), 'plan', v_actuel.plan);
end $$;
revoke all on function public.org_enregistrer_plan_salle(uuid, jsonb, integer) from public, anon, authenticated;
grant execute on function public.org_enregistrer_plan_salle(uuid, jsonb, integer) to authenticated;
