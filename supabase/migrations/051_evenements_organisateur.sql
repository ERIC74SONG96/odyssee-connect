-- =====================================================================
-- 051 · L'organisateur gère son événement : modifier, dupliquer, date limite
-- =====================================================================
-- Revue « 100 défauts » n°2 : points 41 (modifier un événement publié sans
-- passer par L'Odyssée), 42 (dupliquer pour l'édition suivante) et 44 (date
-- limite d'inscription).
--   - evenements.inscriptions_fin : après cette date et heure, plus aucune
--     inscription (contrôle par déclencheur sur participations : toutes les
--     voies d'inscription sont couvertes) ;
--   - org_modifier_evenement : responsable ou administrateur de l'organisation
--     (ou équipe L'Odyssée) ; titre, résumé, description, date, heure, lieu,
--     ville, places, date limite. Pas pour la course (inscription course20km)
--     ni pour un événement sans organisation ;
--   - org_dupliquer_evenement : copie d'un événement de l'organisation à une
--     nouvelle date (mêmes textes, lieu, visuels, places), publiée comme une
--     création (org_creer_evenement) ;
--   - evenements_publics renvoie aussi heure_debut, inscriptions_fin et
--     organisation_id (champs ajoutés à la fin, mêmes droits).
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists inscriptions_fin timestamptz;

-- ---------- Date limite : contrôlée à chaque nouvelle inscription ----------
create or replace function public._inscriptions_ouvertes() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fin timestamptz;
begin
  -- Même verrou que les fonctions d'inscription (033) et que org_modifier_evenement : une date limite
  -- ou un nombre de places modifié en même temps qu'une inscription est toujours pris en compte.
  perform pg_advisory_xact_lock(hashtext('participation-' || new.evenement_id::text));
  select inscriptions_fin into v_fin from public.evenements where id = new.evenement_id;
  if v_fin is not null and clock_timestamp() > v_fin then
    raise exception 'Les inscriptions à cet événement sont closes';
  end if;
  return new;
end $$;
revoke all on function public._inscriptions_ouvertes() from public, anon, authenticated;
drop trigger if exists participations_inscriptions_ouvertes on public.participations;
create trigger participations_inscriptions_ouvertes before insert on public.participations
  for each row execute function public._inscriptions_ouvertes();

-- ---------- Lecture commune des champs modifiables ----------
create or replace function public._lire_date_limite(p jsonb, p_date date) returns timestamptz
language plpgsql immutable set search_path = public, pg_temp as $$
declare v timestamptz;
begin
  if nullif(btrim(coalesce(p ->> 'inscriptions_fin', '')), '') is null then return null; end if;
  begin v := (p ->> 'inscriptions_fin')::timestamptz; exception when others then raise exception 'Date limite d''inscription invalide'; end;
  if p_date is not null and v > (p_date + 1)::timestamptz + interval '12 hours' then
    raise exception 'La date limite d''inscription doit précéder l''événement';
  end if;
  return v;
end $$;
revoke all on function public._lire_date_limite(jsonb, date) from public, anon, authenticated;

-- ---------- Modifier un événement ----------
create or replace function public.org_modifier_evenement(p_evenement uuid, p jsonb)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        v_e public.evenements; v_date date; v_heure time; v_places integer; v_inscrits integer;
begin
  -- Verrou des inscriptions de cet événement (le même que creer_participation, 033) : le nombre d'inscrits
  -- compté plus bas ne peut pas changer avant la fin de la modification.
  perform pg_advisory_xact_lock(hashtext('participation-' || p_evenement::text));
  select * into v_e from public.evenements where id = p_evenement for update;
  if not found then raise exception 'Événement introuvable'; end if;
  if v_e.organisation_id is null or v_e.inscription = 'course20km' then
    raise exception 'Cet événement est géré par L''Odyssée : contactez l''équipe pour le modifier';
  end if;
  begin v_date := (p ->> 'date_debut')::date; exception when others then raise exception 'Date invalide'; end;
  if v_date is null then raise exception 'Champ manquant : date'; end if;
  if v_date <> coalesce(v_e.date_debut, v_date) and v_date < current_date then raise exception 'La date est déjà passée'; end if;
  if v_date > current_date + 730 then raise exception 'Date trop lointaine (2 ans au plus)'; end if;
  begin v_heure := nullif(btrim(coalesce(p ->> 'heure_debut', '')), '')::time; exception when others then raise exception 'Heure invalide'; end;
  begin v_places := nullif(btrim(coalesce(p ->> 'places', '')), '')::integer; exception when others then raise exception 'Nombre de places invalide'; end;
  if v_places is not null and (v_places < 1 or v_places > 100000) then raise exception 'Nombre de places invalide'; end if;
  select coalesce(sum(personnes), 0) into v_inscrits from public.participations where evenement_id = p_evenement and statut <> 'annule';
  if v_places is not null and v_places < v_inscrits then
    raise exception 'Il y a déjà % personnes inscrites : le nombre de places ne peut pas être plus petit', v_inscrits;
  end if;
  if not v_e.en_ligne and public._texte(p, 'lieu', 140, false) is null then raise exception 'Indiquez le lieu'; end if;
  update public.evenements set
    titre = public._texte(p, 'titre', 140, true),
    resume = public._texte(p, 'resume', 300, false),
    description = public._texte(p, 'description', 5000, false),
    date_debut = v_date,
    date_texte = public._texte(p, 'date_texte', 80, false),
    heure_debut = v_heure,
    lieu = case when v_e.en_ligne then 'En ligne' else public._texte(p, 'lieu', 140, false) end,
    ville = case when v_e.en_ligne then null else public._texte(p, 'ville', 80, false) end,
    places = v_places,
    inscriptions_fin = public._lire_date_limite(p, v_date)
  where id = p_evenement;
  perform public._odyris_log('organisateur_modifier_evenement', p_evenement::text, jsonb_build_object('par', v_role));
end $$;
revoke all on function public.org_modifier_evenement(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_modifier_evenement(uuid, jsonb) to authenticated;

-- ---------- Dupliquer un événement (édition suivante) ----------
create or replace function public.org_dupliquer_evenement(p_evenement uuid, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        v_e public.evenements; v_date date; v_heure time; v_titre text; v_id uuid; v_slug text;
begin
  select * into v_e from public.evenements where id = p_evenement;
  if not found then raise exception 'Événement introuvable'; end if;
  if v_e.organisation_id is null or v_e.inscription = 'course20km' then
    raise exception 'Cet événement est géré par L''Odyssée : contactez l''équipe pour le dupliquer';
  end if;
  if not exists (select 1 from public.organisations where id = v_e.organisation_id and statut = 'active') then
    raise exception 'Organisation introuvable ou suspendue';
  end if;
  begin v_date := (p ->> 'date_debut')::date; exception when others then raise exception 'Date invalide'; end;
  if v_date is null then raise exception 'Champ manquant : date'; end if;
  if v_date < current_date then raise exception 'La date est déjà passée'; end if;
  if v_date > current_date + 730 then raise exception 'Date trop lointaine (2 ans au plus)'; end if;
  begin v_heure := coalesce(nullif(btrim(coalesce(p ->> 'heure_debut', '')), '')::time, v_e.heure_debut); exception when others then raise exception 'Heure invalide'; end;
  v_titre := coalesce(public._texte(p, 'titre', 140, false), v_e.titre);
  v_slug := public._slug_evenement(v_titre);
  insert into public.evenements (rubrique, type, titre, resume, description, date_debut, date_fin, date_texte, heure_debut,
                                 lieu, ville, inscription, places, publie, slug, organisation_id, en_ligne, lien_visio, cree_par,
                                 image, logo_url, couleur, couleur_accent, modules, lat, lng)
  values (v_e.rubrique, v_e.type, v_titre, v_e.resume, v_e.description, v_date, null, null, v_heure,
          v_e.lieu, v_e.ville, 'participation', v_e.places, true, v_slug, v_e.organisation_id, v_e.en_ligne, v_e.lien_visio, auth.uid(),
          v_e.image, v_e.logo_url, v_e.couleur, v_e.couleur_accent, coalesce(v_e.modules, '{}'::jsonb), v_e.lat, v_e.lng)
  returning id into v_id;
  perform public._odyris_log('organisateur_dupliquer_evenement', v_id::text, jsonb_build_object('source', p_evenement, 'par', v_role));
  return jsonb_build_object('id', v_id, 'slug', v_slug);
end $$;
revoke all on function public.org_dupliquer_evenement(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_dupliquer_evenement(uuid, jsonb) to authenticated;

-- ---------- Liste publique : heure, date limite, identifiant de l'organisation ----------
drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid)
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
         e.heure_debut, e.inscriptions_fin, o.id
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;
