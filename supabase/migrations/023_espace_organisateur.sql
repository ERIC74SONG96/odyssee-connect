-- =====================================================================
-- 023 · Espace organisateur : une organisation gère elle-même son événement
-- =====================================================================
-- Suite de l'ADR 003 (étape 4) et de l'ADR 004 (« à venir »).
-- Droits (rôle dans l'organisation de l'événement, membres_organisation) :
--   owner / admin : tableau de bord, liste des inscrits, export, annulation
--                   d'une inscription, programme (activités), textes et
--                   couleurs de l'espace ;
--   lecteur       : tableau de bord et liste des inscrits (lecture seule) ;
--   scanner       : rien ici (il pointe à l'entrée, sans voir la liste) ;
--   équipe Odyssée (staff) : tout, pour tous les événements.
-- La publication d'un espace reste décidée par L'Odyssée (non modifiable ici).
-- Chaque consultation de la liste des inscrits est journalisée (odyris_journal).
-- Toutes les fonctions : SECURITY DEFINER, search_path fixé, organisation
-- toujours déduite de l'événement en base. Non destructif, relançable.
-- =====================================================================

-- Rôle de l'utilisateur connecté pour un événement : 'staff', 'owner',
-- 'admin', 'lecteur', 'scanner' ou null.
create or replace function public._role_evenement(p_evenement uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when public.est_staff() then 'staff'
    else (select m.role from public.evenements e
            join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
            join public.membres_organisation m on m.organisation_id = o.id
           where e.id = p_evenement and m.user_id = auth.uid())
  end;
$$;

-- Échappe les jokers de LIKE (\, %, _) : une recherche « % » ne doit pas tout renvoyer.
create or replace function public._echapper_like(p text) returns text
language sql immutable set search_path = public as $$
  select replace(replace(replace(coalesce(p, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;
revoke all on function public._echapper_like(text) from public, anon, authenticated;
revoke all on function public._role_evenement(uuid) from public, anon, authenticated;

create or replace function public._exiger_role_evenement(p_evenement uuid, p_roles text[]) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text := public._role_evenement(p_evenement);
begin
  if v is null or not (v = 'staff' or v = any (p_roles)) then
    raise exception 'Accès réservé aux organisateurs de cet événement';
  end if;
  return v;
end $$;
revoke all on function public._exiger_role_evenement(uuid, text[]) from public, anon, authenticated;

-- ---------- Mes événements (pour un membre d'organisation) -------------
create or replace function public.mes_evenements_organisateur()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'slug', e.slug, 'titre', e.titre, 'date_debut', e.date_debut, 'publie', e.publie,
           'organisation', o.nom, 'role', m.role) order by e.date_debut nulls last), '[]'::jsonb)
    from public.membres_organisation m
    join public.organisations o on o.id = m.organisation_id and o.statut = 'active'
    join public.evenements e on e.organisation_id = o.id
   where m.user_id = auth.uid() and e.slug is not null;
$$;
revoke all on function public.mes_evenements_organisateur() from public, anon, authenticated;
grant execute on function public.mes_evenements_organisateur() to authenticated;

-- ---------- Tableau de bord ---------------------------------------------
-- Chiffres agrégés + programme complet (brouillons compris) + textes éditables.
create or replace function public.org_tableau(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
begin
  return (
    select jsonb_build_object(
      'role', v_role,
      'evenement', jsonb_build_object('id', e.id, 'slug', e.slug, 'titre', e.titre, 'type', e.type, 'publie', e.publie,
         'resume', e.resume, 'description', e.description, 'date_texte', e.date_texte, 'lieu', e.lieu, 'ville', e.ville,
         'date_debut', e.date_debut, 'places', e.places, 'couleur', e.couleur, 'couleur_accent', e.couleur_accent,
         'logo_url', e.logo_url, 'organisation', o.nom),
      'totaux', (select jsonb_build_object(
           'inscriptions', count(*) filter (where p.statut <> 'annule'),
           'personnes',    coalesce(sum(p.personnes) filter (where p.statut <> 'annule'), 0),
           'presents',     coalesce(sum(p.personnes) filter (where p.statut <> 'annule' and p.arrivee_le is not null), 0),
           'annulees',     count(*) filter (where p.statut = 'annule'),
           'dernieres_24h', count(*) filter (where p.statut <> 'annule' and p.created_at > now() - interval '24 hours'))
         from public.participations p where p.evenement_id = e.id),
      'activites', coalesce((select jsonb_agg(jsonb_build_object(
           'id', a.id, 'type', a.type, 'titre', a.titre, 'resume', a.resume, 'description', a.description,
           'debut', a.debut, 'fin', a.fin, 'date_texte', a.date_texte, 'lieu', a.lieu, 'en_ligne', a.en_ligne,
           'mode_inscription', a.mode_inscription, 'lien_inscription', a.lien_inscription, 'places', a.places,
           'gratuit', a.gratuit, 'ordre', a.ordre, 'publie', a.publie,
           'inscrits', (select coalesce(sum(p.personnes), 0) from public.participations p where p.activite_id = a.id and p.statut <> 'annule'),
           'presents', (select coalesce(sum(p.personnes), 0) from public.participations p where p.activite_id = a.id and p.statut <> 'annule' and p.arrivee_le is not null))
         order by a.ordre, a.debut nulls last, a.created_at)
         from public.activites a where a.evenement_id = e.id), '[]'::jsonb))
    from public.evenements e left join public.organisations o on o.id = e.organisation_id
   where e.id = p_evenement);
end $$;
revoke all on function public.org_tableau(uuid) from public, anon, authenticated;
grant execute on function public.org_tableau(uuid) to authenticated;

-- ---------- Liste des inscrits (données personnelles) -------------------
-- Uniquement les inscrits de CET événement ; recherche et pagination côté
-- serveur ; chaque appel est journalisé.
create or replace function public.org_inscrits(p_evenement uuid, p_recherche text default null,
                                               p_limite integer default 200, p_decalage integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
        v_q text := nullif(btrim(coalesce(p_recherche, '')), '');
        v_lim integer := greatest(1, least(coalesce(p_limite, 200), 1000));
        v_motif text; v_chiffres text;
        v_res jsonb;
begin
  if v_q is not null and char_length(v_q) > 80 then raise exception 'Recherche trop longue'; end if;
  v_motif := '%' || public._echapper_like(v_q) || '%';
  v_chiffres := public._chiffres(v_q);
  with base as (
    select p.*, a.titre as activite
      from public.participations p left join public.activites a on a.id = p.activite_id
     where p.evenement_id = p_evenement
       and (v_q is null
            or p.reference ilike v_motif escape '\'
            or p.nom ilike v_motif escape '\'
            or p.prenom ilike v_motif escape '\'
            or coalesce(p.email, '') ilike v_motif escape '\'
            or (coalesce(v_chiffres, '') <> '' and public._chiffres(p.telephone) like '%' || v_chiffres || '%'))
  )
  select jsonb_build_object(
      'total', (select count(*) from base),
      'lignes', coalesce((select jsonb_agg(jsonb_build_object(
          'reference', b.reference, 'created_at', b.created_at, 'prenom', b.prenom, 'nom', b.nom,
          'telephone', b.telephone, 'email', b.email, 'personnes', b.personnes, 'statut', b.statut,
          'activite', b.activite, 'arrivee_le', b.arrivee_le) order by b.created_at desc)
        from (select * from base order by created_at desc limit v_lim offset greatest(coalesce(p_decalage, 0), 0)) b), '[]'::jsonb))
    into v_res;
  perform public._odyris_log('organisateur_liste_inscrits', p_evenement::text,
                             jsonb_build_object('role', v_role, 'recherche', v_q is not null, 'lignes', jsonb_array_length(v_res -> 'lignes')));
  return v_res;
end $$;
revoke all on function public.org_inscrits(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.org_inscrits(uuid, text, integer, integer) to authenticated;

-- ---------- Annuler une inscription (owner / admin) ---------------------
create or replace function public.org_annuler_inscription(p_evenement uuid, p_reference text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
begin
  if nullif(btrim(coalesce(p_reference, '')), '') is null then raise exception 'Référence manquante'; end if;
  update public.participations set statut = 'annule'
   where evenement_id = p_evenement and reference = upper(btrim(p_reference)) and statut <> 'annule';
  if not found then raise exception 'Inscription introuvable ou déjà annulée'; end if;
  perform public._odyris_log('organisateur_annuler_inscription', p_reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
end $$;
revoke all on function public.org_annuler_inscription(uuid, text) from public, anon, authenticated;
grant execute on function public.org_annuler_inscription(uuid, text) to authenticated;

-- ---------- Textes et couleurs de l'espace (owner / admin) --------------
-- Ni le titre, ni la date de référence, ni la publication : décidés avec L'Odyssée.
create or replace function public.org_modifier_espace(p_evenement uuid, p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_c text := nullif(btrim(p ->> 'couleur'), ''); v_a text := nullif(btrim(p ->> 'couleur_accent'), '');
        v_logo text := nullif(btrim(p ->> 'logo_url'), '');
begin
  if v_c is not null and v_c !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Couleur invalide (format #RRVVBB)'; end if;
  if v_a is not null and v_a !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Couleur d''accent invalide (format #RRVVBB)'; end if;
  if v_logo is not null and (v_logo !~ '^https://[^[:space:]/]+\.[^[:space:]]+$' or char_length(v_logo) > 500) then
    raise exception 'Le logo doit être une adresse https:// complète';
  end if;
  update public.evenements set
    resume      = public._texte(p, 'resume', 300, false),
    description = public._texte(p, 'description', 5000, false),
    date_texte  = public._texte(p, 'date_texte', 80, false),
    lieu        = public._texte(p, 'lieu', 140, false),
    couleur = v_c, couleur_accent = v_a, logo_url = v_logo
  where id = p_evenement;
  perform public._odyris_log('organisateur_modifier_espace', p_evenement::text, jsonb_build_object('role', v_role));
end $$;
revoke all on function public.org_modifier_espace(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_modifier_espace(uuid, jsonb) to authenticated;

-- ---------- Connexion de l'équipe d'un événement ------------------------
-- Indique ce que l'utilisateur connecté peut faire pour cet événement
-- (utilisé à la connexion : un membre d'organisation n'est pas « staff »).
create or replace function public.mon_role_evenement(p_evenement uuid)
returns text language sql stable security definer set search_path = public as $$
  select public._role_evenement(p_evenement);
$$;
revoke all on function public.mon_role_evenement(uuid) from public, anon, authenticated;
grant execute on function public.mon_role_evenement(uuid) to authenticated;

-- ---------- Suppression d'une activité : protégée côté serveur ---------
-- (relecture ChatGPT) Remplace la version de 020 : en plus du rôle owner/admin
-- de l'organisation de l'espace, refuse la suppression dès qu'une inscription
-- existe pour l'activité, même annulée (on garde l'historique). Le bouton
-- masqué dans l'appli ne suffit pas : un appel direct doit aussi être refusé.
create or replace function public.supprimer_activite(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_org uuid; v_ev uuid;
begin
  select e.organisation_id, e.id into v_org, v_ev
    from public.activites a join public.evenements e on e.id = a.evenement_id where a.id = p_id
     for update of a;
  if v_org is null or not public._peut_gerer_org(v_org) then raise exception 'Accès réservé aux organisateurs de cet espace'; end if;
  if exists (select 1 from public.participations p where p.activite_id = p_id) then
    raise exception 'Impossible de supprimer une activité qui a des inscriptions : retirez-la du programme à la place';
  end if;
  delete from public.activites where id = p_id;
  perform public._odyris_log('organisateur_supprimer_activite', p_id::text, jsonb_build_object('evenement', v_ev));
end $$;
revoke all on function public.supprimer_activite(uuid) from public, anon, authenticated;
grant execute on function public.supprimer_activite(uuid) to authenticated;
