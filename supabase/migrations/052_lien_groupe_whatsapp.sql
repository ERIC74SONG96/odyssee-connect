-- =====================================================================
-- 052 · Lien du groupe WhatsApp d'un événement
-- =====================================================================
-- Maquette de la page d'un événement (24/12) : bouton « Rejoindre le groupe
-- WhatsApp de l'événement ». Le responsable ou l'administrateur de
-- l'organisation (ou l'équipe L'Odyssée) enregistre le lien dans l'espace
-- organisateur ; il est rangé dans evenements.modules (clé lien_whatsapp) et
-- renvoyé par la liste publique, seulement s'il a la forme d'un lien WhatsApp
-- (groupe chat.whatsapp.com, chaîne whatsapp.com/channel, ou wa.me).
-- Non destructif, relançable. Même recréation que 051 (un champ de plus en fin).
-- =====================================================================

create or replace function public._lien_whatsapp_valide(p text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p ~ '^https://(chat\.whatsapp\.com/[A-Za-z0-9]{10,40}|(www\.)?whatsapp\.com/channel/[A-Za-z0-9]{10,40}|wa\.me/[0-9]{6,15})/?$';
$$;
revoke all on function public._lien_whatsapp_valide(text) from public, anon, authenticated;

create or replace function public.org_modifier_lien_whatsapp(p_evenement uuid, p_lien text)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        v_lien text := nullif(btrim(coalesce(p_lien, '')), '');
begin
  if v_lien is not null and not public._lien_whatsapp_valide(v_lien) then
    raise exception 'Lien WhatsApp invalide : collez le lien d''invitation du groupe (https://chat.whatsapp.com/…) ou de la chaîne (https://whatsapp.com/channel/…)';
  end if;
  update public.evenements
     set modules = case when v_lien is null then coalesce(modules, '{}'::jsonb) - 'lien_whatsapp'
                        else coalesce(modules, '{}'::jsonb) || jsonb_build_object('lien_whatsapp', v_lien) end
   where id = p_evenement;
  if not found then raise exception 'Événement introuvable'; end if;
  perform public._odyris_log('organisateur_lien_whatsapp', p_evenement::text, jsonb_build_object('par', v_role, 'retire', v_lien is null));
end $$;
revoke all on function public.org_modifier_lien_whatsapp(uuid, text) from public, anon, authenticated;
grant execute on function public.org_modifier_lien_whatsapp(uuid, text) to authenticated;

drop function if exists public.evenements_publics();
create function public.evenements_publics()
returns table (id uuid, rubrique text, type text, titre text, resume text, description text, date_debut date, date_fin date,
               date_texte text, lieu text, ville text, inscription text, lien text, places integer, inscrits integer,
               dechets_kg numeric, arbres integer, sensibilises integer, bilan text, image text, recycles_kg numeric, lat double precision, lng double precision,
               slug text, couleur text, couleur_accent text,
               organisation_slug text, organisation_nom text, mini_app boolean,
               logo_url text, cadre_phrase text, cadre_contact text,
               heure_debut time, inscriptions_fin timestamptz, organisation_id uuid, lien_whatsapp text)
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
         case when public._lien_whatsapp_valide(e.modules ->> 'lien_whatsapp') then e.modules ->> 'lien_whatsapp' end
    from public.evenements e
    left join public.organisations o on o.id = e.organisation_id and o.statut = 'active'
   where e.publie and (e.organisation_id is null or o.id is not null)
   order by e.date_debut nulls last, e.created_at;
$$;
revoke all on function public.evenements_publics() from public;
grant execute on function public.evenements_publics() to anon, authenticated;
