-- =====================================================================
-- 059 · Catégories de billets (revue 2 n°46)
-- =====================================================================
-- L'organisateur (responsable ou administrateur) définit jusqu'à 8 catégories pour
-- son événement : nom, description courte, nombre de places (facultatif) et, pour un
-- pack, un nombre fixe de personnes par billet (ex. « Pack amis » = 3 personnes).
-- À l'inscription, la catégorie est obligatoire si l'événement en a ; le serveur
-- vérifie qu'elle existe, impose la taille du pack et contrôle les places restantes de
-- la catégorie (en plus du plafond général de l'événement). Billets gratuits : aucun
-- prix n'est géré ici.
-- La catégorie apparaît dans la liste publique (places restantes par catégorie), la
-- liste des inscrits, les statistiques et le tableau de l'organisateur.
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists categories jsonb;
alter table public.participations add column if not exists categorie text;
do $$ begin
  alter table public.evenements add constraint evenements_categories_tableau
    check (categories is null or jsonb_typeof(categories) = 'array');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.participations add constraint participations_categorie_format
    check (categorie is null or categorie ~ '^[a-z0-9-]{1,30}$');
exception when duplicate_object then null; end $$;
create index if not exists participations_evenement_categorie on public.participations (evenement_id, categorie);

-- ---------- Catégorie choisie : contrôle et taille du pack -------------------
-- Renvoie les champs d'inscription complétés (personnes du pack, catégorie retenue),
-- ou sans catégorie si l'événement n'en a pas. Verrou par catégorie : deux
-- inscriptions simultanées ne peuvent pas dépasser les places de la catégorie.
create or replace function public._categorie_billet(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_cats jsonb; v_cat jsonb; v_id text := nullif(btrim(coalesce(p ->> 'categorie', '')), ''); v_ev uuid;
        v_n integer; v_pris integer;
begin
  begin v_ev := (p ->> 'evenement_id')::uuid; exception when others then return p - 'categorie'; end;
  select e.categories into v_cats from public.evenements e where e.id = v_ev;
  if v_cats is null or jsonb_typeof(v_cats) <> 'array' or jsonb_array_length(v_cats) = 0 then
    return p - 'categorie';
  end if;
  if v_id is null then raise exception 'Choisissez une catégorie de billet.'; end if;
  select c into v_cat from jsonb_array_elements(v_cats) c where c ->> 'id' = v_id;
  if v_cat is null then raise exception 'Cette catégorie de billet n''existe pas (ou plus) : rechargez la page.'; end if;
  if nullif(v_cat ->> 'personnes', '') is not null then
    v_n := (v_cat ->> 'personnes')::integer;
  else
    begin v_n := greatest(1, least(coalesce((p ->> 'personnes')::integer, 1), 20)); exception when others then v_n := 1; end;
  end if;
  if nullif(v_cat ->> 'places', '') is not null then
    perform pg_advisory_xact_lock(hashtext('categorie:' || v_ev::text || ':' || v_id));
    select coalesce(sum(x.personnes), 0) into v_pris from public.participations x
     where x.evenement_id = v_ev and x.categorie = v_id and x.statut <> 'annule';
    if v_pris + v_n > (v_cat ->> 'places')::integer then
      raise exception 'Il ne reste plus assez de places dans la catégorie « % ».', v_cat ->> 'nom';
    end if;
  end if;
  return p || jsonb_build_object('categorie', v_id, 'personnes', v_n);
end $$;
revoke all on function public._categorie_billet(jsonb) from public, anon, authenticated;

-- Mêmes enveloppes que 053 (plafond par adresse), avec la catégorie.
create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_p jsonb := public._categorie_billet(p); v_email text := public._email_inscription(v_p); r jsonb;
begin
  perform public._limite_billets_adresse(v_p, v_email);
  -- La chaîne interne (021) repasse par creer_participation : la catégorie suit jusque-là
  -- (contrôle refait sous le même verrou, sans effet de bord).
  r := public._creer_billet_v048(v_p || jsonb_build_object('email', v_email));
  if v_p ? 'categorie' then
    update public.participations set categorie = v_p ->> 'categorie' where reference = r ->> 'reference';
  end if;
  return r;
end $$;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_p jsonb := public._categorie_billet(p); v_email text := public._email_inscription(v_p); v_ref text;
begin
  perform public._limite_billets_adresse(v_p, v_email);
  v_ref := public._creer_participation_v048((v_p - 'categorie') || jsonb_build_object('email', v_email));
  if v_p ? 'categorie' then
    update public.participations set categorie = v_p ->> 'categorie' where reference = v_ref;
  end if;
  return v_ref;
end $$;
revoke all on function public.creer_billet(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation(jsonb) from public, anon, authenticated;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;
grant execute on function public.creer_participation(jsonb) to anon, authenticated;

-- ---------- Réglage par l'organisateur ---------------------------------------
-- p_categories : tableau de { id, nom, description, places, personnes } (au plus 8) ;
-- tableau vide ou null = pas de catégories. Une catégorie qui a des inscrits actifs ne
-- peut pas être retirée (on peut la renommer ou changer ses places).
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
    v_nom := btrim(regexp_replace(coalesce(c ->> 'nom', ''), '[[:cntrl:]]', ' ', 'g'));
    v_desc := nullif(btrim(regexp_replace(coalesce(c ->> 'description', ''), '[[:cntrl:]]', ' ', 'g')), '');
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

-- ---------- Places restantes par catégorie --------------------------------
create or replace function public._categories_publiques(p_evenement uuid, p_cats jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when jsonb_typeof(p_cats) = 'array' and jsonb_array_length(p_cats) > 0 then
    (select jsonb_agg(c || jsonb_build_object('restantes',
              case when nullif(c ->> 'places', '') is null then null
                   else greatest(0, (c ->> 'places')::integer - coalesce((select sum(x.personnes) from public.participations x
                          where x.evenement_id = p_evenement and x.categorie = c ->> 'id' and x.statut <> 'annule'), 0)) end)
            order by n)
       from jsonb_array_elements(p_cats) with ordinality as t(c, n)) end;
$$;
revoke all on function public._categories_publiques(uuid, jsonb) from public, anon, authenticated;

-- Liste publique : identique à 056, plus les catégories en dernier champ.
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
         e.raccourci,
         public._categories_publiques(e.id, e.categories)
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;

-- ---------- Espace organisateur : catégories dans le tableau, la liste, les statistiques ----------
do $$ begin
  if not exists (select 1 from pg_proc where proname = '_org_tableau_v058' and pronamespace = 'public'::regnamespace) then
    alter function public.org_tableau(uuid) rename to _org_tableau_v058;
  end if;
  if not exists (select 1 from pg_proc where proname = '_org_inscrits_v058' and pronamespace = 'public'::regnamespace) then
    alter function public.org_inscrits(uuid, text, integer, integer) rename to _org_inscrits_v058;
  end if;
  if not exists (select 1 from pg_proc where proname = '_org_statistiques_v058' and pronamespace = 'public'::regnamespace) then
    alter function public.org_statistiques(uuid, text) rename to _org_statistiques_v058;
  end if;
end $$;
revoke all on function public._org_tableau_v058(uuid) from public, anon, authenticated;
revoke all on function public._org_inscrits_v058(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public._org_statistiques_v058(uuid, text) from public, anon, authenticated;

create or replace function public.org_tableau(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_tableau_v058(p_evenement);
begin
  return jsonb_set(r, '{evenement,categories}',
    coalesce(public._categories_publiques(p_evenement, (select e.categories from public.evenements e where e.id = p_evenement)), '[]'::jsonb));
end $$;
revoke all on function public.org_tableau(uuid) from public, anon, authenticated;
grant execute on function public.org_tableau(uuid) to authenticated;

create or replace function public.org_inscrits(p_evenement uuid, p_recherche text default null,
                                               p_limite integer default 200, p_decalage integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_inscrits_v058(p_evenement, p_recherche, p_limite, p_decalage);
        v_cats jsonb := (select e.categories from public.evenements e where e.id = p_evenement);
begin
  return jsonb_set(r, '{lignes}', coalesce((
    select jsonb_agg(l || jsonb_build_object('categorie',
             (select coalesce((select c ->> 'nom' from jsonb_array_elements(coalesce(v_cats, '[]'::jsonb)) c where c ->> 'id' = x.categorie), x.categorie)
                from public.participations x where x.evenement_id = p_evenement and x.reference = l ->> 'reference'))
           order by n)
      from jsonb_array_elements(r -> 'lignes') with ordinality as t(l, n)), '[]'::jsonb));
end $$;
revoke all on function public.org_inscrits(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.org_inscrits(uuid, text, integer, integer) to authenticated;

create or replace function public.org_statistiques(p_evenement uuid, p_fuseau text default 'Europe/Brussels')
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_statistiques_v058(p_evenement, p_fuseau);
        v_cats jsonb := (select e.categories from public.evenements e where e.id = p_evenement);
begin
  return r || jsonb_build_object('par_categorie', coalesce((
    select jsonb_agg(jsonb_build_object('id', c ->> 'id', 'nom', c ->> 'nom', 'places', c -> 'places',
             'inscriptions', (select count(*) from public.participations x where x.evenement_id = p_evenement and x.categorie = c ->> 'id' and x.statut <> 'annule'),
             'personnes', (select coalesce(sum(x.personnes), 0) from public.participations x where x.evenement_id = p_evenement and x.categorie = c ->> 'id' and x.statut <> 'annule'),
             'presents', (select coalesce(sum(x.personnes), 0) from public.participations x where x.evenement_id = p_evenement and x.categorie = c ->> 'id' and x.statut <> 'annule' and x.arrivee_le is not null))
           order by n)
      from jsonb_array_elements(case when jsonb_typeof(v_cats) = 'array' then v_cats else '[]'::jsonb end) with ordinality as t(c, n)), '[]'::jsonb));
end $$;
revoke all on function public.org_statistiques(uuid, text) from public, anon, authenticated;
grant execute on function public.org_statistiques(uuid, text) to authenticated;
