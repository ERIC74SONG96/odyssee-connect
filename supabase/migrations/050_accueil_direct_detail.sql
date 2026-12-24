-- 050 · Accueil en direct : refus, agent de chaque entrée, compteur par agent
--
-- Revue « 100 défauts » n°2, points 24, 25 et 30 : la tablette du responsable voit
--   - les refus récents (billet invalide, déjà entré, bloqué, autre événement…), avec l'heure ;
--   - quel membre de l'équipe a fait entrer chaque personne ;
--   - combien d'entrées chaque membre de l'équipe a validées.
-- Même signature, mêmes droits (owner, admin, lecteur de l'événement) que 046 : on ne fait
-- qu'ajouter des clés à la réponse. Les adresses montrées sont celles des membres de l'équipe,
-- déjà visibles par ces rôles dans l'onglet Équipe.

create index if not exists pointages_ev_date_idx on public.pointages (evenement_id, created_at desc);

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
                                  'personnes', p.personnes, 'arrivee_le', p.arrivee_le,
                                  'agent', (select u.email from public.pointages pt join auth.users u on u.id = pt.agent
                                             where pt.participation_id = p.id and pt.resultat in ('accepte', 'entree_manuelle')
                                             order by pt.created_at desc limit 1)) a
          from public.participations p
         where p.evenement_id = p_evenement and p.arrivee_le is not null and p.statut <> 'annule'
           and p.arrivee_le > v_depuis
         order by p.arrivee_le desc limit 30) x), '[]'::jsonb),
    'refus', coalesce((select jsonb_agg(r order by (r ->> 'le')::timestamptz desc) from (
        select jsonb_build_object('id', pt.id, 'le', pt.created_at, 'resultat', pt.resultat,
                                  'prenom', p.prenom, 'nom', p.nom, 'reference', p.reference, 'agent', u.email) r
          from public.pointages pt
          left join public.participations p on p.id = pt.participation_id
          left join auth.users u on u.id = pt.agent
         where pt.evenement_id = p_evenement and pt.created_at > v_depuis
           and pt.resultat not in ('accepte', 'entree_manuelle', 'entree_annulee')
         order by pt.created_at desc limit 20) y), '[]'::jsonb),
    'agents', coalesce((select jsonb_agg(jsonb_build_object('agent', coalesce(u.email, '(compte supprimé)'), 'entrees', z.n, 'refus', z.k) order by z.n desc) from (
        select pt.agent, count(*) filter (where pt.resultat in ('accepte', 'entree_manuelle')) n,
               count(*) filter (where pt.resultat not in ('accepte', 'entree_manuelle', 'entree_annulee')) k
          from public.pointages pt
         where pt.evenement_id = p_evenement and pt.created_at > v_maintenant - interval '24 hours'
         group by pt.agent) z left join auth.users u on u.id = z.agent), '[]'::jsonb));
end $$;
revoke all on function public.accueil_direct(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.accueil_direct(uuid, timestamptz) to authenticated;
