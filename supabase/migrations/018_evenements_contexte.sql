-- Migration 018 : contexte d'événement (multi-événements).
-- Ajoute à public.evenements un identifiant d'URL (slug) et des couleurs de thème,
-- pour qu'un événement puisse s'ouvrir via #event/<slug> et mettre l'app à ses couleurs.
-- Non destructif : colonnes nullables, aucune donnée existante invalidée.
-- Le 10 KM reste en vert (couleurs nulles = thème par défaut).

alter table public.evenements
  add column if not exists slug           text unique,
  add column if not exists couleur        text check (couleur is null or couleur ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists couleur_accent text check (couleur_accent is null or couleur_accent ~ '^#[0-9A-Fa-f]{6}$');

comment on column public.evenements.slug           is 'Identifiant d''URL pour l''espace de l''événement (#event/<slug>).';
comment on column public.evenements.couleur        is 'Couleur primaire du thème (hex #RRGGBB) ; null = vert par défaut.';
comment on column public.evenements.couleur_accent is 'Couleur d''accent du thème (hex #RRGGBB) ; null = jaune par défaut.';

-- Backfill : donner un slug à l'événement course existant (le 10 KM).
update public.evenements set slug = '10km-yaounde-2027'
 where inscription = 'course20km' and slug is null;

-- Lecture publique : renvoyer les nouveaux champs.
drop function if exists public.evenements_publics();
create or replace function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text)
language sql stable security definer set search_path = public as $$
  select e.id, e.rubrique, e.type, e.titre, e.resume, e.description, e.date_debut, e.date_fin, e.date_texte, e.lieu, e.ville,
         e.inscription, e.lien, e.places,
         coalesce((select sum(p.personnes) from public.participations p where p.evenement_id = e.id and p.statut <> 'annule'), 0)::integer,
         e.dechets_kg, e.arbres, e.sensibilises, e.bilan, e.image, e.recycles_kg, e.lat, e.lng,
         e.slug, e.couleur, e.couleur_accent
    from public.evenements e
   where e.publie
   order by e.date_debut nulls last, e.created_at;
$$;
