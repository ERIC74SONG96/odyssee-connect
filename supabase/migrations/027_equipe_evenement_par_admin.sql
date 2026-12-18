-- =====================================================================
-- 027 · Le super-admin donne un accès d'équipe à un événement
-- =====================================================================
-- Besoin : depuis sa console, le super-admin saisit l'e-mail et le mot de
-- passe d'une personne et la nomme responsable / administrateur / accueil /
-- lecteur d'un événement, sans passer par une invitation par e-mail.
-- Les droits d'équipe portent sur l'organisation de l'événement
-- (membres_organisation, 020).
-- La création du compte (e-mail + mot de passe) se fait dans la fonction
-- serveur supabase/functions/organisation-creer-acces (clé de service, jamais
-- dans l'appli). Ici : deux fonctions SQL réservées au super-admin pour lister
-- et retirer l'équipe, et une fonction interne pour la fonction serveur.
-- Non destructif, relançable.
-- =====================================================================

-- Interne (fonction serveur uniquement) : identifiant d'un compte par e-mail.
create or replace function public._id_utilisateur_par_email(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
$$;
revoke all on function public._id_utilisateur_par_email(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public._id_utilisateur_par_email(text) to service_role';
  end if;
end $$;

-- Équipe d'un événement (= de son organisation), pour le super-admin.
create or replace function public.equipe_evenement(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare v_org uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  select organisation_id into v_org from public.evenements where id = p_evenement;
  return jsonb_build_object('organisation', (select jsonb_build_object('id', o.id, 'slug', o.slug, 'nom', o.nom) from public.organisations o where o.id = v_org),
    'membres', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role) order by m.role, u.email)
               from public.membres_organisation m join auth.users u on u.id = m.user_id where m.organisation_id = v_org), '[]'::jsonb));
end $$;
revoke all on function public.equipe_evenement(uuid) from public, anon, authenticated;
grant execute on function public.equipe_evenement(uuid) to authenticated;

-- Retirer une personne de l'équipe d'un événement (son compte n'est pas supprimé).
create or replace function public.retirer_equipe_evenement(p_evenement uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  select organisation_id into v_org from public.evenements where id = p_evenement;
  if v_org is null then raise exception 'Événement sans organisation'; end if;
  delete from public.membres_organisation where organisation_id = v_org and user_id = p_user;
  perform public._odyris_log('equipe_retirer', p_evenement::text, jsonb_build_object('organisation', v_org, 'user', p_user));
end $$;
revoke all on function public.retirer_equipe_evenement(uuid, uuid) from public, anon, authenticated;
grant execute on function public.retirer_equipe_evenement(uuid, uuid) to authenticated;
