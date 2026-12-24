-- 047 : envoi du billet par e-mail.
--
-- Après une inscription (ou un billet renvoyé par l'organisateur), l'appli demande à la
-- fonction serveur « envoyer-billet » d'envoyer le billet à l'adresse donnée à l'inscription.
-- La fonction serveur (clé de service) appelle _billet_pour_email, qui :
--   - exige la preuve du billet : référence + jeton dont l'empreinte correspond (le jeton
--     n'est jamais stocké ; seule la personne qui vient de recevoir son billet le connaît) ;
--   - refuse un billet annulé ou sans adresse e-mail valable ;
--   - limite les envois : 60 s entre deux envois d'un même billet, 5 envois par billet,
--     3 billets envoyés en 24 h vers une même adresse, 10 envois par heure depuis une même
--     adresse IP, 500 envois par jour au total (anti-spam vers une adresse tierce) ;
--   - sérialise les décisions par adresse e-mail et par IP (verrous transactionnels) : deux
--     envois simultanés ne peuvent pas dépasser un plafond ;
--   - note l'envoi, puis renvoie seulement ce qu'il faut pour écrire l'e-mail.
-- L'adresse e-mail n'est jamais fournie par l'appelant : elle vient de l'inscription.

alter table public.participations
  add column if not exists billet_email_le timestamptz,
  add column if not exists billet_email_nb integer not null default 0;

-- Journal des envois (empreintes seulement : ni adresse ni IP en clair). Purgé après 2 jours.
create table if not exists public.billets_email_envois (
  id         bigint generated always as identity primary key,
  le         timestamptz not null default now(),
  email_hash text not null,
  ip_hash    text
);
create index if not exists billets_email_envois_email_idx on public.billets_email_envois (email_hash, le);
create index if not exists billets_email_envois_ip_idx on public.billets_email_envois (ip_hash, le) where ip_hash is not null;
create index if not exists billets_email_envois_le_idx on public.billets_email_envois (le);
alter table public.billets_email_envois enable row level security;
revoke all on table public.billets_email_envois from public, anon, authenticated;

drop function if exists public._billet_pour_email(text, text);
create or replace function public._billet_pour_email(p_reference text, p_jeton text, p_ip text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v public.participations; v_e public.evenements; v_mail text; v_hmail text; v_hip text; v_n integer;
begin
  if coalesce(p_jeton, '') !~ '^[0-9a-f]{64}$' or upper(coalesce(p_reference, '')) !~ '^PAR-[A-Z0-9]{4,12}$' then
    return jsonb_build_object('ok', false, 'raison', 'invalide');
  end if;
  select * into v from public.participations
   where reference = upper(p_reference) and jeton_hash = public._empreinte(p_jeton) for update;
  if not found or v.statut = 'annule' then return jsonb_build_object('ok', false, 'raison', 'invalide'); end if;
  v_mail := lower(btrim(coalesce(v.email, '')));
  if v_mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_mail) > 254 then
    return jsonb_build_object('ok', false, 'raison', 'sans_email');
  end if;
  if v.billet_email_nb >= 5 then return jsonb_build_object('ok', false, 'raison', 'limite'); end if;
  if v.billet_email_le is not null and v.billet_email_le > now() - interval '60 seconds' then
    return jsonb_build_object('ok', false, 'raison', 'trop_tot');
  end if;
  v_hmail := public._empreinte('mail:' || v_mail);
  v_hip := case when nullif(btrim(coalesce(p_ip, '')), '') is null then null else public._empreinte('ip:' || btrim(p_ip)) end;
  -- Verrous dans un ordre fixe (global, adresse, IP) : décisions sérialisées, sans interblocage.
  perform pg_advisory_xact_lock(hashtextextended('billet_email:global', 0));
  perform pg_advisory_xact_lock(hashtextextended('billet_email:' || v_hmail, 0));
  if v_hip is not null then perform pg_advisory_xact_lock(hashtextextended('billet_email:' || v_hip, 0)); end if;
  delete from public.billets_email_envois where le < now() - interval '2 days';
  select count(*) into v_n from public.billets_email_envois where le > now() - interval '24 hours';
  if v_n >= 500 then return jsonb_build_object('ok', false, 'raison', 'limite'); end if;
  select count(*) into v_n from public.billets_email_envois where email_hash = v_hmail and le > now() - interval '24 hours';
  if v_n >= 3 then return jsonb_build_object('ok', false, 'raison', 'limite'); end if;
  if v_hip is not null then
    select count(*) into v_n from public.billets_email_envois where ip_hash = v_hip and le > now() - interval '1 hour';
    if v_n >= 10 then return jsonb_build_object('ok', false, 'raison', 'limite'); end if;
  end if;
  select * into v_e from public.evenements where id = v.evenement_id;
  insert into public.billets_email_envois (email_hash, ip_hash) values (v_hmail, v_hip);
  update public.participations set billet_email_le = now(), billet_email_nb = billet_email_nb + 1 where id = v.id;
  return jsonb_build_object('ok', true, 'email', v_mail, 'prenom', v.prenom, 'reference', v.reference,
    'personnes', v.personnes, 'titre', v_e.titre, 'date_texte', v_e.date_texte, 'date_debut', v_e.date_debut,
    'heure_debut', v_e.heure_debut, 'lieu', v_e.lieu, 'ville', v_e.ville);
end $$;

revoke all on function public._billet_pour_email(text, text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public._billet_pour_email(text, text, text) to service_role';
  end if;
end $$;
