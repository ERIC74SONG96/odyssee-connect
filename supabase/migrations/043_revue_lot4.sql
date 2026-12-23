-- =====================================================================
-- 043 · Revue en 100 zones, lot 4 (zones 18 et 83)
-- =====================================================================
-- Quand une déclaration de paiement (inscription ou don) encore en vérification est corrigée
-- avec un autre identifiant de transaction, l'ancienne déclaration n'est plus perdue : elle est
-- gardée dans historique_declarations (opérateur, transaction, date), pour le rapprochement
-- Mobile Money et l'audit. La correction elle-même reste possible (choix de 038).
-- Inscriptions : l'enveloppe de 038 est reprise avec cette trace (verrous inchangés).
-- Dons : nouvelle enveloppe (cœur d'origine renommé, sans droits), verrou par référence.

create table if not exists public.historique_declarations (
  id bigint generated always as identity primary key,
  type text not null check (type in ('inscription', 'don')),
  reference text not null,
  operateur text,
  transaction_id text,
  declare_at timestamptz,
  remplace_le timestamptz not null default now()
);
create index if not exists historique_declarations_ref on public.historique_declarations (reference);
alter table public.historique_declarations enable row level security;
revoke all on table public.historique_declarations from public, anon, authenticated;
-- Non destructif, relançable.
-- =====================================================================

create or replace function public.declarer_paiement(p_reference text, p_telephone text, p_operateur text, p_transaction text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_tel text := public._chiffres(p_telephone); v_res text;
begin
  -- Un seul contrôle à la fois par numéro (deux envois simultanés ne contournent pas la limite)
  perform pg_advisory_xact_lock(hashtext('declaration-tel-' || coalesce(v_tel, '')));
  -- Puis un verrou commun à toutes les déclarations (toujours dans cet ordre : numéro, puis global),
  -- tenu jusqu'à la fin de la transaction : deux numéros différents simultanés ne dépassent pas le plafond horaire
  perform pg_advisory_xact_lock(hashtext('declarations-paiement-global'));
  if (select count(*) from public.inscriptions i
       where public._chiffres(i.telephone) = v_tel
         and i.statut = 'paiement_declare'
         and i.paiement_declare_at > now() - interval '24 hours'
         and i.reference <> upper(btrim(coalesce(p_reference, '')))) >= 3 then
    raise exception 'Trop de paiements déclarés avec ce numéro aujourd''hui. Attendez la vérification de l''équipe ou contactez l''organisation.';
  end if;
  if (select count(*) from public.journal_declarations_paiement j
       where j.declare_at > now() - interval '1 hour') >= 100 then
    raise exception 'Beaucoup de paiements sont en cours de vérification : réessayez dans une heure ou contactez l''organisation.';
  end if;
  -- Zone 83 : une déclaration en vérification corrigée avec une autre transaction est d'abord gardée
  -- dans l'historique (la même transaction renvoyée ne laisse pas de trace : rien n'est remplacé).
  insert into public.historique_declarations (type, reference, operateur, transaction_id, declare_at)
  select 'inscription', i.reference, i.operateur, i.transaction_id, i.paiement_declare_at
    from public.inscriptions i
   where i.reference = upper(btrim(coalesce(p_reference, ''))) and public._chiffres(i.telephone) = v_tel
     and i.statut = 'paiement_declare'
     and (i.operateur is distinct from p_operateur or lower(btrim(coalesce(i.transaction_id, ''))) <> lower(btrim(coalesce(p_transaction, ''))));
  v_res := public._declarer_paiement_coeur(p_reference, p_telephone, p_operateur, p_transaction);
  -- Comptée seulement si le cœur l'a acceptée (sinon l'exception annule tout)
  insert into public.journal_declarations_paiement default values;
  delete from public.journal_declarations_paiement where declare_at < now() - interval '2 days';
  return v_res;
end $$;
revoke all on function public.declarer_paiement(text, text, text, text) from public;
grant execute on function public.declarer_paiement(text, text, text, text) to anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_declarer_don_coeur') then
    alter function public.declarer_don(text, text, text, text) rename to _declarer_don_coeur;
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_declarer_don_coeur') then
    raise exception '043 : _declarer_don_coeur introuvable, migration interrompue';
  end if;
end $$;
revoke all on function public._declarer_don_coeur(text, text, text, text) from public, anon, authenticated;

create or replace function public.declarer_don(p_reference text, p_telephone text, p_operateur text, p_transaction text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  -- Deux envois simultanés pour le même don sont sérialisés avant le contrôle
  perform pg_advisory_xact_lock(hashtext('declaration-don-' || upper(btrim(coalesce(p_reference, '')))));
  insert into public.historique_declarations (type, reference, operateur, transaction_id, declare_at)
  select 'don', d.reference, d.operateur, d.transaction_id, d.paiement_declare_at
    from public.dons d
   where d.reference = upper(btrim(coalesce(p_reference, ''))) and public._chiffres(d.telephone) = public._chiffres(p_telephone)
     and d.statut = 'paiement_declare'
     and (d.operateur is distinct from p_operateur or lower(btrim(coalesce(d.transaction_id, ''))) <> lower(btrim(coalesce(p_transaction, ''))));
  return public._declarer_don_coeur(p_reference, p_telephone, p_operateur, p_transaction);
end $$;
revoke all on function public.declarer_don(text, text, text, text) from public;
grant execute on function public.declarer_don(text, text, text, text) to anon, authenticated;
