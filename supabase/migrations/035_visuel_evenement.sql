-- =====================================================================
-- 035 · Visuel « Mon visuel » propre à chaque événement
-- =====================================================================
-- La liste publique des événements renvoie désormais :
--   - logo_url     : logo de l'événement, sinon celui de son organisation
--                    (affiché en haut du visuel partagé sur WhatsApp) ;
--   - cadre_phrase : phrase du bandeau choisie par l'organisateur
--                    (ex. « JE SERAI LÀ ! »), lue dans evenements.modules.
-- Seule cette clé de modules devient publique (liste blanche), nettoyée et
-- limitée à 24 caractères. Aucune donnée personnelle.
-- Le type de retour change : la fonction est recréée (aucune dépendance),
-- avec les mêmes droits (anon, authenticated). Les anciennes versions de
-- l'appli ignorent simplement les deux nouvelles colonnes.
-- =====================================================================
drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text)
language sql stable security definer set search_path = public as $$
  select e.id, e.rubrique, e.type, e.titre, e.resume, e.description, e.date_debut, e.date_fin, e.date_texte, e.lieu, e.ville,
         e.inscription, e.lien, e.places,
         coalesce((select sum(p.personnes) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'), 0)::integer,
         e.dechets_kg, e.arbres, e.sensibilises, e.bilan, e.image, e.recycles_kg, e.lat, e.lng,
         e.slug, coalesce(e.couleur, o.couleur), coalesce(e.couleur_accent, o.couleur_accent),
         o.slug, o.nom, coalesce((e.modules ->> 'mini_app')::boolean, false),
         coalesce(e.logo_url, o.logo_url),
         nullif(left(btrim(regexp_replace(coalesce(e.modules ->> 'cadre_phrase', ''), '[[:cntrl:]]', '', 'g')), 24), '')
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;

-- ---------- Données : soirée du CMCI (demande de l'organisateur, 19/12) ----------
-- Logo servi par l'application elle-même (adresse https://, conforme à la
-- contrainte logo_url) et phrase « JE SERAI LÀ ! ». Sans effet si l'événement
-- n'existe pas ; ne remplace ni un logo ni une phrase déjà choisis.
update public.evenements
   set logo_url = coalesce(logo_url, 'https://inscription.odyssee-env.com/images/logo-cmci.png'),
       modules  = case when coalesce(modules ->> 'cadre_phrase', '') = '' then modules || jsonb_build_object('cadre_phrase', 'JE SERAI LÀ !') else modules end
 where slug = 'cmci-nouvel-an-2027';
