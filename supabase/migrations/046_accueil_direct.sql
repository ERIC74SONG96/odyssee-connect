-- =====================================================================
-- 046 · Accueil en direct (tablette ou ordinateur à côté de l'entrée)
-- =====================================================================
-- Demande de Gédéon (23/12/2026) : pendant que l'accueil scanne au téléphone,
-- le responsable voit sur une tablette ou un ordinateur (Odyris, espace
-- organisateur) les compteurs et les arrivées se mettre à jour toutes les
-- 2 secondes.
--
-- accueil_direct(p_evenement, p_depuis) : une seule lecture légère, faite pour
-- être appelée souvent :
--   - compteurs (mêmes règles que pointage_resume : annulés exclus) ;
--   - arrivées après p_depuis (30 au plus, la plus récente d'abord) : référence,
--     prénom, nom, nombre de personnes, heure. Ni téléphone ni e-mail.
--   - « curseur » : à renvoyer comme p_depuis à l'appel suivant. Il recule de
--     15 secondes sur l'heure du serveur : une arrivée enregistrée pendant la
--     lecture (heure de début de sa transaction) n'est jamais perdue ; le client
--     ignore les références déjà affichées.
-- Réservée au responsable, à l'administrateur et au lecteur de l'événement, et à
-- l'équipe de L'Odyssée (qui voient déjà la liste des inscrits) ; pas au scanner.
-- Pas d'écriture au journal : appelée toutes les 2 secondes, elle le noierait ;
-- elle ne rend que les noms de personnes déjà visibles par ces rôles.
-- Non destructif, relançable.
-- =====================================================================

create index if not exists participations_arrivees_idx
  on public.participations (evenement_id, arrivee_le desc) where arrivee_le is not null;

create or replace function public.accueil_direct(p_evenement uuid, p_depuis timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin', 'lecteur']);
        v_maintenant timestamptz := clock_timestamp();
        v_depuis timestamptz := greatest(coalesce(p_depuis, v_maintenant - interval '24 hours'), v_maintenant - interval '24 hours');
begin
  return jsonb_build_object(
    'curseur', v_maintenant - interval '15 seconds',
    'compteurs', (select jsonb_build_object(
        'inscrits', coalesce(sum(personnes) filter (where statut <> 'annule'), 0),
        'presents', coalesce(sum(personnes) filter (where arrivee_le is not null and statut <> 'annule'), 0),
        'billets',  count(*) filter (where statut <> 'annule'),
        'pointes',  count(*) filter (where arrivee_le is not null and statut <> 'annule'))
      from public.participations where evenement_id = p_evenement),
    'arrivees', coalesce((select jsonb_agg(a order by (a ->> 'arrivee_le')::timestamptz desc) from (
        select jsonb_build_object('reference', p.reference, 'prenom', p.prenom, 'nom', p.nom,
                                  'personnes', p.personnes, 'arrivee_le', p.arrivee_le) a
          from public.participations p
         where p.evenement_id = p_evenement and p.arrivee_le is not null and p.statut <> 'annule'
           and p.arrivee_le > v_depuis
         order by p.arrivee_le desc limit 30) x), '[]'::jsonb));
end $$;
revoke all on function public.accueil_direct(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.accueil_direct(uuid, timestamptz) to authenticated;
