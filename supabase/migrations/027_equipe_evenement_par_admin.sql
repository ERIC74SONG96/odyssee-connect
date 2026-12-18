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

-- Garde de la fonction serveur : super-admin AVEC double authentification récente
-- (aal2 et second facteur présenté il y a moins de 15 minutes, comme Odyris).
-- Appelée avec le jeton de l'appelant AVANT toute création de compte ou de rôle.
create or replace function public.equipe_autoriser_acces()
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);
  return true;
end $$;
revoke all on function public.equipe_autoriser_acces() from public, anon, authenticated;
grant execute on function public.equipe_autoriser_acces() to authenticated;

-- Une organisation garde toujours au moins un responsable (owner), quel que soit le chemin
-- (retrait par le super-admin, changement de rôle par la fonction serveur, Odyris…).
-- La ligne de l'organisation est verrouillée avant le comptage : deux retraits simultanés
-- des deux derniers responsables sont sérialisés et le second est refusé.
-- Suppression de l'organisation elle-même (cascade) : autorisée.
create or replace function public._garder_un_responsable() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role <> 'owner' or (tg_op = 'UPDATE' and new.role = 'owner' and new.organisation_id = old.organisation_id) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  perform 1 from public.organisations where id = old.organisation_id for update;
  if not found then return case when tg_op = 'DELETE' then old else new end; end if;   -- organisation supprimée
  if not exists (select 1 from public.membres_organisation
                  where organisation_id = old.organisation_id and role = 'owner' and user_id <> old.user_id) then
    raise exception 'Impossible de retirer le dernier responsable : nommez-en un autre d''abord';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public._garder_un_responsable() from public, anon, authenticated;
drop trigger if exists garder_un_responsable on public.membres_organisation;
create trigger garder_un_responsable before update or delete on public.membres_organisation
  for each row execute function public._garder_un_responsable();

-- Équipe d'un événement (= de son organisation), pour le super-admin.
create or replace function public.equipe_evenement(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare v_org uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  select organisation_id into v_org from public.evenements where id = p_evenement;
  return jsonb_build_object('organisation', (select jsonb_build_object('id', o.id, 'slug', o.slug, 'nom', o.nom) from public.organisations o where o.id = v_org),
    'membres', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role) order by m.role, u.email)
               from public.membres_organisation m join auth.users u on u.id = m.user_id where m.organisation_id = v_org), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'role', i.role, 'email', i.email, 'expire_le', i.expire_le) order by i.created_at desc)
               from public.invitations_equipe i where i.organisation_id = v_org and i.utilisee_le is null and i.annulee_le is null and i.expire_le > now()), '[]'::jsonb));
end $$;
revoke all on function public.equipe_evenement(uuid) from public, anon, authenticated;
grant execute on function public.equipe_evenement(uuid) to authenticated;

-- Retirer une personne de l'équipe d'un événement (son compte n'est pas supprimé).
create or replace function public.retirer_equipe_evenement(p_evenement uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);          -- modifier une équipe : MFA récente
  select organisation_id into v_org from public.evenements where id = p_evenement;
  if v_org is null then raise exception 'Événement sans organisation'; end if;
  -- Le dernier responsable (owner) est protégé par le déclencheur _garder_un_responsable (ci-dessous).
  delete from public.membres_organisation where organisation_id = v_org and user_id = p_user;
  perform public._odyris_log('equipe_retirer', p_evenement::text, jsonb_build_object('organisation', v_org, 'user', p_user));
end $$;
revoke all on function public.retirer_equipe_evenement(uuid, uuid) from public, anon, authenticated;
grant execute on function public.retirer_equipe_evenement(uuid, uuid) to authenticated;

-- =====================================================================
-- Invitation par lien (WhatsApp, e-mail…) : la personne crée elle-même son compte
-- =====================================================================
-- Le super-admin crée un lien d'invitation pour un événement et un rôle. La
-- personne ouvre le lien, crée son compte (e-mail + mot de passe), confirme son
-- adresse via l'e-mail de Supabase, et le rôle lui est attribué. Si elle a déjà
-- un compte, elle se connecte simplement.
-- Le lien porte un jeton aléatoire de 64 caractères : seule son empreinte est
-- gardée. Il est à usage unique, expire (7 jours par défaut) et peut être
-- annulé. Il peut être réservé à une adresse précise. Le rôle n'est accordé
-- qu'à un compte dont l'adresse e-mail est confirmée.
create table if not exists public.invitations_equipe (
  id              uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  evenement_id    uuid references public.evenements(id) on delete set null,
  role            text not null check (role in ('owner','admin','scanner','lecteur')),
  jeton_hash      text not null unique,
  email           text check (email is null or email = lower(email)),
  cree_par        uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  expire_le       timestamptz not null,
  utilisee_par    uuid references auth.users(id) on delete set null,
  utilisee_le     timestamptz,
  annulee_le      timestamptz
);
alter table public.invitations_equipe enable row level security;   -- aucune politique : accès par fonctions seulement
revoke all on public.invitations_equipe from anon, authenticated;

create or replace function public.creer_invitation_equipe(p_evenement uuid, p_role text, p_email text default null, p_jours integer default 7)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid; v_jeton text; v_email text := nullif(lower(btrim(coalesce(p_email, ''))), ''); v_exp timestamptz; v_id uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);
  if p_role not in ('owner','admin','scanner','lecteur') then raise exception 'Rôle invalide'; end if;
  if v_email is not null and (v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254) then raise exception 'Adresse e-mail invalide'; end if;
  if coalesce(p_jours, 7) not between 1 and 30 then raise exception 'Durée de validité : 1 à 30 jours'; end if;
  select e.organisation_id into v_org from public.evenements e join public.organisations o on o.id = e.organisation_id and o.statut = 'active' where e.id = p_evenement;
  if v_org is null then raise exception 'Événement sans organisation active'; end if;
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_exp := now() + make_interval(days => coalesce(p_jours, 7));
  insert into public.invitations_equipe (organisation_id, evenement_id, role, jeton_hash, email, cree_par, expire_le)
  values (v_org, p_evenement, p_role, public._empreinte(v_jeton), v_email, auth.uid(), v_exp) returning id into v_id;
  perform public._odyris_log('equipe_creer_invitation', v_id::text, jsonb_build_object('evenement', p_evenement, 'role', p_role, 'email_reserve', v_email is not null));
  return jsonb_build_object('id', v_id, 'jeton', v_jeton, 'expire_le', v_exp);
end $$;
revoke all on function public.creer_invitation_equipe(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.creer_invitation_equipe(uuid, text, text, integer) to authenticated;

create or replace function public.annuler_invitation_equipe(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);
  update public.invitations_equipe set annulee_le = now() where id = p_id and utilisee_le is null and annulee_le is null;
  if not found then raise exception 'Invitation introuvable, déjà utilisée ou annulée'; end if;
  perform public._odyris_log('equipe_annuler_invitation', p_id::text, '{}'::jsonb);
end $$;
revoke all on function public.annuler_invitation_equipe(uuid) from public, anon, authenticated;
grant execute on function public.annuler_invitation_equipe(uuid) to authenticated;

-- Aperçu public d'une invitation (avant de créer son compte) : jamais l'adresse réservée.
create or replace function public.apercu_invitation_equipe(p_jeton text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.invitations_equipe;
begin
  if coalesce(p_jeton, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('valide', false, 'raison', 'invalide'); end if;
  select * into v from public.invitations_equipe where jeton_hash = public._empreinte(p_jeton);
  if v.id is null then return jsonb_build_object('valide', false, 'raison', 'invalide'); end if;
  if v.annulee_le is not null then return jsonb_build_object('valide', false, 'raison', 'annulee'); end if;
  if v.utilisee_le is not null then return jsonb_build_object('valide', false, 'raison', 'utilisee'); end if;
  if v.expire_le <= now() then return jsonb_build_object('valide', false, 'raison', 'expiree'); end if;
  return jsonb_build_object('valide', true, 'role', v.role, 'expire_le', v.expire_le, 'email_reserve', v.email is not null,
    'organisation', (select nom from public.organisations where id = v.organisation_id),
    'evenement', (select jsonb_build_object('titre', e.titre, 'slug', e.slug) from public.evenements e where e.id = v.evenement_id));
end $$;
revoke all on function public.apercu_invitation_equipe(text) from public;
grant execute on function public.apercu_invitation_equipe(text) to anon, authenticated;

-- Accepter : compte connecté, adresse e-mail CONFIRMÉE, invitation valide (et adresse
-- identique si l'invitation est réservée). Un responsable (owner) n'est jamais rétrogradé.
create or replace function public.accepter_invitation_equipe(p_jeton text)
returns jsonb language plpgsql volatile security definer set search_path = public, auth as $$
declare v public.invitations_equipe; v_email text; v_conf timestamptz; v_role_actuel text; v_role text;
begin
  if auth.uid() is null then raise exception 'Connectez-vous pour accepter l''invitation'; end if;
  if coalesce(p_jeton, '') !~ '^[0-9a-f]{64}$' then raise exception 'Invitation invalide'; end if;
  select * into v from public.invitations_equipe where jeton_hash = public._empreinte(p_jeton) for update;
  if v.id is null or v.annulee_le is not null then raise exception 'Invitation invalide ou annulée'; end if;
  if v.utilisee_le is not null then
    if v.utilisee_par = auth.uid() then   -- même personne qui rouvre le lien : sans effet
      return jsonb_build_object('role', v.role, 'organisation', (select nom from public.organisations where id = v.organisation_id),
        'slug', (select slug from public.evenements where id = v.evenement_id));
    end if;
    raise exception 'Cette invitation a déjà été utilisée';
  end if;
  if v.expire_le <= now() then raise exception 'Cette invitation a expiré : demandez un nouveau lien'; end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_conf from auth.users u where u.id = auth.uid();
  if v_conf is null then raise exception 'Confirmez d''abord votre adresse e-mail (lien reçu par e-mail)'; end if;
  if v.email is not null and v.email <> v_email then raise exception 'Cette invitation est réservée à une autre adresse e-mail'; end if;
  select role into v_role_actuel from public.membres_organisation where organisation_id = v.organisation_id and user_id = auth.uid();
  v_role := case when v_role_actuel = 'owner' then 'owner' else v.role end;
  insert into public.membres_organisation (organisation_id, user_id, role) values (v.organisation_id, auth.uid(), v_role)
    on conflict (organisation_id, user_id) do update set role = excluded.role;
  update public.invitations_equipe set utilisee_par = auth.uid(), utilisee_le = now() where id = v.id;
  perform public._odyris_log('equipe_accepter_invitation', v.id::text, jsonb_build_object('organisation', v.organisation_id, 'role', v_role));
  return jsonb_build_object('role', v_role, 'organisation', (select nom from public.organisations where id = v.organisation_id),
    'slug', (select slug from public.evenements where id = v.evenement_id));
end $$;
revoke all on function public.accepter_invitation_equipe(text) from public, anon, authenticated;
grant execute on function public.accepter_invitation_equipe(text) to authenticated;
