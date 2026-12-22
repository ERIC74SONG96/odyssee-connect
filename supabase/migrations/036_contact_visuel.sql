-- =====================================================================
-- 036 · Numéro de contact en bas du visuel « Mon visuel »
-- =====================================================================
-- La liste publique des événements renvoie aussi cadre_contact, lu dans
-- evenements.modules (clé publique supplémentaire de la liste blanche) :
-- numéros choisis par l'organisateur pour être affichés publiquement (comme
-- sur son affiche). Nettoyé : seulement chiffres, espaces, + / . - ( ),
-- 48 caractères max. Même recréation que 035 (type de retour modifié,
-- aucune dépendance, mêmes droits). Non destructif pour les données.
-- =====================================================================
drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text)
language sql stable security definer set search_path = public as $$
  select e.id, e.rubrique, e.type, e.titre, e.resume, e.description, e.date_debut, e.date_fin, e.date_texte, e.lieu, e.ville,
         e.inscription, e.lien, e.places,
         coalesce((select sum(p.personnes) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'), 0)::integer,
         e.dechets_kg, e.arbres, e.sensibilises, e.bilan, e.image, e.recycles_kg, e.lat, e.lng,
         e.slug, coalesce(e.couleur, o.couleur), coalesce(e.couleur_accent, o.couleur_accent),
         o.slug, o.nom, coalesce((e.modules ->> 'mini_app')::boolean, false),
         coalesce(e.logo_url, o.logo_url),
         nullif(left(btrim(regexp_replace(coalesce(e.modules ->> 'cadre_phrase', ''), '[[:cntrl:]]', '', 'g')), 24), ''),
         -- contact du visuel : uniquement chiffres, espaces, + / . - ( ) ; 48 caractères max
         nullif(left(btrim(regexp_replace(coalesce(e.modules ->> 'cadre_contact', ''), '[^0-9+ /.()-]', '', 'g')), 48), '')
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;

-- ---------- Données : soirée du CMCI (demande de Gédéon, 22/12) ----------
-- Numéros de l'affiche officielle de la soirée. Sans effet si l'événement
-- n'existe pas ; ne remplace pas un contact déjà choisi.
update public.evenements
   set modules = modules || jsonb_build_object('cadre_contact', '+32 466 14 31 24 / +32 485 07 94 39')
 where slug = 'cmci-nouvel-an-2027' and coalesce(modules ->> 'cadre_contact', '') = '';
