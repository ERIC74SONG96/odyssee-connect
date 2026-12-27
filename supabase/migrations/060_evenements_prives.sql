-- =====================================================================
-- 060 · Événements privés (sur invitation) et dons déclarés
-- =====================================================================
-- Demande de Gédéon (27/12) : un couple crée la soirée de son mariage sans qu'elle soit
-- visible des autres utilisateurs. Un événement « privé » :
--   - n'apparaît dans aucune liste publique (accueil, recherche, carte, aperçus) ;
--   - s'ouvre seulement par un lien d'invitation secret (code aléatoire de 24 caractères),
--     que le responsable peut remplacer à tout moment (l'ancien lien cesse de marcher) ;
--   - refuse toute inscription sans ce code (vérifié par la base).
-- Dons (choix de Gédéon : hors application) : l'invité déclare un montant et un mot ; il
-- paie lui-même sur le moyen indiqué par les organisateurs (Mobile Money, IBAN…). Les
-- organisateurs voient la liste et cochent « reçu ». L'application ne touche jamais l'argent.
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists visibilite text not null default 'public';
alter table public.evenements add column if not exists code_invitation text;
alter table public.evenements add column if not exists dons_actifs boolean not null default false;
alter table public.evenements add column if not exists dons_devise text;
alter table public.evenements add column if not exists dons_instructions text;
do $$ begin
  alter table public.evenements add constraint evenements_visibilite_valeur check (visibilite in ('public', 'prive'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.evenements add constraint evenements_code_invitation_format check (code_invitation is null or code_invitation ~ '^[a-z0-9]{24}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.evenements add constraint evenements_dons_devise check (dons_devise is null or dons_devise in ('XAF', 'XOF', 'EUR', 'USD', 'CDF', 'GBP', 'CHF', 'CAD'));
exception when duplicate_object then null; end $$;
create unique index if not exists evenements_code_invitation_unique on public.evenements (code_invitation) where code_invitation is not null;

create table if not exists public.contributions (
  id           uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references public.evenements(id) on delete cascade,
  created_at   timestamptz not null default now(),
  nom          text not null check (char_length(nom) between 1 and 80),
  montant      numeric(12, 2) not null check (montant > 0 and montant <= 100000000),
  devise       text not null,
  message      text check (message is null or char_length(message) <= 300),
  recue        boolean not null default false,
  recue_le     timestamptz
);
create index if not exists contributions_evenement on public.contributions (evenement_id, created_at desc);
alter table public.contributions enable row level security;
revoke all on public.contributions from public, anon, authenticated;

create or replace function public._nouveau_code_invitation() returns text
language sql volatile set search_path = public, pg_temp as $$
  -- gen_random_uuid() fait partie de PostgreSQL (pgcrypto est dans le schéma « extensions » sur Supabase).
  select substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 24);
$$;
revoke all on function public._nouveau_code_invitation() from public, anon, authenticated;

-- ---------- Accès à un événement pour s'y inscrire --------------------------
-- Événement privé : le code d'invitation doit accompagner l'inscription.
create or replace function public._exiger_acces_evenement(p_evenement uuid, p_code text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_vis text; v_code text;
begin
  select e.visibilite, e.code_invitation into v_vis, v_code from public.evenements e where e.id = p_evenement;
  if v_vis = 'prive' and (v_code is null or coalesce(p_code, '') <> v_code) then
    raise exception 'Cet événement est privé : utilisez le lien d''invitation reçu des organisateurs.';
  end if;
end $$;
revoke all on function public._exiger_acces_evenement(uuid, text) from public, anon, authenticated;

create or replace function public._evenement_de(p jsonb) returns uuid
language plpgsql stable set search_path = public, pg_temp as $$
begin return (p ->> 'evenement_id')::uuid; exception when others then return null; end $$;
revoke all on function public._evenement_de(jsonb) from public, anon, authenticated;

-- Mêmes enveloppes que 059, avec le contrôle d'accès.
create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_p jsonb; v_email text; r jsonb;
begin
  perform public._exiger_acces_evenement(public._evenement_de(p), p ->> 'invitation');
  v_p := public._categorie_billet(p); v_email := public._email_inscription(v_p);
  perform public._limite_billets_adresse(v_p, v_email);
  r := public._creer_billet_v048(v_p || jsonb_build_object('email', v_email));
  if v_p ? 'categorie' then
    update public.participations set categorie = v_p ->> 'categorie' where reference = r ->> 'reference';
  end if;
  return r;
end $$;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_p jsonb; v_email text; v_ref text;
begin
  perform public._exiger_acces_evenement(public._evenement_de(p), p ->> 'invitation');
  v_p := public._categorie_billet(p); v_email := public._email_inscription(v_p);
  perform public._limite_billets_adresse(v_p, v_email);
  v_ref := public._creer_participation_v048((v_p - 'categorie' - 'invitation') || jsonb_build_object('email', v_email));
  if v_p ? 'categorie' then
    update public.participations set categorie = v_p ->> 'categorie' where reference = v_ref;
  end if;
  return v_ref;
end $$;

create or replace function public.creer_participation_activite(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid;
begin
  begin select a.evenement_id into v_ev from public.activites a where a.id = (p ->> 'activite_id')::uuid;
  exception when others then v_ev := null; end;
  perform public._exiger_acces_evenement(v_ev, p ->> 'invitation');
  return public._creer_participation_activite_v048((p - 'invitation') || jsonb_build_object('email', public._email_inscription(p)));
end $$;
revoke all on function public.creer_billet(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation_activite(jsonb) from public, anon, authenticated;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;
grant execute on function public.creer_participation(jsonb) to anon, authenticated;
grant execute on function public.creer_participation_activite(jsonb) to anon, authenticated;

-- ---------- Liste publique (sans les événements privés) et accès par invitation ----------
-- (drop d'abord : la 061 ajoute une colonne ; la migration reste relançable après elle)
drop function if exists public._evenements_vue(text);
create function public._evenements_vue(p_code text)
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid, lien_whatsapp text, raccourci text, categories jsonb,
               visibilite text, dons_actifs boolean, dons_devise text, dons_instructions text)
language sql stable security definer set search_path = public as $$
  select e.id, e.rubrique, e.type, e.titre, e.resume, e.description, e.date_debut, e.date_fin, e.date_texte, e.lieu, e.ville,
         e.inscription, e.lien, e.places,
         coalesce((select sum(p.personnes) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'), 0)::integer,
         e.dechets_kg, e.arbres, e.sensibilises, e.bilan, e.image, e.recycles_kg, e.lat, e.lng,
         e.slug, coalesce(e.couleur, o.couleur), coalesce(e.couleur_accent, o.couleur_accent),
         o.slug, o.nom, coalesce((e.modules ->> 'mini_app')::boolean, false),
         coalesce(e.logo_url, o.logo_url),
         nullif(left(btrim(regexp_replace(coalesce(e.modules ->> 'cadre_phrase', ''), '[[:cntrl:]]', '', 'g')), 24), ''),
         nullif(left(btrim(regexp_replace(coalesce(e.modules ->> 'cadre_contact', ''), '[^0-9+ /.()-]', '', 'g')), 48), ''),
         e.heure_debut, e.inscriptions_fin, o.id,
         case when public._lien_whatsapp_valide(e.modules ->> 'lien_whatsapp') then e.modules ->> 'lien_whatsapp' end,
         case when e.visibilite = 'public' then e.raccourci end,
         public._categories_publiques(e.id, e.categories),
         e.visibilite,
         e.visibilite = 'prive' and e.dons_actifs,
         case when e.visibilite = 'prive' and e.dons_actifs then e.dons_devise end,
         case when e.visibilite = 'prive' and e.dons_actifs then e.dons_instructions end
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
     and ((p_code is null and e.visibilite = 'public')
          or (p_code is not null and e.visibilite = 'prive' and e.code_invitation = p_code))
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public._evenements_vue(text) from public, anon, authenticated;

drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid, lien_whatsapp text, raccourci text, categories jsonb)
language sql stable security definer set search_path = public as $$
  select v.id, v.rubrique, v.type, v.titre, v.resume, v.description, v.date_debut, v.date_fin, v.date_texte, v.lieu, v.ville,
         v.inscription, v.lien, v.places, v.inscrits, v.dechets_kg, v.arbres, v.sensibilises, v.bilan, v.image, v.recycles_kg, v.lat, v.lng,
         v.slug, v.couleur, v.couleur_accent, v.organisation_slug, v.organisation_nom, v.mini_app, v.logo_url, v.cadre_phrase, v.cadre_contact,
         v.heure_debut, v.inscriptions_fin, v.organisation_id, v.lien_whatsapp, v.raccourci, v.categories
    from public._evenements_vue(null) v;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;

-- Un seul événement, par son code d'invitation (24 caractères). Rien si le code est faux.
create or replace function public.evenement_invitation(p_code text)
returns setof jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(v) from public._evenements_vue(lower(btrim(coalesce(p_code, '')))) v
   where lower(btrim(coalesce(p_code, ''))) ~ '^[a-z0-9]{24}$';
$$;
revoke all on function public.evenement_invitation(text) from public, anon, authenticated;
grant execute on function public.evenement_invitation(text) to anon, authenticated;

-- ---------- Réglages de l'organisateur ------------------------------------
create or replace function public.org_modifier_visibilite(p_evenement uuid, p_visibilite text, p_nouveau_code boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_vis text := lower(btrim(coalesce(p_visibilite, ''))); v_code text;
begin
  if v_vis not in ('public', 'prive') then raise exception 'Visibilité : public ou privé.'; end if;
  update public.evenements e
     set visibilite = v_vis,
         code_invitation = case when v_vis = 'prive' and (e.code_invitation is null or coalesce(p_nouveau_code, false))
                                then public._nouveau_code_invitation() else e.code_invitation end
   where e.id = p_evenement
  returning e.code_invitation into v_code;
  perform public._odyris_log('organisateur_visibilite', p_evenement::text,
                             jsonb_build_object('role', v_role, 'visibilite', v_vis, 'nouveau_lien', coalesce(p_nouveau_code, false)));
  return jsonb_build_object('visibilite', v_vis, 'code_invitation', case when v_vis = 'prive' then v_code end);
end $$;
revoke all on function public.org_modifier_visibilite(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.org_modifier_visibilite(uuid, text, boolean) to authenticated;

create or replace function public.org_modifier_dons(p_evenement uuid, p_actifs boolean, p_devise text, p_instructions text)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_ins text := nullif(btrim(regexp_replace(coalesce(p_instructions, ''), '[\x01-\x09\x0B-\x1F\x7F]', ' ', 'g')), '');
        v_dev text := upper(btrim(coalesce(p_devise, '')));
begin
  if coalesce(p_actifs, false) then
    if v_dev not in ('XAF', 'XOF', 'EUR', 'USD', 'CDF', 'GBP', 'CHF', 'CAD') then raise exception 'Choisissez la devise des dons.'; end if;
    if v_ins is null or char_length(v_ins) < 5 then raise exception 'Indiquez comment verser le don (numéro Mobile Money, IBAN…).'; end if;
  end if;
  if v_ins is not null and char_length(v_ins) > 500 then raise exception 'Instructions : 500 caractères au plus.'; end if;
  update public.evenements set dons_actifs = coalesce(p_actifs, false), dons_devise = nullif(v_dev, ''), dons_instructions = v_ins
   where id = p_evenement;
  perform public._odyris_log('organisateur_dons', p_evenement::text, jsonb_build_object('role', v_role, 'actifs', coalesce(p_actifs, false)));
end $$;
revoke all on function public.org_modifier_dons(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.org_modifier_dons(uuid, boolean, text, text) to authenticated;

-- Tableau de l'organisateur : visibilité, lien d'invitation et réglage des dons.
create or replace function public.org_tableau(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_tableau_v058(p_evenement); e public.evenements;
begin
  select * into e from public.evenements x where x.id = p_evenement;
  r := jsonb_set(r, '{evenement,categories}', coalesce(public._categories_publiques(p_evenement, e.categories), '[]'::jsonb));
  return jsonb_set(r, '{evenement}', (r -> 'evenement') || jsonb_build_object(
    'visibilite', e.visibilite,
    'code_invitation', case when e.visibilite = 'prive' then e.code_invitation end,
    'dons_actifs', e.dons_actifs, 'dons_devise', e.dons_devise, 'dons_instructions', e.dons_instructions));
end $$;
revoke all on function public.org_tableau(uuid) from public, anon, authenticated;
grant execute on function public.org_tableau(uuid) to authenticated;

-- ---------- Dons déclarés -------------------------------------------------
create or replace function public.declarer_contribution(p jsonb)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid := public._evenement_de(p); e public.evenements;
        v_nom text := btrim(regexp_replace(coalesce(p ->> 'nom', ''), '[[:cntrl:]]', ' ', 'g'));
        v_msg text := nullif(btrim(regexp_replace(coalesce(p ->> 'message', ''), '[[:cntrl:]]', ' ', 'g')), '');
        v_montant numeric;
begin
  select * into e from public.evenements x where x.id = v_ev and x.publie;
  if e.id is null or e.visibilite <> 'prive' or not e.dons_actifs or e.dons_devise is null then raise exception 'Les dons ne sont pas ouverts pour cet événement.'; end if;
  perform public._exiger_acces_evenement(v_ev, p ->> 'invitation');
  begin v_montant := round((p ->> 'montant')::numeric, 2); exception when others then v_montant := null; end;
  if v_montant is null or v_montant <= 0 or v_montant > 100000000 then raise exception 'Montant invalide.'; end if;
  if char_length(v_nom) not between 1 and 80 then raise exception 'Indiquez votre nom (80 caractères au plus).'; end if;
  if v_msg is not null and char_length(v_msg) > 300 then raise exception 'Message : 300 caractères au plus.'; end if;
  perform pg_advisory_xact_lock(hashtext('contributions:' || v_ev::text));
  if (select count(*) from public.contributions c where c.evenement_id = v_ev and c.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Beaucoup de dons en ce moment : réessayez dans un instant.';
  end if;
  if (select count(*) from public.contributions c where c.evenement_id = v_ev) >= 2000 then
    raise exception 'Nombre maximal de dons atteint pour cet événement.';
  end if;
  insert into public.contributions (evenement_id, nom, montant, devise, message)
  values (v_ev, v_nom, v_montant, e.dons_devise, v_msg);
end $$;
revoke all on function public.declarer_contribution(jsonb) from public, anon, authenticated;
grant execute on function public.declarer_contribution(jsonb) to anon, authenticated;

create or replace function public.org_contributions(p_evenement uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']); v_res jsonb;
begin
  select jsonb_build_object(
    'lignes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'nom', c.nom, 'montant', c.montant,
                 'devise', c.devise, 'message', c.message, 'recue', c.recue, 'recue_le', c.recue_le) order by c.created_at desc)
               from public.contributions c where c.evenement_id = p_evenement), '[]'::jsonb),
    'totaux', coalesce((select jsonb_agg(jsonb_build_object('devise', t.devise, 'annonce', t.annonce, 'recu', t.recu, 'nombre', t.n))
               from (select c.devise, sum(c.montant) as annonce, coalesce(sum(c.montant) filter (where c.recue), 0) as recu, count(*) as n
                       from public.contributions c where c.evenement_id = p_evenement group by c.devise) t), '[]'::jsonb))
    into v_res;
  perform public._odyris_log('organisateur_liste_dons', p_evenement::text, jsonb_build_object('role', v_role));
  return v_res;
end $$;
revoke all on function public.org_contributions(uuid) from public, anon, authenticated;
grant execute on function public.org_contributions(uuid) to authenticated;

create or replace function public.org_marquer_contribution(p_evenement uuid, p_id uuid, p_recue boolean)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
begin
  update public.contributions set recue = coalesce(p_recue, false), recue_le = case when coalesce(p_recue, false) then now() end
   where id = p_id and evenement_id = p_evenement;
  if not found then raise exception 'Don introuvable'; end if;
  perform public._odyris_log('organisateur_don_recu', p_id::text, jsonb_build_object('evenement', p_evenement, 'role', v_role, 'recue', coalesce(p_recue, false)));
end $$;
revoke all on function public.org_marquer_contribution(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.org_marquer_contribution(uuid, uuid, boolean) to authenticated;

-- ---------- Espace d'une organisation : privé seulement avec le code ----------
drop function if exists public.espace_public(text);
drop function if exists public.espace_public(text, text);
create function public.espace_public(p_slug text, p_code text default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'slug', e.slug, 'titre', e.titre, 'type', e.type, 'resume', e.resume, 'description', e.description,
    'date_debut', e.date_debut, 'date_fin', e.date_fin, 'date_texte', e.date_texte, 'lieu', e.lieu, 'ville', e.ville,
    'image', e.image, 'logo_url', e.logo_url,
    'couleur', coalesce(e.couleur, o.couleur), 'couleur_accent', coalesce(e.couleur_accent, o.couleur_accent),
    -- Liste blanche : seules les clés de modules utiles à l'affichage sont publiques.
    'modules', jsonb_build_object('mini_app', coalesce((e.modules ->> 'mini_app')::boolean, false)),
    'organisation', jsonb_build_object('slug', o.slug, 'nom', o.nom, 'type', o.type, 'logo_url', o.logo_url, 'site_web', o.site_web),
    'activites', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'type', a.type, 'titre', a.titre, 'resume', a.resume, 'description', a.description,
               'debut', a.debut, 'fin', a.fin, 'date_texte', a.date_texte, 'lieu', a.lieu, 'en_ligne', a.en_ligne,
               'mode_inscription', a.mode_inscription,
               'lien_inscription', a.lien_inscription,   -- public par construction (contrainte activites_externe_chk)
               'places', a.places, 'gratuit', a.gratuit,
               'inscrits', (select coalesce(sum(p.personnes), 0) from public.participations p
                             where p.activite_id = a.id and p.statut <> 'annule'))
             order by a.ordre, a.debut nulls last, a.created_at)
        from public.activites a where a.evenement_id = e.id and a.publie), '[]'::jsonb))
    from public.evenements e
    join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.slug = p_slug and e.publie
     and (e.visibilite = 'public' or (e.code_invitation is not null and e.code_invitation = lower(btrim(coalesce(p_code, '')))));
$$;
revoke all on function public.espace_public(text, text) from public;
grant execute on function public.espace_public(text, text) to anon, authenticated;

-- ---------- Membres d'une organisation : ils retrouvent leurs événements privés ----------
-- Même liste qu'en 023, avec le code d'invitation des événements privés (tous les rôles :
-- l'accueil des invités doit aussi pouvoir ouvrir l'événement pour scanner les pass).
create or replace function public.mes_evenements_organisateur()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'slug', e.slug, 'titre', e.titre, 'date_debut', e.date_debut, 'publie', e.publie,
           'organisation', o.nom, 'role', m.role, 'visibilite', e.visibilite,
           'code_invitation', case when e.visibilite = 'prive' then e.code_invitation end) order by e.date_debut nulls last), '[]'::jsonb)
    from public.membres_organisation m
    join public.organisations o on o.id = m.organisation_id and o.statut = 'active'
    join public.evenements e on e.organisation_id = o.id
   where m.user_id = auth.uid() and e.slug is not null;
$$;
revoke all on function public.mes_evenements_organisateur() from public, anon, authenticated;
grant execute on function public.mes_evenements_organisateur() to authenticated;
