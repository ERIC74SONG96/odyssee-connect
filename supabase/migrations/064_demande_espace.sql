-- =====================================================================
-- 064 · « Ouvrir mon espace organisateur »
--  · N'importe qui peut envoyer une demande : nom, organisation, e-mail, type d'événement.
--  · Un administrateur de la plateforme l'accepte ou la refuse dans Odyris (double authentification récente).
--  · Accepter crée l'organisation et un lien d'invitation « responsable » réservé à l'adresse du demandeur :
--    le compte n'a de droits qu'après confirmation de cette adresse (règles de 027 et 028, inchangées).
-- Relançable sans erreur. Aucune donnée existante n'est modifiée.
-- =====================================================================

create table if not exists public.demandes_espace (
  id              uuid primary key default gen_random_uuid(),
  reference       text not null unique,
  created_at      timestamptz not null default now(),
  nom             text not null check (char_length(nom) between 1 and 120),
  organisation    text not null check (char_length(organisation) between 2 and 140),
  email           text not null check (email = lower(email) and char_length(email) <= 254),
  type_evenement  text not null check (type_evenement in ('conference', 'formation', 'fete', 'sport', 'hackathon', 'spectacle', 'autre')),
  statut          text not null default 'nouvelle' check (statut in ('nouvelle', 'acceptee', 'refusee')),
  traite_le       timestamptz,
  traite_par      uuid references auth.users(id) on delete set null,
  organisation_id uuid references public.organisations(id) on delete set null
);
create index if not exists demandes_espace_statut_idx on public.demandes_espace (statut, created_at desc);
create index if not exists demandes_espace_email_idx on public.demandes_espace (email, created_at desc);
alter table public.demandes_espace enable row level security;   -- aucune politique : accès par fonctions seulement
revoke all on public.demandes_espace from public, anon, authenticated;

-- Envoi public. Une demande identique encore en attente n'est pas enregistrée deux fois.
create or replace function public.demander_espace(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_nom text; v_org text; v_mail text; v_type text; v_ref text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Demande invalide'; end if;
  v_nom := public._texte(p, 'nom', 120, true); v_org := public._texte(p, 'organisation', 140, true);
  v_mail := lower(btrim(coalesce(p ->> 'email', ''))); v_type := p ->> 'type_evenement';
  if char_length(v_org) < 2 then raise exception 'Indiquez le nom de votre organisation'; end if;
  if char_length(v_mail) > 254 or v_mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if v_type is null or v_type not in ('conference', 'formation', 'fete', 'sport', 'hackathon', 'spectacle', 'autre') then raise exception 'Choisissez le type d''événement'; end if;
  perform pg_advisory_xact_lock(hashtext('demandes-espace'));   -- envois simultanés : les limites restent exactes
  select reference into v_ref from public.demandes_espace
   where email = v_mail and lower(organisation) = lower(v_org) and statut = 'nouvelle' order by created_at desc limit 1;
  if v_ref is not null then return jsonb_build_object('reference', v_ref); end if;
  if (select count(*) from public.demandes_espace where email = v_mail and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de demandes envoyées aujourd''hui avec cette adresse';
  end if;
  if (select count(*) from public.demandes_espace where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Trop de demandes en ce moment : réessayez dans une heure';
  end if;
  v_ref := public._nouvelle_reference('ESP', 'demandes_espace');
  insert into public.demandes_espace (reference, nom, organisation, email, type_evenement) values (v_ref, v_nom, v_org, v_mail, v_type);
  return jsonb_build_object('reference', v_ref);
end $$;
revoke all on function public.demander_espace(jsonb) from public, anon, authenticated;
grant execute on function public.demander_espace(jsonb) to anon, authenticated;

create or replace function public.odyris_demandes_espace(p_statut text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  return coalesce((select jsonb_agg(l order by l ->> 'created_at' desc) from (
    select jsonb_build_object('id', d.id, 'reference', d.reference, 'created_at', d.created_at, 'nom', d.nom, 'organisation', d.organisation,
             'email', d.email, 'type_evenement', d.type_evenement, 'statut', d.statut, 'traite_le', d.traite_le, 'espace', o.nom) as l
      from public.demandes_espace d left join public.organisations o on o.id = d.organisation_id
     where p_statut is null or d.statut = p_statut order by d.created_at desc limit 300) t), '[]'::jsonb);
end $$;
revoke all on function public.odyris_demandes_espace(text) from public, anon, authenticated;
grant execute on function public.odyris_demandes_espace(text) to authenticated;

-- Accepter : l'organisation, l'invitation et le statut sont enregistrés ensemble, ou rien.
-- p : { nom, slug, type }. Le lien n'est montré qu'une fois ; perdu, on en crée un autre dans l'équipe de l'organisation.
create or replace function public.odyris_demande_espace_accepter(p_id uuid, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare d public.demandes_espace; v_nom text; v_slug text := lower(btrim(coalesce(p ->> 'slug', ''))); v_type text := coalesce(nullif(p ->> 'type', ''), 'association');
        v_org uuid; v_jeton text; v_exp timestamptz := now() + interval '14 days'; v_inv uuid;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);
  select * into d from public.demandes_espace where id = p_id for update;
  if d.id is null then raise exception 'Demande introuvable'; end if;
  if d.statut <> 'nouvelle' then raise exception 'Cette demande a déjà été traitée'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);   -- encore fraîche après l'attente éventuelle du verrou
  v_nom := public._texte(p, 'nom', 140, true);
  if char_length(v_nom) < 2 then raise exception 'Indiquez le nom de l''organisation'; end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) not between 2 and 60 or v_slug = 'odyssee' then raise exception 'Adresse invalide : lettres, chiffres et tirets seulement'; end if;
  if v_type not in ('association', 'ecole', 'universite', 'club', 'entreprise', 'institution', 'autre') then raise exception 'Type d''organisation invalide'; end if;
  begin
    insert into public.organisations (slug, nom, type, contact_email) values (v_slug, v_nom, v_type, case when char_length(d.email) <= 120 then d.email end) returning id into v_org;
  exception when unique_violation then raise exception 'Cette adresse est déjà prise : choisissez-en une autre'; end;
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.invitations_equipe (organisation_id, evenement_id, role, jeton_hash, email, cree_par, expire_le)
  values (v_org, null, 'owner', public._empreinte(v_jeton), d.email, auth.uid(), v_exp) returning id into v_inv;
  update public.demandes_espace set statut = 'acceptee', traite_le = now(), traite_par = auth.uid(), organisation_id = v_org where id = d.id;
  perform public._odyris_log('demande_espace_accepter', d.reference, jsonb_build_object('organisation', v_org, 'slug', v_slug, 'invitation', v_inv));
  return jsonb_build_object('organisation', v_nom, 'slug', v_slug, 'email', d.email, 'jeton', v_jeton, 'expire_le', v_exp);
end $$;
revoke all on function public.odyris_demande_espace_accepter(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.odyris_demande_espace_accepter(uuid, jsonb) to authenticated;

create or replace function public.odyris_demande_espace_refuser(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ref text;
begin
  if not public.est_super_admin() then raise exception 'Accès réservé aux administrateurs'; end if;
  perform public._odyris_exiger_mfa_fraiche(15);
  update public.demandes_espace set statut = 'refusee', traite_le = now(), traite_par = auth.uid() where id = p_id and statut = 'nouvelle' returning reference into v_ref;
  if v_ref is null then raise exception 'Demande introuvable ou déjà traitée'; end if;
  perform public._odyris_log('demande_espace_refuser', v_ref, '{}'::jsonb);
end $$;
revoke all on function public.odyris_demande_espace_refuser(uuid) from public, anon, authenticated;
grant execute on function public.odyris_demande_espace_refuser(uuid) to authenticated;
