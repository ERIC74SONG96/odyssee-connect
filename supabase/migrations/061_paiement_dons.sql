-- =====================================================================
-- 061 · Bouton « Payer » pour les dons (moyens de paiement de l'organisateur)
--       et durcissements relevés par la revue DeepSeek (27/12)
-- =====================================================================
-- Choix de Gédéon (27/12) : les invités paient depuis l'application avec le moyen de
-- paiement des organisateurs. L'argent va directement aux organisateurs ; l'application
-- ne le détient jamais. Jusqu'à 4 moyens par événement :
--   orange_money / mtn_momo : numéro (9 chiffres, Cameroun) et nom du titulaire ;
--   mtn_marchand            : code marchand MoMoPay (le seul code documenté avec le montant,
--                             *126*4*code*montant#) ;
--   lien                    : lien de paiement https (Wave, PayPal, Stripe, Lydia…) ;
--   iban                    : IBAN et nom du titulaire.
-- Durcissements : accès refusé si l'événement n'existe pas ; entrées bornées avant tout
-- traitement (codes, noms, textes).
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists dons_moyens jsonb;
alter table public.contributions add column if not exists moyen text;
do $$ begin
  alter table public.contributions add constraint contributions_moyen check (moyen is null or moyen in ('orange_money', 'mtn_momo', 'mtn_marchand', 'lien', 'iban'));
exception when duplicate_object then null; end $$;

-- ---------- Durcissement : événement inexistant = accès refusé ----------
create or replace function public._exiger_acces_evenement(p_evenement uuid, p_code text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_vis text; v_code text;
begin
  select e.visibilite, e.code_invitation into v_vis, v_code from public.evenements e where e.id = p_evenement;
  if v_vis is null then raise exception 'Événement introuvable'; end if;
  if v_vis = 'prive' and (v_code is null or left(coalesce(p_code, ''), 64) <> v_code) then
    raise exception 'Cet événement est privé : utilisez le lien d''invitation reçu des organisateurs.';
  end if;
end $$;
revoke all on function public._exiger_acces_evenement(uuid, text) from public, anon, authenticated;


-- Activité inconnue : la fonction d'inscription répond elle-même (message habituel) ;
-- le contrôle d'accès ne joue que pour une activité qui existe.
create or replace function public.creer_participation_activite(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid;
begin
  begin select a.evenement_id into v_ev from public.activites a where a.id = (p ->> 'activite_id')::uuid;
  exception when others then v_ev := null; end;
  if v_ev is not null then perform public._exiger_acces_evenement(v_ev, p ->> 'invitation'); end if;
  return public._creer_participation_activite_v048((p - 'invitation') || jsonb_build_object('email', public._email_inscription(p)));
end $$;
revoke all on function public.creer_participation_activite(jsonb) from public, anon, authenticated;
grant execute on function public.creer_participation_activite(jsonb) to anon, authenticated;

-- ---------- Moyens de paiement : contrôle et forme unique ----------
create or replace function public._moyens_paiement(p jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare m jsonb; v_res jsonb := '[]'::jsonb; v_type text; v_val text; v_tit text;
begin
  if p is null or jsonb_typeof(p) = 'null' then return '[]'::jsonb; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 4 then raise exception 'Au plus 4 moyens de paiement.'; end if;
  for m in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(m) <> 'object' then raise exception 'Moyen de paiement invalide'; end if;
    v_type := left(coalesce(m ->> 'type', ''), 20);
    v_val := btrim(left(coalesce(m ->> 'valeur', ''), 400));
    v_tit := nullif(btrim(regexp_replace(left(coalesce(m ->> 'titulaire', ''), 200), '[[:cntrl:]]', ' ', 'g')), '');
    if v_tit is not null and char_length(v_tit) > 80 then raise exception 'Nom du titulaire : 80 caractères au plus.'; end if;
    if v_type in ('orange_money', 'mtn_momo') then
      v_val := regexp_replace(v_val, '[\s.+-]', '', 'g');
      if v_val ~ '^237[0-9]{9}$' then v_val := substr(v_val, 4); end if;
      if v_val !~ '^6[0-9]{8}$' then raise exception 'Numéro Mobile Money : 9 chiffres commençant par 6 (Cameroun).'; end if;
    elsif v_type = 'mtn_marchand' then
      v_val := regexp_replace(v_val, '\s', '', 'g');
      if v_val !~ '^[0-9]{4,8}$' then raise exception 'Code marchand MoMoPay : 4 à 8 chiffres.'; end if;
    elsif v_type = 'lien' then
      if v_val !~ '^https://[^\s/@]+\.[^\s]{2,250}$' then raise exception 'Lien de paiement : adresse complète commençant par https://'; end if;
    elsif v_type = 'iban' then
      v_val := upper(regexp_replace(v_val, '\s', '', 'g'));
      if v_val !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$' then raise exception 'IBAN invalide.'; end if;
    else
      raise exception 'Moyen de paiement inconnu';
    end if;
    v_res := v_res || jsonb_build_array(jsonb_build_object('type', v_type, 'valeur', v_val, 'titulaire', v_tit));
  end loop;
  return v_res;
end $$;
revoke all on function public._moyens_paiement(jsonb) from public, anon, authenticated;

drop function if exists public.org_modifier_dons(uuid, boolean, text, text);
create or replace function public.org_modifier_dons(p_evenement uuid, p_actifs boolean, p_devise text, p_instructions text, p_moyens jsonb default null)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_ins text := nullif(btrim(regexp_replace(left(coalesce(p_instructions, ''), 1000), '[\x01-\x09\x0B-\x1F\x7F]', ' ', 'g')), '');
        v_dev text := upper(btrim(left(coalesce(p_devise, ''), 8)));
        v_moy jsonb := public._moyens_paiement(p_moyens);
begin
  if v_ins is not null and char_length(v_ins) > 500 then raise exception 'Instructions : 500 caractères au plus.'; end if;
  if coalesce(p_actifs, false) then
    if v_dev not in ('XAF', 'XOF', 'EUR', 'USD', 'CDF', 'GBP', 'CHF', 'CAD') then raise exception 'Choisissez la devise des dons.'; end if;
    if jsonb_array_length(v_moy) = 0 and (v_ins is null or char_length(v_ins) < 5) then
      raise exception 'Ajoutez au moins un moyen de paiement (ou expliquez comment verser le don).';
    end if;
  end if;
  update public.evenements set dons_actifs = coalesce(p_actifs, false), dons_devise = nullif(v_dev, ''), dons_instructions = v_ins,
         dons_moyens = case when jsonb_array_length(v_moy) = 0 then null else v_moy end
   where id = p_evenement;
  perform public._odyris_log('organisateur_dons', p_evenement::text, jsonb_build_object('role', v_role, 'actifs', coalesce(p_actifs, false), 'moyens', jsonb_array_length(v_moy)));
end $$;
revoke all on function public.org_modifier_dons(uuid, boolean, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.org_modifier_dons(uuid, boolean, text, text, jsonb) to authenticated;

-- ---------- Fiche publique de l'événement : moyens de paiement (événement privé, dons ouverts) ----------
drop function if exists public._evenements_vue(text);
create function public._evenements_vue(p_code text)
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid, lien_whatsapp text, raccourci text, categories jsonb,
               visibilite text, dons_actifs boolean, dons_devise text, dons_instructions text, dons_moyens jsonb)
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
         case when e.visibilite = 'prive' and e.dons_actifs then e.dons_instructions end,
         case when e.visibilite = 'prive' and e.dons_actifs then coalesce(e.dons_moyens, '[]'::jsonb) end
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
     and ((p_code is null and e.visibilite = 'public')
          or (p_code is not null and e.visibilite = 'prive' and e.code_invitation = p_code))
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public._evenements_vue(text) from public, anon, authenticated;

create or replace function public.evenement_invitation(p_code text)
returns setof jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(v) from public._evenements_vue(lower(btrim(left(coalesce(p_code, ''), 64)))) v
   where lower(btrim(left(coalesce(p_code, ''), 64))) ~ '^[a-z0-9]{24}$';
$$;
revoke all on function public.evenement_invitation(text) from public, anon, authenticated;
grant execute on function public.evenement_invitation(text) to anon, authenticated;

create or replace function public.espace_public(p_slug text, p_code text default null)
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
     and (e.visibilite = 'public' or (e.code_invitation is not null and e.code_invitation = lower(btrim(left(coalesce(p_code, ''), 64)))));
$$;
revoke all on function public.espace_public(text, text) from public;
grant execute on function public.espace_public(text, text) to anon, authenticated;

create or replace function public.org_tableau(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_tableau_v058(p_evenement); e public.evenements;
begin
  select * into e from public.evenements x where x.id = p_evenement;
  r := jsonb_set(r, '{evenement,categories}', coalesce(public._categories_publiques(p_evenement, e.categories), '[]'::jsonb));
  return jsonb_set(r, '{evenement}', (r -> 'evenement') || jsonb_build_object(
    'visibilite', e.visibilite,
    'code_invitation', case when e.visibilite = 'prive' then e.code_invitation end,
    'dons_actifs', e.dons_actifs, 'dons_devise', e.dons_devise, 'dons_instructions', e.dons_instructions,
    'dons_moyens', coalesce(e.dons_moyens, '[]'::jsonb)));
end $$;
revoke all on function public.org_tableau(uuid) from public, anon, authenticated;
grant execute on function public.org_tableau(uuid) to authenticated;

-- ---------- Don déclaré : moyen choisi, entrées bornées ----------
create or replace function public.declarer_contribution(p jsonb)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid := public._evenement_de(p); e public.evenements;
        v_nom text := btrim(regexp_replace(left(coalesce(p ->> 'nom', ''), 200), '[[:cntrl:]]', ' ', 'g'));
        v_msg text := nullif(btrim(regexp_replace(left(coalesce(p ->> 'message', ''), 600), '[[:cntrl:]]', ' ', 'g')), '');
        v_moyen text := nullif(left(coalesce(p ->> 'moyen', ''), 20), '');
        v_montant numeric;
begin
  select * into e from public.evenements x where x.id = v_ev and x.publie;
  if e.id is null or e.visibilite <> 'prive' or not e.dons_actifs or e.dons_devise is null then raise exception 'Les dons ne sont pas ouverts pour cet événement.'; end if;
  perform public._exiger_acces_evenement(v_ev, p ->> 'invitation');
  begin v_montant := round(left(p ->> 'montant', 20)::numeric, 2); exception when others then v_montant := null; end;
  if v_montant is null or v_montant <= 0 or v_montant > 100000000 then raise exception 'Montant invalide.'; end if;
  if char_length(v_nom) not between 1 and 80 then raise exception 'Indiquez votre nom (80 caractères au plus).'; end if;
  if v_msg is not null and char_length(v_msg) > 300 then raise exception 'Message : 300 caractères au plus.'; end if;
  if v_moyen is not null and not exists (select 1 from jsonb_array_elements(coalesce(e.dons_moyens, '[]'::jsonb)) m where m ->> 'type' = v_moyen) then
    v_moyen := null;
  end if;
  perform pg_advisory_xact_lock(hashtext('contributions:' || v_ev::text));
  if (select count(*) from public.contributions c where c.evenement_id = v_ev and c.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Beaucoup de dons en ce moment : réessayez dans un instant.';
  end if;
  if (select count(*) from public.contributions c where c.evenement_id = v_ev) >= 2000 then
    raise exception 'Nombre maximal de dons atteint pour cet événement.';
  end if;
  insert into public.contributions (evenement_id, nom, montant, devise, message, moyen)
  values (v_ev, v_nom, v_montant, e.dons_devise, v_msg, v_moyen);
end $$;
revoke all on function public.declarer_contribution(jsonb) from public, anon, authenticated;
grant execute on function public.declarer_contribution(jsonb) to anon, authenticated;

create or replace function public.org_contributions(p_evenement uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']); v_res jsonb;
begin
  select jsonb_build_object(
    'lignes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'created_at', c.created_at, 'nom', c.nom, 'montant', c.montant,
                 'devise', c.devise, 'message', c.message, 'moyen', c.moyen, 'recue', c.recue, 'recue_le', c.recue_le) order by c.created_at desc)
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

-- ---------- Durcissement : catégories, textes bornés avant traitement ----------
create or replace function public.org_modifier_categories(p_evenement uuid, p_categories jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        c jsonb; v_res jsonb := '[]'::jsonb; v_ids text[] := '{}'; v_id text; v_nom text; v_desc text;
        v_places integer; v_pers integer; v_reste text;
begin
  if p_categories is not null and jsonb_typeof(p_categories) <> 'array' then raise exception 'Catégories invalides'; end if;
  if p_categories is not null and jsonb_array_length(p_categories) > 8 then raise exception 'Au plus 8 catégories par événement.'; end if;
  for c in select * from jsonb_array_elements(coalesce(p_categories, '[]'::jsonb)) loop
    if jsonb_typeof(c) <> 'object' then raise exception 'Catégorie invalide'; end if;
    v_id := lower(btrim(coalesce(c ->> 'id', '')));
    v_nom := btrim(regexp_replace(left(coalesce(c ->> 'nom', ''), 200), '[[:cntrl:]]', ' ', 'g'));
    v_desc := nullif(btrim(regexp_replace(left(coalesce(c ->> 'description', ''), 400), '[[:cntrl:]]', ' ', 'g')), '');
    if v_id !~ '^[a-z0-9-]{1,30}$' or v_id = any (v_ids) then raise exception 'Identifiant de catégorie invalide ou en double'; end if;
    if char_length(v_nom) not between 1 and 40 then raise exception 'Nom de catégorie : 1 à 40 caractères.'; end if;
    if v_desc is not null and char_length(v_desc) > 120 then raise exception 'Description de catégorie : 120 caractères au plus.'; end if;
    begin
      v_places := nullif(c ->> 'places', '')::integer;
      v_pers := nullif(c ->> 'personnes', '')::integer;
    exception when others then raise exception 'Places et personnes : des nombres entiers.'; end;
    if v_places is not null and v_places not between 1 and 100000 then raise exception 'Places d''une catégorie : de 1 à 100 000.'; end if;
    if v_pers is not null and v_pers not between 1 and 20 then raise exception 'Personnes par billet : de 1 à 20.'; end if;
    v_ids := v_ids || v_id;
    v_res := v_res || jsonb_build_array(jsonb_build_object('id', v_id, 'nom', v_nom, 'description', v_desc, 'places', v_places, 'personnes', v_pers));
  end loop;
  select string_agg(distinct coalesce(x.categorie, ''), ', ') into v_reste from public.participations x
   where x.evenement_id = p_evenement and x.statut <> 'annule' and x.categorie is not null and not (x.categorie = any (v_ids));
  if v_reste is not null then
    raise exception 'Impossible de retirer une catégorie qui a des inscrits (%). Renommez-la plutôt.', v_reste;
  end if;
  update public.evenements set categories = case when jsonb_array_length(v_res) = 0 then null else v_res end where id = p_evenement;
  perform public._odyris_log('organisateur_categories', p_evenement::text, jsonb_build_object('role', v_role, 'nombre', jsonb_array_length(v_res)));
  return v_res;
end $$;
revoke all on function public.org_modifier_categories(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_modifier_categories(uuid, jsonb) to authenticated;
