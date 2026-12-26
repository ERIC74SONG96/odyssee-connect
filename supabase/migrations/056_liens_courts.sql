-- =====================================================================
-- 056 · Liens courts des événements
-- =====================================================================
-- Demande de Gédéon (26/12) : raccourcir les liens partagés. Le responsable ou
-- l'administrateur de l'organisation (ou l'équipe de la plateforme) choisit un nom court
-- pour son événement, par exemple « cmci27 » :
--     https://inscription.odyssee-env.com/e/cmci27
-- Règles : 3 à 20 caractères, lettres minuscules et chiffres seulement, unique, différent
-- du nom (slug) de tout autre événement et des mots réservés. L'ancien lien reste valable.
-- La liste publique renvoie ce nom court (evenements_publics, un champ de plus en fin).
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists raccourci text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'evenements_raccourci_format') then
    alter table public.evenements add constraint evenements_raccourci_format
      check (raccourci is null or raccourci ~ '^[a-z0-9]{3,20}$');
  end if;
end $$;
create unique index if not exists evenements_raccourci_unique on public.evenements (raccourci) where raccourci is not null;

create or replace function public.org_modifier_raccourci(p_evenement uuid, p_raccourci text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        v_r text := nullif(lower(btrim(coalesce(p_raccourci, ''))), '');
begin
  if v_r is not null then
    if v_r !~ '^[a-z0-9]{3,20}$' then
      raise exception 'Lien court : 3 à 20 caractères, lettres minuscules et chiffres seulement (sans espace ni accent).';
    end if;
    if v_r = any (array['admin','api','app','aide','billet','billets','compte','connexion','contact','e','evenement','evenements',
                        'images','icons','js','css','odyris','odyssee','officiel','organisateur','profil','support','test','www']) then
      raise exception 'Ce lien court est réservé : choisissez-en un autre.';
    end if;
    perform pg_advisory_xact_lock(hashtext('raccourcis-evenements'));
    if exists (select 1 from public.evenements where raccourci = v_r and id <> p_evenement)
       or exists (select 1 from public.evenements where slug = v_r and id <> p_evenement) then
      raise exception 'Ce lien court est déjà pris : choisissez-en un autre.';
    end if;
  end if;
  update public.evenements set raccourci = v_r where id = p_evenement;
  if not found then raise exception 'Événement introuvable'; end if;
  perform public._odyris_log('organisateur_lien_court', p_evenement::text, jsonb_build_object('par', v_role, 'raccourci', v_r));
  return v_r;
end $$;
revoke all on function public.org_modifier_raccourci(uuid, text) from public, anon, authenticated;
grant execute on function public.org_modifier_raccourci(uuid, text) to authenticated;

drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid, lien_whatsapp text, raccourci text)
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
         e.raccourci
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;
