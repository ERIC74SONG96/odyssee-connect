-- =====================================================================
-- 029 · Onglet « Équipe » dans l'espace organisateur d'un événement
-- =====================================================================
-- Le responsable (owner) et les administrateurs (admin) de l'organisation,
-- ainsi que l'équipe Odyssée, voient qui fait partie de l'équipe de
-- l'événement (e-mail et rôle) et les invitations en attente (rôle, date
-- d'expiration ; jamais l'adresse réservée ni le jeton).
-- Lecture seule : ajouter ou retirer quelqu'un reste réservé au super-admin
-- avec double authentification (027). Consultation journalisée.
-- Non destructif, relançable.
-- =====================================================================
create or replace function public.org_equipe(p_evenement uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, auth as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_org uuid; v_res jsonb;
begin
  select organisation_id into v_org from public.evenements where id = p_evenement;
  if v_org is null then raise exception 'Événement sans organisation : aucune équipe à afficher'; end if;
  v_res := jsonb_build_object(
    'organisation', (select nom from public.organisations where id = v_org),
    'membres', coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'role', m.role, 'moi', m.user_id = auth.uid())
                 order by array_position(array['owner','admin','scanner','lecteur'], m.role), u.email)
               from public.membres_organisation m join auth.users u on u.id = m.user_id where m.organisation_id = v_org), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('role', i.role, 'expire_le', i.expire_le, 'reservee', i.email is not null) order by i.created_at desc)
               from public.invitations_equipe i where i.organisation_id = v_org and i.utilisee_le is null and i.annulee_le is null and i.expire_le > now()), '[]'::jsonb));
  perform public._odyris_log('organisateur_voir_equipe', p_evenement::text, jsonb_build_object('role', v_role));
  return v_res;
end $$;
revoke all on function public.org_equipe(uuid) from public, anon, authenticated;
grant execute on function public.org_equipe(uuid) to authenticated;
