-- =====================================================================
-- 034 · Tableau de bord organisateur : statistiques agrégées
-- =====================================================================
-- Courbe des inscriptions par jour, arrivées par heure le jour J,
-- consentements tracés. Uniquement des CHIFFRES : aucune donnée personnelle
-- ne sort de cette fonction (c'est ce qui permet d'en faire un rapport
-- pour les partenaires et sponsors).
-- Mêmes rôles que org_tableau (owner, admin, lecteur ; staff Odyssée).
-- Nouvelle fonction, non destructive, relançable.
-- =====================================================================
create or replace function public.org_statistiques(p_evenement uuid, p_fuseau text default 'Europe/Brussels')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
        v_tz text := coalesce(nullif(btrim(coalesce(p_fuseau, '')), ''), 'Europe/Brussels');
begin
  -- Fuseau horaire : seulement un nom connu de PostgreSQL (sinon Bruxelles).
  if char_length(v_tz) > 64 or not exists (select 1 from pg_timezone_names where name = v_tz) then
    v_tz := 'Europe/Brussels';
  end if;
  return jsonb_build_object(
    'role', v_role,
    'fuseau', v_tz,
    -- 90 derniers jours d'inscriptions (non annulées), jour local.
    'par_jour', coalesce((
      select jsonb_agg(jsonb_build_object('jour', j.jour, 'inscriptions', j.n, 'personnes', j.pers) order by j.jour)
        from (select (p.created_at at time zone v_tz)::date as jour, count(*) as n, coalesce(sum(p.personnes), 0) as pers
                from public.participations p
               where p.evenement_id = p_evenement and p.statut <> 'annule'
                 and p.created_at > now() - interval '90 days'
               group by 1) j), '[]'::jsonb),
    -- Arrivées (pointages) par jour et heure locale.
    'arrivees_par_heure', coalesce((
      select jsonb_agg(jsonb_build_object('jour', h.jour, 'heure', h.heure, 'personnes', h.pers) order by h.jour, h.heure)
        from (select (p.arrivee_le at time zone v_tz)::date as jour,
                     extract(hour from p.arrivee_le at time zone v_tz)::int as heure,
                     coalesce(sum(p.personnes), 0) as pers
                from public.participations p
               where p.evenement_id = p_evenement and p.statut <> 'annule' and p.arrivee_le is not null
               group by 1, 2) h), '[]'::jsonb),
    'totaux', (select jsonb_build_object(
        'inscriptions',  count(*) filter (where p.statut <> 'annule'),
        'personnes',     coalesce(sum(p.personnes) filter (where p.statut <> 'annule'), 0),
        'presents',      coalesce(sum(p.personnes) filter (where p.statut <> 'annule' and p.arrivee_le is not null), 0),
        'annulees',      count(*) filter (where p.statut = 'annule'),
        'avec_email',    count(*) filter (where p.statut <> 'annule' and coalesce(p.email, '') <> ''),
        'consentements', count(*) filter (where p.statut <> 'annule' and p.consentement_le is not null),
        'premiere',      min(p.created_at) filter (where p.statut <> 'annule'),
        'derniere',      max(p.created_at) filter (where p.statut <> 'annule'))
      from public.participations p where p.evenement_id = p_evenement)
  );
end $$;
revoke all on function public.org_statistiques(uuid, text) from public, anon, authenticated;
grant execute on function public.org_statistiques(uuid, text) to authenticated;
