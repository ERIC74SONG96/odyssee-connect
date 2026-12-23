-- =====================================================================
-- 041 · Odyris par organisation
-- =====================================================================
-- Chaque organisation cliente (CMCI, une école, un club…) a son Odyris :
-- même adresse (odyris.odyssee-env.com), mais une fois connectée elle ne voit
-- QUE ses propres données, à ses couleurs.
--
-- Qui entre : le responsable (owner) et les administrateurs (admin) de
-- l'organisation, et le super-admin de L'Odyssée. L'organisation est toujours
-- passée en paramètre ET revérifiée en base : jamais une donnée d'une autre
-- organisation, quel que soit ce qu'envoie le navigateur.
--
-- Modules :
--   - tableau de bord de l'organisation (tous ses événements) ;
--   - fiche par personne (regroupée par numéro de téléphone, sur les seuls
--     événements de l'organisation) ;
--   - équipe : le responsable gère lui-même son équipe (inviter, changer un
--     rôle, retirer), sous double authentification récente ; un administrateur
--     ne gère que l'accueil (scanner) et les lecteurs ;
--   - journal des actions de l'organisation.
--
-- Le journal Odyris reçoit une colonne organisation_id, remplie
-- automatiquement (déclencheur) à partir de l'événement, de l'invitation ou de
-- l'organisation visés par l'action. Les anciennes lignes sont rattachées une fois.
--
-- Non destructif, relançable.
-- =====================================================================

-- ---------- 1. Journal par organisation -------------------------------
alter table public.odyris_journal
  add column if not exists organisation_id uuid references public.organisations(id) on delete set null;
create index if not exists odyris_journal_org_idx on public.odyris_journal (organisation_id, at desc)
  where organisation_id is not null;

-- Déduit l'organisation concernée par une ligne du journal (null si aucune).
create or replace function public._odyris_org_de_ligne(p_cible text, p_details jsonb) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid; u text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
        k text;
begin
  -- La cible réelle (relations en base) prime sur les détails : un détail « organisation »
  -- erroné ne peut pas rattacher l'action d'un client au journal d'un autre.
  -- 1. Cible : événement, invitation, organisation, activité
  if p_cible ~ u then
    select organisation_id into v from public.evenements where id = p_cible::uuid;            if v is not null then return v; end if;
    select organisation_id into v from public.invitations_equipe where id = p_cible::uuid;    if v is not null then return v; end if;
    select id into v from public.organisations where id = p_cible::uuid;                      if v is not null then return v; end if;
    select e.organisation_id into v from public.activites a join public.evenements e on e.id = a.evenement_id where a.id = p_cible::uuid;
    if v is not null then return v; end if;
  end if;
  -- 2. Cible : référence d'une participation à un événement d'organisation
  if p_cible is not null and char_length(p_cible) <= 40 then
    select e.organisation_id into v from public.participations p join public.evenements e on e.id = p.evenement_id
     where p.reference = upper(btrim(p_cible));
    if v is not null then return v; end if;
  end if;
  -- 3. À défaut : événement puis organisation indiqués dans les détails
  k := p_details ->> 'evenement';
  if k ~ u then select organisation_id into v from public.evenements where id = k::uuid; if v is not null then return v; end if; end if;
  k := p_details ->> 'organisation';
  if k ~ u then select id into v from public.organisations where id = k::uuid; if v is not null then return v; end if; end if;
  return null;
end $$;
revoke all on function public._odyris_org_de_ligne(text, jsonb) from public, anon, authenticated;

create or replace function public._odyris_journal_org() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.organisation_id is null then new.organisation_id := public._odyris_org_de_ligne(new.cible, new.details); end if;
  -- Un membre d'organisation n'est pas dans « staff » : on garde au moins son e-mail.
  if new.acteur_nom is null and new.acteur is not null then
    select u.email into new.acteur_nom from auth.users u where u.id = new.acteur;
  end if;
  return new;
end $$;
revoke all on function public._odyris_journal_org() from public, anon, authenticated;
drop trigger if exists odyris_journal_org on public.odyris_journal;
create trigger odyris_journal_org before insert on public.odyris_journal
  for each row execute function public._odyris_journal_org();

-- Rattachement unique des lignes existantes (relance sans effet : seules les lignes sans organisation).
update public.odyris_journal j set organisation_id = public._odyris_org_de_ligne(j.cible, j.details)
 where j.organisation_id is null and public._odyris_org_de_ligne(j.cible, j.details) is not null;

-- Les écrans d'une organisation lisent ses participations par événement.
create index if not exists participations_evenement_idx on public.participations (evenement_id, created_at desc);

-- ---------- 2. Droits ----------------------------------------------------
-- Rôle de l'utilisateur connecté dans l'organisation, pour Odyris :
-- 'staff' (super-admin de L'Odyssée), 'owner', 'admin', sinon null.
-- Une organisation suspendue n'est plus accessible qu'au super-admin.
create or replace function public._odyris_role_org(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null or p_org is null then null
    when public.est_super_admin() then (select 'staff' from public.organisations where id = p_org)
    else (select m.role from public.membres_organisation m
            join public.organisations o on o.id = m.organisation_id and o.statut = 'active'
           where m.organisation_id = p_org and m.user_id = auth.uid() and m.role in ('owner','admin'))
  end;
$$;
revoke all on function public._odyris_role_org(uuid) from public, anon, authenticated;

create or replace function public._odyris_exiger_org(p_org uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text := public._odyris_role_org(p_org);
begin
  if v is null then raise exception 'Accès réservé aux responsables de cette organisation'; end if;
  return v;
end $$;
revoke all on function public._odyris_exiger_org(uuid) from public, anon, authenticated;

-- ---------- 3. Contexte : mes organisations, et leurs couleurs ----------
create or replace function public.odyris_org_contexte()
returns jsonb language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object(
    'email', (select email from auth.users where id = auth.uid()),
    'super_admin', public.est_super_admin(),
    'aal', public._odyris_aal(),
    'organisations', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'nom', o.nom, 'type', o.type,
               'logo_url', o.logo_url, 'couleur', o.couleur, 'couleur_accent', o.couleur_accent, 'statut', o.statut,
               'role', case when public.est_super_admin() then 'staff' else m.role end) order by o.nom)
        from public.organisations o
        left join public.membres_organisation m on m.organisation_id = o.id and m.user_id = auth.uid()
       where auth.uid() is not null
         and (public.est_super_admin() or (o.statut = 'active' and m.role in ('owner','admin')))), '[]'::jsonb))
  where auth.uid() is not null;
$$;
revoke all on function public.odyris_org_contexte() from public, anon, authenticated;
grant execute on function public.odyris_org_contexte() to authenticated;

-- ---------- 4. Tableau de bord de l'organisation -------------------------
create or replace function public.odyris_org_tableau(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org);
begin
  return jsonb_build_object(
    'role', v_role,
    'organisation', (select jsonb_build_object('id', o.id, 'nom', o.nom, 'slug', o.slug, 'statut', o.statut) from public.organisations o where o.id = p_org),
    'totaux', (select jsonb_build_object(
        'evenements', (select count(*) from public.evenements e where e.organisation_id = p_org),
        'inscrits',   count(*) filter (where p.statut <> 'annule'),
        'presents',   count(*) filter (where p.statut = 'present' or p.arrivee_le is not null),
        'annules',    count(*) filter (where p.statut = 'annule'),
        'personnes',  count(distinct public._chiffres(p.telephone)) filter (where p.statut <> 'annule'),
        'equipe',     (select count(*) from public.membres_organisation m where m.organisation_id = p_org))
      from public.participations p join public.evenements e on e.id = p.evenement_id
     where e.organisation_id = p_org),
    'evenements', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'slug', e.slug, 'titre', e.titre, 'date_debut', e.date_debut,
               'date_texte', e.date_texte, 'lieu', e.lieu, 'publie', e.publie,
               'inscrits', (select count(*) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'),
               'presents', (select count(*) from public.participations p where p.evenement_id = e.id and (p.statut = 'present' or p.arrivee_le is not null)),
               'activites', (select count(*) from public.activites a where a.evenement_id = e.id))
             order by e.date_debut desc nulls last, e.created_at desc)
        from public.evenements e where e.organisation_id = p_org), '[]'::jsonb));
end $$;
revoke all on function public.odyris_org_tableau(uuid) from public, anon, authenticated;
grant execute on function public.odyris_org_tableau(uuid) to authenticated;

-- ---------- 5. Personnes (une fiche par numéro de téléphone) -------------
create or replace function public.odyris_org_personnes(p_org uuid, p_recherche text default null, p_limite integer default 200)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org);
        v_q text := nullif(btrim(coalesce(p_recherche, '')), '');
        v_motif text; v_chiffres text; v_res jsonb;
begin
  if v_q is not null and char_length(v_q) > 80 then raise exception 'Recherche trop longue'; end if;
  v_motif := '%' || public._echapper_like(lower(v_q)) || '%';
  v_chiffres := public._chiffres(v_q);
  with p as (
    select public._chiffres(x.telephone) as cle, x.*, e.titre as evenement
      from public.participations x join public.evenements e on e.id = x.evenement_id
     where e.organisation_id = p_org and public._chiffres(x.telephone) <> ''
  ), g as (
    select cle,
           (array_agg(nom order by created_at desc))[1] as nom,
           (array_agg(prenom order by created_at desc))[1] as prenom,
           (array_agg(telephone order by created_at desc))[1] as telephone,
           (array_agg(email order by created_at desc) filter (where email is not null and email <> ''))[1] as email,
           count(*) filter (where statut <> 'annule') as inscriptions,
           count(distinct evenement_id) as evenements,
           count(*) filter (where statut = 'present' or arrivee_le is not null) as presences,
           min(created_at) as premier, max(created_at) as dernier,
           string_agg(lower(coalesce(nom,'') || ' ' || coalesce(prenom,'') || ' ' || coalesce(email,'')), ' ') as texte
      from p group by cle
  )
  select coalesce(jsonb_agg(jsonb_build_object('cle', cle, 'nom', nom, 'prenom', prenom, 'telephone', telephone, 'email', email,
           'inscriptions', inscriptions, 'evenements', evenements, 'presences', presences, 'premier', premier, 'dernier', dernier)
           order by dernier desc), '[]'::jsonb) into v_res
    from (select * from g
           where v_q is null or g.texte like v_motif escape '\'
              or (char_length(v_chiffres) >= 3 and g.cle like '%' || v_chiffres || '%')
           order by dernier desc
           limit greatest(1, least(coalesce(p_limite, 200), 500))) s;
  perform public._odyris_log('odyris_org_personnes', p_org::text,
    jsonb_build_object('organisation', p_org, 'role', v_role, 'recherche', v_q is not null));
  return v_res;
end $$;
revoke all on function public.odyris_org_personnes(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.odyris_org_personnes(uuid, text, integer) to authenticated;

create or replace function public.odyris_org_fiche(p_org uuid, p_cle text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org); v_ops jsonb;
begin
  if coalesce(p_cle, '') !~ '^[0-9]{6,15}$' then raise exception 'Personne introuvable'; end if;
  -- Les 100 inscriptions les plus récentes (réponse bornée).
  select jsonb_agg(q.o order by q.d desc) into v_ops
    from (select x.created_at as d, jsonb_build_object('reference', x.reference, 'evenement_id', e.id, 'evenement', e.titre, 'slug', e.slug,
                   'activite', a.titre, 'statut', x.statut, 'date', x.created_at, 'arrivee_le', x.arrivee_le,
                   'personnes', x.personnes, 'billet', x.jeton_hash is not null, 'nom', x.nom, 'prenom', x.prenom,
                   'telephone', x.telephone, 'email', x.email) as o
            from public.participations x
            join public.evenements e on e.id = x.evenement_id and e.organisation_id = p_org
            left join public.activites a on a.id = x.activite_id
           where public._chiffres(x.telephone) = p_cle
           order by x.created_at desc limit 100) q;
  if v_ops is null then raise exception 'Personne introuvable'; end if;
  -- Trace la personne consultée sans écrire son numéro en clair dans le journal.
  perform public._odyris_log('odyris_org_fiche', p_org::text,
    jsonb_build_object('organisation', p_org, 'role', v_role, 'personne', left(public._empreinte(p_cle), 16)));
  return jsonb_build_object('cle', p_cle, 'operations', v_ops);
end $$;
revoke all on function public.odyris_org_fiche(uuid, text) from public, anon, authenticated;
grant execute on function public.odyris_org_fiche(uuid, text) to authenticated;

-- ---------- 6. Journal de l'organisation ---------------------------------
create or replace function public.odyris_org_journal(p_org uuid, p_limite integer default 200)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org);
begin
  perform public._odyris_log('odyris_org_journal', p_org::text, jsonb_build_object('organisation', p_org, 'role', v_role));
  return coalesce((select jsonb_agg(jsonb_build_object('at', j.at, 'acteur', j.acteur_nom, 'action', j.action,
                     'cible', j.cible, 'aal', j.aal) order by j.at desc)
                     from (select * from public.odyris_journal where organisation_id = p_org
                            order by at desc limit greatest(1, least(coalesce(p_limite, 200), 500))) j), '[]'::jsonb);
end $$;
revoke all on function public.odyris_org_journal(uuid, integer) from public, anon, authenticated;
grant execute on function public.odyris_org_journal(uuid, integer) to authenticated;

-- ---------- 7. Équipe gérée par le responsable ---------------------------
-- Règles :
--   - responsable (owner) et super-admin : tous les rôles ;
--   - administrateur (admin) : seulement l'accueil (scanner) et les lecteurs,
--     et seulement sur des personnes qui ont ces rôles ;
--   - personne ne modifie ni ne retire son propre accès ici ;
--   - toute modification exige une double authentification récente (15 min) ;
--   - le dernier responsable reste protégé (déclencheur _garder_un_responsable).
create or replace function public._odyris_org_peut_attribuer(p_role_acteur text, p_role text) returns boolean
language sql immutable set search_path = public as $$
  select case when p_role_acteur in ('staff','owner') then p_role in ('owner','admin','scanner','lecteur')
              when p_role_acteur = 'admin' then p_role in ('scanner','lecteur')
              else false end;
$$;
revoke all on function public._odyris_org_peut_attribuer(text, text) from public, anon, authenticated;

create or replace function public.odyris_org_equipe(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare v_role text := public._odyris_exiger_org(p_org);
begin
  return jsonb_build_object('role', v_role,
    'membres', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', u.email, 'role', m.role,
                 'depuis', m.created_at, 'moi', m.user_id = auth.uid(),
                 'modifiable', m.user_id <> auth.uid() and public._odyris_org_peut_attribuer(v_role, m.role))
                 order by array_position(array['owner','admin','scanner','lecteur'], m.role), u.email)
               from public.membres_organisation m join auth.users u on u.id = m.user_id where m.organisation_id = p_org), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'role', i.role,
                 -- adresse réservée : seulement pour qui peut gérer ce rôle
                 'email', case when public._odyris_org_peut_attribuer(v_role, i.role) then i.email end,
                 'reservee', i.email is not null,
                 'expire_le', i.expire_le, 'annulable', public._odyris_org_peut_attribuer(v_role, i.role)) order by i.created_at desc)
               from public.invitations_equipe i
              where i.organisation_id = p_org and i.utilisee_le is null and i.annulee_le is null and i.expire_le > now()), '[]'::jsonb));
end $$;
revoke all on function public.odyris_org_equipe(uuid) from public, anon, authenticated;
grant execute on function public.odyris_org_equipe(uuid) to authenticated;

create or replace function public.odyris_org_inviter(p_org uuid, p_role text, p_email text default null, p_jours integer default 7)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org);
        v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
        v_jeton text; v_exp timestamptz; v_id uuid; v_ev uuid;
begin
  perform public._odyris_exiger_mfa_fraiche(15);
  if not public._odyris_org_peut_attribuer(v_role, p_role) then raise exception 'Vous ne pouvez pas inviter avec ce rôle'; end if;
  if v_email is not null and (v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254) then raise exception 'Adresse e-mail invalide'; end if;
  if coalesce(p_jours, 7) not between 1 and 30 then raise exception 'Durée de validité : 1 à 30 jours'; end if;
  if not exists (select 1 from public.organisations where id = p_org and statut = 'active') then raise exception 'Organisation suspendue'; end if;
  -- Même ordre de verrouillage partout (ligne de l'organisation, puis membre), comme le
  -- déclencheur _garder_un_responsable : les opérations d'équipe sont sérialisées.
  perform 1 from public.organisations where id = p_org for update;
  if not found then raise exception 'Organisation introuvable'; end if;
  v_role := public._odyris_exiger_org(p_org);   -- droits revérifiés une fois le verrou obtenu
  perform public._odyris_exiger_mfa_fraiche(15);  -- MFA encore fraîche après l'attente éventuelle
  if not public._odyris_org_peut_attribuer(v_role, p_role) then raise exception 'Vous ne pouvez pas inviter avec ce rôle'; end if;
  if (select count(*) from public.invitations_equipe where organisation_id = p_org and utilisee_le is null and annulee_le is null and expire_le > now()) >= 20 then
    raise exception 'Trop d''invitations en attente : annulez-en avant d''en créer d''autres';
  end if;
  -- Événement de rattachement (pour l'écran d'accueil du lien) : le plus récent de l'organisation.
  select id into v_ev from public.evenements where organisation_id = p_org order by date_debut desc nulls last, created_at desc limit 1;
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_exp := now() + make_interval(days => coalesce(p_jours, 7));
  insert into public.invitations_equipe (organisation_id, evenement_id, role, jeton_hash, email, cree_par, expire_le)
  values (p_org, v_ev, p_role, public._empreinte(v_jeton), v_email, auth.uid(), v_exp) returning id into v_id;
  perform public._odyris_log('odyris_org_inviter', v_id::text,
    jsonb_build_object('organisation', p_org, 'role_invite', p_role, 'par', v_role, 'email_reserve', v_email is not null));
  return jsonb_build_object('id', v_id, 'jeton', v_jeton, 'expire_le', v_exp);
end $$;
revoke all on function public.odyris_org_inviter(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.odyris_org_inviter(uuid, text, text, integer) to authenticated;

create or replace function public.odyris_org_annuler_invitation(p_org uuid, p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org); v_inv text;
begin
  perform public._odyris_exiger_mfa_fraiche(15);
  perform 1 from public.organisations where id = p_org for update;
  if not found then raise exception 'Organisation introuvable'; end if;
  v_role := public._odyris_exiger_org(p_org);   -- refuse aussi un membre d'une organisation suspendue
  perform public._odyris_exiger_mfa_fraiche(15);
  select role into v_inv from public.invitations_equipe
   where id = p_id and organisation_id = p_org and utilisee_le is null and annulee_le is null for update;
  if v_inv is null then raise exception 'Invitation introuvable ou déjà utilisée'; end if;
  if not public._odyris_org_peut_attribuer(v_role, v_inv) then raise exception 'Vous ne pouvez pas annuler cette invitation'; end if;
  update public.invitations_equipe set annulee_le = now() where id = p_id;
  perform public._odyris_log('odyris_org_annuler_invitation', p_id::text, jsonb_build_object('organisation', p_org, 'par', v_role));
end $$;
revoke all on function public.odyris_org_annuler_invitation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.odyris_org_annuler_invitation(uuid, uuid) to authenticated;

create or replace function public.odyris_org_changer_role(p_org uuid, p_user uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org); v_actuel text;
begin
  perform public._odyris_exiger_mfa_fraiche(15);
  if p_user is null or p_user = auth.uid() then raise exception 'Vous ne pouvez pas modifier votre propre accès'; end if;
  -- Même ordre de verrouillage partout (ligne de l'organisation, puis membre), comme le
  -- déclencheur _garder_un_responsable : les opérations d'équipe sont sérialisées.
  perform 1 from public.organisations where id = p_org for update;
  if not found then raise exception 'Organisation introuvable'; end if;
  v_role := public._odyris_exiger_org(p_org);   -- droits revérifiés une fois le verrou obtenu
  perform public._odyris_exiger_mfa_fraiche(15);  -- MFA encore fraîche après l'attente éventuelle
  select role into v_actuel from public.membres_organisation where organisation_id = p_org and user_id = p_user for update;
  if v_actuel is null then raise exception 'Cette personne ne fait pas partie de l''équipe'; end if;
  if not public._odyris_org_peut_attribuer(v_role, v_actuel) or not public._odyris_org_peut_attribuer(v_role, p_role) then
    raise exception 'Vous ne pouvez pas attribuer ce rôle';
  end if;
  if v_actuel = p_role then return; end if;
  update public.membres_organisation set role = p_role where organisation_id = p_org and user_id = p_user;
  perform public._odyris_log('odyris_org_changer_role', p_org::text,
    jsonb_build_object('organisation', p_org, 'user', p_user, 'avant', v_actuel, 'apres', p_role, 'par', v_role));
end $$;
revoke all on function public.odyris_org_changer_role(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.odyris_org_changer_role(uuid, uuid, text) to authenticated;

create or replace function public.odyris_org_retirer(p_org uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._odyris_exiger_org(p_org); v_actuel text;
begin
  perform public._odyris_exiger_mfa_fraiche(15);
  if p_user is null or p_user = auth.uid() then raise exception 'Vous ne pouvez pas retirer votre propre accès'; end if;
  -- Même ordre de verrouillage partout (ligne de l'organisation, puis membre), comme le
  -- déclencheur _garder_un_responsable : les opérations d'équipe sont sérialisées.
  perform 1 from public.organisations where id = p_org for update;
  if not found then raise exception 'Organisation introuvable'; end if;
  v_role := public._odyris_exiger_org(p_org);   -- droits revérifiés une fois le verrou obtenu
  perform public._odyris_exiger_mfa_fraiche(15);  -- MFA encore fraîche après l'attente éventuelle
  select role into v_actuel from public.membres_organisation where organisation_id = p_org and user_id = p_user for update;
  if v_actuel is null then raise exception 'Cette personne ne fait pas partie de l''équipe'; end if;
  if not public._odyris_org_peut_attribuer(v_role, v_actuel) then raise exception 'Vous ne pouvez pas retirer cette personne'; end if;
  delete from public.membres_organisation where organisation_id = p_org and user_id = p_user;
  perform public._odyris_log('odyris_org_retirer', p_org::text,
    jsonb_build_object('organisation', p_org, 'user', p_user, 'role', v_actuel, 'par', v_role));
end $$;
revoke all on function public.odyris_org_retirer(uuid, uuid) from public, anon, authenticated;
grant execute on function public.odyris_org_retirer(uuid, uuid) to authenticated;
