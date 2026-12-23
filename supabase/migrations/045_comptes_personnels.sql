-- =====================================================================
-- 045 · Comptes personnels du public (comme une application normale)
-- =====================================================================
-- Décision de Gédéon (23/12/2026) : chacun crée son compte (e-mail + mot de
-- passe), se connecte sur n'importe quel appareil et retrouve les événements
-- auxquels il est inscrit avec leurs QR codes, et ses inscriptions à la course.
--
-- 1. profils_publics : prénom, nom, téléphone, ville du compte (aucun droit
--    direct ; lecture et écriture par fonctions, pour soi seulement).
-- 2. participations.compte_id / inscriptions.compte_id : à qui appartient
--    l'inscription. Rempli à l'inscription quand la personne est connectée et
--    l'a demandé (p.lier_compte), ou par « rattacher » avec la preuve du billet.
-- 3. billets_comptes : le jeton du QR des billets d'un compte. La base ne
--    gardait que son empreinte (021) ; pour qu'un compte retrouve son QR sur
--    tous ses appareils, le jeton est gardé ici, sans aucun droit direct, et
--    rendu seulement à son propriétaire. Un renvoi de billet par l'organisateur
--    (nouveau jeton) met cette ligne à jour.
-- 4. Fonctions « sur soi-même » : mon_compte, enregistrer_mon_profil,
--    mes_billets, mes_courses, rattacher_billets, rattacher_mes_courses,
--    detacher_mes_inscriptions, supprimer_mon_compte. Un compte sans rien
--    reçoit des listes vides (pas d'erreur).
-- Non destructif, relançable.
-- =====================================================================

-- ---------- 1. Profil du compte ----------
create table if not exists public.profils_publics (
  compte_id  uuid primary key references auth.users(id) on delete cascade,
  prenom     text not null check (char_length(prenom) between 1 and 80),
  nom        text not null check (char_length(nom) between 1 and 80),
  telephone  text check (telephone is null or char_length(telephone) <= 20),
  ville      text check (ville is null or char_length(ville) <= 80),
  maj_le     timestamptz not null default now()
);
alter table public.profils_publics enable row level security;
revoke all on table public.profils_publics from public, anon, authenticated;

-- ---------- 2. À qui appartient une inscription ----------
alter table public.participations add column if not exists compte_id uuid references auth.users(id) on delete set null;
alter table public.inscriptions   add column if not exists compte_id uuid references auth.users(id) on delete set null;
create index if not exists participations_compte_idx on public.participations (compte_id) where compte_id is not null;
create index if not exists inscriptions_compte_idx   on public.inscriptions (compte_id) where compte_id is not null;

-- ---------- 3. Jetons des billets d'un compte ----------
create table if not exists public.billets_comptes (
  participation_id uuid primary key references public.participations(id) on delete cascade,
  compte_id        uuid not null references auth.users(id) on delete cascade,
  jeton            text not null check (jeton ~ '^[0-9a-f]{64}$'),
  maj_le           timestamptz not null default now()
);
create index if not exists billets_comptes_compte_idx on public.billets_comptes (compte_id);
alter table public.billets_comptes enable row level security;
revoke all on table public.billets_comptes from public, anon, authenticated;
comment on table public.billets_comptes is 'Jeton du QR des billets rattachés à un compte (045). Aucun droit direct ; rendu au seul propriétaire par mes_billets().';

-- Le billet d'un compte change de propriétaire ou de jeton : la ligne suit.
-- (Si l'inscription quitte le compte, le jeton gardé est effacé.)
create or replace function public._billets_comptes_suivre() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.compte_id is distinct from old.compte_id then
    delete from public.billets_comptes where participation_id = new.id and compte_id is distinct from new.compte_id;
  end if;
  if new.jeton_hash is distinct from old.jeton_hash then
    -- Nouveau jeton créé ailleurs que par les fonctions de ce fichier : l'ancien
    -- jeton gardé ne correspond plus. On l'efface ; org_renvoyer_billet (plus bas)
    -- réécrit le nouveau juste après.
    delete from public.billets_comptes b where b.participation_id = new.id and public._empreinte(b.jeton) <> coalesce(new.jeton_hash, '');
  end if;
  return new;
end $$;
revoke all on function public._billets_comptes_suivre() from public, anon, authenticated;
drop trigger if exists billets_comptes_suivre on public.participations;
create trigger billets_comptes_suivre after update of compte_id, jeton_hash on public.participations
  for each row execute function public._billets_comptes_suivre();

-- ---------- 4. Inscription à un événement : rattachement au compte ----------
-- creer_billet garde son comportement ; si la personne est connectée et le
-- demande (p.lier_compte = true), le billet est rattaché à son compte.
-- (Pas de rattachement automatique : une équipe qui inscrit quelqu'un à
-- l'entrée depuis son propre compte ne doit pas récupérer ce billet.)
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = '_creer_billet_coeur') then
    alter function public.creer_billet(jsonb) rename to _creer_billet_coeur;
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = '_creer_billet_coeur') then
    raise exception 'Migration 045 : _creer_billet_coeur introuvable après renommage';
  end if;
end $$;
revoke all on function public._creer_billet_coeur(jsonb) from public, anon, authenticated;

create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r jsonb; v_id uuid; v_uid uuid := auth.uid();
begin
  r := public._creer_billet_coeur(p - 'lier_compte');
  if v_uid is not null and coalesce(p ->> 'lier_compte', '') = 'true' and r ? 'jeton' then
    update public.participations set compte_id = v_uid
     where reference = r ->> 'reference' and compte_id is null
     returning id into v_id;
    if v_id is not null then
      insert into public.billets_comptes (participation_id, compte_id, jeton)
      values (v_id, v_uid, r ->> 'jeton')
      on conflict (participation_id) do update set jeton = excluded.jeton, compte_id = excluded.compte_id, maj_le = now();
    end if;
  end if;
  return r;
end $$;
revoke all on function public.creer_billet(jsonb) from public, anon, authenticated;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;

-- Inscription à la course : même principe (p.lier_compte). La fonction publique
-- actuelle est déjà l'enveloppe de 040 (règlement) autour de _creer_inscription_coeur :
-- elle devient _creer_inscription_v040 et la nouvelle enveloppe l'appelle.
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = '_creer_inscription_v040') then
    alter function public.creer_inscription(jsonb) rename to _creer_inscription_v040;
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = '_creer_inscription_v040') then
    raise exception 'Migration 045 : _creer_inscription_v040 introuvable après renommage';
  end if;
end $$;
revoke all on function public._creer_inscription_v040(jsonb) from public, anon, authenticated;

create or replace function public.creer_inscription(p jsonb)
returns table (reference text, montant integer, don integer)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r record; v_uid uuid := auth.uid();
begin
  for r in select * from public._creer_inscription_v040(p - 'lier_compte') loop
    if v_uid is not null and coalesce(p ->> 'lier_compte', '') = 'true' then
      update public.inscriptions i set compte_id = v_uid where i.reference = r.reference and i.compte_id is null;
    end if;
    reference := r.reference; montant := r.montant; don := r.don; return next;
  end loop;
end $$;
revoke all on function public.creer_inscription(jsonb) from public, anon, authenticated;
grant execute on function public.creer_inscription(jsonb) to anon, authenticated;

-- ---------- 5. Renvoi d'un billet par l'organisateur : le compte suit ----------
create or replace function public.org_renvoyer_billet(p_evenement uuid, p_reference text)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v public.participations; v_jeton text;
begin
  select * into v from public.participations
   where evenement_id = p_evenement and reference = upper(btrim(coalesce(p_reference, ''))) for update;
  if v.id is null then raise exception 'Inscription introuvable'; end if;
  if v.statut = 'annule' then raise exception 'Cette inscription est annulée : pas de billet à renvoyer'; end if;
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.participations set jeton_hash = public._empreinte(v_jeton) where id = v.id;
  if v.compte_id is not null then
    insert into public.billets_comptes (participation_id, compte_id, jeton) values (v.id, v.compte_id, v_jeton)
    on conflict (participation_id) do update set jeton = excluded.jeton, compte_id = excluded.compte_id, maj_le = now();
  end if;
  perform public._odyris_log('organisateur_renvoyer_billet', v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
  return jsonb_build_object('reference', v.reference, 'jeton', v_jeton, 'prenom', v.prenom,
    'telephone', v.telephone, 'email', v.email);
end $$;
revoke all on function public.org_renvoyer_billet(uuid, text) from public, anon, authenticated;
grant execute on function public.org_renvoyer_billet(uuid, text) to authenticated;

-- ---------- 6. Fonctions du compte (sur soi-même) ----------
create or replace function public._exiger_compte() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'Connectez-vous à votre compte'; end if;
  return v;
end $$;
revoke all on function public._exiger_compte() from public, anon, authenticated;

create or replace function public.mon_compte()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); p public.profils_publics;
begin
  if v_uid is null then return null; end if;
  select * into p from public.profils_publics where compte_id = v_uid;
  return jsonb_build_object('email', (select email from auth.users where id = v_uid),
    'profil', case when p.compte_id is null then null else jsonb_build_object('prenom', p.prenom, 'nom', p.nom, 'telephone', p.telephone, 'ville', p.ville) end);
end $$;

create or replace function public.enregistrer_mon_profil(p jsonb)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._exiger_compte(); v_tel text := nullif(btrim(coalesce(p ->> 'telephone', '')), '');
begin
  if v_tel is not null and not public._tel_valide(v_tel) then raise exception 'Numéro de téléphone invalide'; end if;
  insert into public.profils_publics (compte_id, prenom, nom, telephone, ville, maj_le)
  values (v_uid, public._texte(p, 'prenom', 80, true), public._texte(p, 'nom', 80, true), v_tel, public._texte(p, 'ville', 80, false), now())
  on conflict (compte_id) do update set prenom = excluded.prenom, nom = excluded.nom, telephone = excluded.telephone,
    ville = excluded.ville, maj_le = now();
end $$;

-- Billets du compte (événements), avec le jeton du QR quand il est connu.
create or replace function public.mes_billets()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'reference', pa.reference, 'prenom', pa.prenom, 'personnes', pa.personnes, 'statut', pa.statut,
      'present', pa.arrivee_le is not null, 'jeton', b.jeton, 'cree_le', pa.created_at,
      'evenement', jsonb_build_object('id', e.id, 'slug', e.slug, 'titre', e.titre, 'date_debut', e.date_debut,
                                      'date_fin', e.date_fin, 'ville', e.ville, 'lieu', e.lieu))
      order by e.date_debut desc nulls last, pa.created_at desc), '[]'::jsonb)
    from public.participations pa
    join public.evenements e on e.id = pa.evenement_id
    left join public.billets_comptes b on b.participation_id = pa.id and b.compte_id = pa.compte_id
   where auth.uid() is not null and pa.compte_id = auth.uid();
$$;

-- Inscriptions du compte à la course.
create or replace function public.mes_courses()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'reference', i.reference, 'prenom', i.prenom, 'nom', i.nom, 'distance', i.distance, 'categorie', i.categorie,
      'montant', i.montant, 'statut', i.statut, 'dossard', i.dossard, 'retire', i.retire, 'cree_le', i.created_at, 'telephone', i.telephone)
      order by i.created_at desc), '[]'::jsonb)
    from public.inscriptions i
   where auth.uid() is not null and i.compte_id = auth.uid();
$$;

-- Rattacher au compte des billets déjà sur l'appareil : preuve = référence + jeton.
-- 20 billets au plus par appel. Un billet déjà rattaché à un AUTRE compte est ignoré.
create or replace function public.rattacher_billets(p jsonb)
returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._exiger_compte(); x jsonb; v public.participations; n integer := 0;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 20 then raise exception 'Liste de billets invalide'; end if;
  for x in select * from jsonb_array_elements(p) loop
    continue when coalesce(x ->> 'jeton', '') !~ '^[0-9a-f]{64}$'
              or upper(btrim(coalesce(x ->> 'reference', ''))) !~ '^PAR-[A-Z0-9]{4,12}$';
    select * into v from public.participations
     where reference = upper(btrim(x ->> 'reference')) and jeton_hash = public._empreinte(x ->> 'jeton') for update;
    continue when v.id is null or (v.compte_id is not null and v.compte_id <> v_uid);
    if v.compte_id is null then
      update public.participations set compte_id = v_uid where id = v.id and compte_id is null;
      continue when not found;   -- propriété non acquise : on n'écrit pas le jeton
    end if;
    insert into public.billets_comptes (participation_id, compte_id, jeton) values (v.id, v_uid, x ->> 'jeton')
    on conflict (participation_id) do update set jeton = excluded.jeton, compte_id = excluded.compte_id, maj_le = now();
    n := n + 1;
  end loop;
  return n;
end $$;

-- Rattacher ses inscriptions à la course : preuve = l'adresse e-mail du compte, CONFIRMÉE
-- (lien reçu par e-mail), identique à celle donnée à l'inscription. Référence et téléphone
-- ne suffisent pas (relectures ChatGPT et Gemini) : ils peuvent être connus d'un tiers.
-- Seules les inscriptions sans compte sont rattachées.
create or replace function public.rattacher_mes_courses()
returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._exiger_compte(); v_mail text; n integer;
begin
  select lower(btrim(u.email)) into v_mail from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_mail is null or v_mail = '' then return 0; end if;
  update public.inscriptions i set compte_id = v_uid
   where i.compte_id is null and i.email is not null and lower(btrim(i.email)) = v_mail;
  get diagnostics n = row_count;
  return n;
end $$;

-- Retirer ses inscriptions du compte (elles restent valides, le QR reste sur les appareils qui l'ont).
create or replace function public.detacher_mes_inscriptions()
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_uid uuid := public._exiger_compte();
begin
  update public.participations set compte_id = null where compte_id = v_uid;
  update public.inscriptions   set compte_id = null where compte_id = v_uid;
  delete from public.billets_comptes where compte_id = v_uid;
end $$;

-- Supprimer son compte (droit à l'effacement) : profil et liens effacés, compte de
-- connexion supprimé. Refusé pour un compte de l'équipe ou responsable d'organisation
-- (à retirer d'abord de l'équipe, pour ne jamais laisser un événement sans responsable).
create or replace function public.supprimer_mon_compte()
returns void language plpgsql volatile security definer set search_path = public, auth, pg_temp as $$
declare v_uid uuid := public._exiger_compte();
begin
  if exists (select 1 from public.staff where user_id = v_uid)
     or exists (select 1 from public.membres_organisation where user_id = v_uid) then
    raise exception 'Ce compte fait partie d''une équipe : demandez d''abord à être retiré de l''équipe';
  end if;
  perform public.detacher_mes_inscriptions();
  delete from public.profils_publics where compte_id = v_uid;
  delete from auth.users where id = v_uid;
end $$;

revoke all on function public.mon_compte() from public, anon, authenticated;
revoke all on function public.enregistrer_mon_profil(jsonb) from public, anon, authenticated;
revoke all on function public.mes_billets() from public, anon, authenticated;
revoke all on function public.mes_courses() from public, anon, authenticated;
revoke all on function public.rattacher_billets(jsonb) from public, anon, authenticated;
revoke all on function public.rattacher_mes_courses() from public, anon, authenticated;
revoke all on function public.detacher_mes_inscriptions() from public, anon, authenticated;
revoke all on function public.supprimer_mon_compte() from public, anon, authenticated;
grant execute on function public.mon_compte() to authenticated;
grant execute on function public.enregistrer_mon_profil(jsonb) to authenticated;
grant execute on function public.mes_billets() to authenticated;
grant execute on function public.mes_courses() to authenticated;
grant execute on function public.rattacher_billets(jsonb) to authenticated;
grant execute on function public.rattacher_mes_courses() to authenticated;
grant execute on function public.detacher_mes_inscriptions() to authenticated;
grant execute on function public.supprimer_mon_compte() to authenticated;
