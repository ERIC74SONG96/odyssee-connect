-- =====================================================================
-- 026 · Une organisation crée elle-même ses événements (webinaires…)
-- =====================================================================
-- Besoin : le CMCI (et toute organisation partenaire active) doit pouvoir
-- créer un webinaire en ligne, y mettre son lien Zoom / Meet / Teams, et le
-- partager. Les invités ouvrent l'événement dans l'appli, s'inscrivent, puis
-- touchent « Rejoindre le webinaire ».
-- Droits : responsable (owner) ou administrateur (admin) de l'organisation,
-- ou équipe Odyssée. L'organisation doit être active (validée par L'Odyssée) ;
-- l'événement est alors publié tout de suite. L'équipe Odyssée peut le
-- dépublier depuis sa console.
-- Lien de visio : jamais public. Il n'est renvoyé qu'à une personne inscrite
-- (jeton de son billet), et seulement jusqu'à la fin de validité des billets
-- (025). Ouvrir le lien compte comme présence (arrivee_le).
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements
  add column if not exists en_ligne    boolean not null default false,
  add column if not exists lien_visio  text,
  add column if not exists heure_debut time,
  add column if not exists cree_par    uuid references auth.users(id) on delete set null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'evenements_lien_visio_chk') then
    alter table public.evenements add constraint evenements_lien_visio_chk
      check (lien_visio is null or (lien_visio ~ '^https://[^[:space:]/]+\.[^[:space:]]+$' and char_length(lien_visio) <= 500));
  end if;
end $$;
comment on column public.evenements.lien_visio is 'Lien Zoom / Meet / Teams : jamais public, remis aux seules personnes inscrites (lien_visio_participant).';

-- Slug lisible et unique à partir du titre : « webinaire-cmci-ab12 ».
create or replace function public._slug_evenement(p_titre text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_base text; v_slug text;
begin
  v_base := lower(translate(coalesce(p_titre, ''), 'ÀÂÄÁÃÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝàâäáãçéèêëíìîïñóòôöõúùûüýÿ''’',
                                                 'AAAAACEEEEIIIINOOOOOUUUUYaaaaaceeeeiiiinooooouuuuyy  '));
  v_base := trim(both '-' from regexp_replace(v_base, '[^a-z0-9]+', '-', 'g'));
  v_base := left(coalesce(nullif(v_base, ''), 'evenement'), 40);
  v_base := trim(both '-' from v_base);
  loop
    v_slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
    exit when not exists (select 1 from public.evenements where slug = v_slug);
  end loop;
  return v_slug;
end $$;
revoke all on function public._slug_evenement(text) from public, anon, authenticated;

-- ---------- Mes organisations (pour créer un événement) -----------------
create or replace function public.mes_organisations()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'nom', o.nom,
           'role', case when public.est_super_admin() then 'staff' else m.role end) order by o.nom), '[]'::jsonb)
    from public.organisations o
    left join public.membres_organisation m on m.organisation_id = o.id and m.user_id = auth.uid()
   where auth.uid() is not null and o.statut = 'active'
     and (public.est_super_admin() or m.role in ('owner', 'admin'));
$$;
revoke all on function public.mes_organisations() from public, anon, authenticated;
grant execute on function public.mes_organisations() to authenticated;

-- ---------- Créer un événement ------------------------------------------
create or replace function public.org_creer_evenement(p_org uuid, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_type text := coalesce(nullif(btrim(p ->> 'type'), ''), 'webinaire');
        v_en_ligne boolean := coalesce((p ->> 'en_ligne')::boolean, v_type = 'webinaire');
        v_lien text := nullif(btrim(coalesce(p ->> 'lien_visio', '')), '');
        v_date date; v_heure time; v_places integer; v_titre text; v_id uuid; v_slug text;
begin
  if auth.uid() is null or not public._peut_gerer_org(p_org) then
    raise exception 'Accès réservé aux responsables de cette organisation';
  end if;
  if not exists (select 1 from public.organisations where id = p_org and statut = 'active') then
    raise exception 'Organisation introuvable ou suspendue';
  end if;
  if v_type not in ('webinaire', 'conference', 'atelier', 'forum', 'soiree', 'autre') then raise exception 'Type d''événement non pris en charge'; end if;
  -- Un webinaire se fait toujours en ligne (cohérence avec l'appli et le bouton « Rejoindre »).
  if v_type = 'webinaire' and not v_en_ligne then raise exception 'Un webinaire se fait en ligne : choisissez un autre type pour un événement sur place'; end if;
  v_titre := public._texte(p, 'titre', 140, true);
  begin v_date := (p ->> 'date_debut')::date; exception when others then raise exception 'Date invalide'; end;
  if v_date is null then raise exception 'Champ manquant : date'; end if;
  if v_date < current_date then raise exception 'La date est déjà passée'; end if;
  if v_date > current_date + 730 then raise exception 'Date trop lointaine (2 ans au plus)'; end if;
  begin v_heure := nullif(btrim(coalesce(p ->> 'heure_debut', '')), '')::time; exception when others then raise exception 'Heure invalide'; end;
  begin v_places := nullif(btrim(coalesce(p ->> 'places', '')), '')::integer; exception when others then raise exception 'Nombre de places invalide'; end;
  if v_places is not null and (v_places < 1 or v_places > 100000) then raise exception 'Nombre de places invalide'; end if;
  if v_en_ligne then
    if v_lien is null then raise exception 'Ajoutez le lien Zoom, Google Meet ou Teams'; end if;
    if v_lien !~ '^https://[^[:space:]/]+\.[^[:space:]]+$' or char_length(v_lien) > 500 then
      raise exception 'Le lien de visio doit être une adresse https:// complète';
    end if;
  else
    v_lien := null;
    if public._texte(p, 'lieu', 140, false) is null then raise exception 'Indiquez le lieu'; end if;
  end if;
  v_slug := public._slug_evenement(v_titre);
  insert into public.evenements (rubrique, type, titre, resume, description, date_debut, date_fin, date_texte, heure_debut,
                                 lieu, ville, inscription, places, publie, slug, organisation_id, en_ligne, lien_visio, cree_par)
  values ('evenement', v_type, v_titre, public._texte(p, 'resume', 300, false), public._texte(p, 'description', 5000, false),
          v_date, null, public._texte(p, 'date_texte', 80, false), v_heure,
          case when v_en_ligne then 'En ligne' else public._texte(p, 'lieu', 140, false) end,
          case when v_en_ligne then null else public._texte(p, 'ville', 80, false) end,
          'participation', v_places, true, v_slug, p_org, v_en_ligne, v_lien, auth.uid())
  returning id into v_id;
  perform public._odyris_log('organisation_creer_evenement', v_id::text, jsonb_build_object('organisation', p_org, 'type', v_type));
  return jsonb_build_object('id', v_id, 'slug', v_slug);
end $$;
revoke all on function public.org_creer_evenement(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_creer_evenement(uuid, jsonb) to authenticated;

-- ---------- Lien de visio : lecture et modification par l'organisateur --
create or replace function public.org_visio(p_evenement uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
begin
  return (select jsonb_build_object('en_ligne', e.en_ligne, 'lien_visio', e.lien_visio, 'heure_debut', e.heure_debut)
            from public.evenements e where e.id = p_evenement);
end $$;
revoke all on function public.org_visio(uuid) from public, anon, authenticated;
grant execute on function public.org_visio(uuid) to authenticated;

create or replace function public.org_modifier_visio(p_evenement uuid, p_lien text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v_lien text := nullif(btrim(coalesce(p_lien, '')), '');
begin
  if v_lien is not null and (v_lien !~ '^https://[^[:space:]/]+\.[^[:space:]]+$' or char_length(v_lien) > 500) then
    raise exception 'Le lien de visio doit être une adresse https:// complète';
  end if;
  update public.evenements set lien_visio = v_lien, en_ligne = (v_lien is not null) or en_ligne where id = p_evenement;
  perform public._odyris_log('organisateur_modifier_visio', p_evenement::text, jsonb_build_object('role', v_role));
end $$;
revoke all on function public.org_modifier_visio(uuid, text) from public, anon, authenticated;
grant execute on function public.org_modifier_visio(uuid, text) to authenticated;

-- ---------- Lien de visio pour une personne inscrite ---------------------
-- Le jeton est celui du billet (gardé sur le téléphone de l'inscrit). Ouvrir le
-- lien compte comme présence. Réponse identique (null) pour un jeton faux,
-- une inscription annulée ou un événement terminé : rien ne fuit.
create or replace function public.lien_visio_participant(p_evenement uuid, p_jeton text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_p public.participations; v_e public.evenements; v_fin timestamptz;
begin
  if coalesce(p_jeton, '') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('lien', null, 'raison', 'invalide'); end if;
  select * into v_e from public.evenements where id = p_evenement and publie;
  if v_e.id is null or not v_e.en_ligne or v_e.lien_visio is null then return jsonb_build_object('lien', null, 'raison', 'pas_de_lien'); end if;
  select * into v_p from public.participations
   where evenement_id = p_evenement and jeton_hash = public._empreinte(p_jeton) and statut <> 'annule' for update;
  if v_p.id is null then return jsonb_build_object('lien', null, 'raison', 'invalide'); end if;
  v_fin := public._fin_billets(p_evenement);
  if v_fin is not null and now() >= v_fin then return jsonb_build_object('lien', null, 'raison', 'termine'); end if;
  if v_p.arrivee_le is null then
    update public.participations set arrivee_le = now(), statut = 'present' where id = v_p.id;
  end if;
  return jsonb_build_object('lien', v_e.lien_visio, 'raison', null);
end $$;
revoke all on function public.lien_visio_participant(uuid, text) from public;
grant execute on function public.lien_visio_participant(uuid, text) to anon, authenticated;
