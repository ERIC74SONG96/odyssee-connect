-- =====================================================================
-- 032 · Lien de visio réservé au responsable et aux administrateurs
-- =====================================================================
-- Revue en 10 zones (19/12, zone 6) : le rôle « lecteur » (consultation des
-- inscrits) recevait aussi le lien privé Zoom / Meet via org_visio. Le lien
-- n'est utile qu'à ceux qui le gèrent (owner / admin, équipe Odyssée) ; les
-- participants l'obtiennent par lien_visio_participant avec leur billet.
-- Le lecteur garde l'information « en ligne » et l'heure, sans le lien.
-- Non destructif, relançable.
-- =====================================================================
create or replace function public.org_visio(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
begin
  return (select jsonb_build_object('en_ligne', e.en_ligne,
                                    'lien_visio', case when v_role in ('owner','admin','staff') then e.lien_visio end,
                                    'lien_masque', v_role not in ('owner','admin','staff') and e.lien_visio is not null,
                                    'heure_debut', e.heure_debut)
            from public.evenements e where e.id = p_evenement);
end $$;
revoke all on function public.org_visio(uuid) from public, anon, authenticated;
grant execute on function public.org_visio(uuid) to authenticated;
