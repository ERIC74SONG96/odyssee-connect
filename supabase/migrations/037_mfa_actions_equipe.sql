-- =====================================================================
-- 037 · Double authentification obligatoire pour les actions sensibles
--       de l'équipe dans l'application (argent et données personnelles)
-- =====================================================================
-- Avant : valider / refuser un paiement, annuler une inscription, valider /
-- annuler un don, changer le statut d'une commande, modifier le Fonds et
-- effacer les coordonnées ne demandaient qu'un compte de l'équipe. Odyris
-- exigeait déjà la double authentification pour les mêmes actions : l'appli
-- en était le contournement.
-- Maintenant : chacune exige un membre de l'équipe ET un code de double
-- authentification présenté depuis moins de 15 minutes (même règle qu'Odyris).
-- Méthode : chaque fonction existante est renommée « _<nom>_coeur » (corps
-- STRICTEMENT inchangé, plus appelable par les comptes) et remplacée par une
-- enveloppe de même nom et même signature qui vérifie puis délègue. Les
-- fonctions Odyris qui appellent ces fonctions passent par l'enveloppe (elles
-- exigent déjà la même double authentification). Relançable.
-- =====================================================================
create or replace function public._exiger_staff_mfa() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._exiger_staff();                 -- d'abord : membre de l'équipe
  perform public._odyris_exiger_mfa_fraiche(15);  -- puis : code présenté depuis moins de 15 min
end $$;
revoke all on function public._exiger_staff_mfa() from public, anon, authenticated;

-- valider_paiement
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_valider_paiement_coeur') then
    alter function public.valider_paiement(uuid) rename to _valider_paiement_coeur;
  end if;
end $$;
revoke all on function public._valider_paiement_coeur(uuid) from public, anon, authenticated;
create or replace function public.valider_paiement(p_id uuid) returns integer
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  return public._valider_paiement_coeur(p_id);
end $$;
revoke all on function public.valider_paiement(uuid) from public, anon;
grant execute on function public.valider_paiement(uuid) to authenticated;

-- refuser_paiement
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_refuser_paiement_coeur') then
    alter function public.refuser_paiement(uuid, text) rename to _refuser_paiement_coeur;
  end if;
end $$;
revoke all on function public._refuser_paiement_coeur(uuid, text) from public, anon, authenticated;
create or replace function public.refuser_paiement(p_id uuid, p_motif text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._refuser_paiement_coeur(p_id, p_motif);
end $$;
revoke all on function public.refuser_paiement(uuid, text) from public, anon;
grant execute on function public.refuser_paiement(uuid, text) to authenticated;

-- annuler_inscription
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_annuler_inscription_coeur') then
    alter function public.annuler_inscription(uuid) rename to _annuler_inscription_coeur;
  end if;
end $$;
revoke all on function public._annuler_inscription_coeur(uuid) from public, anon, authenticated;
create or replace function public.annuler_inscription(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._annuler_inscription_coeur(p_id);
end $$;
revoke all on function public.annuler_inscription(uuid) from public, anon;
grant execute on function public.annuler_inscription(uuid) to authenticated;

-- valider_don
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_valider_don_coeur') then
    alter function public.valider_don(uuid) rename to _valider_don_coeur;
  end if;
end $$;
revoke all on function public._valider_don_coeur(uuid) from public, anon, authenticated;
create or replace function public.valider_don(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._valider_don_coeur(p_id);
end $$;
revoke all on function public.valider_don(uuid) from public, anon;
grant execute on function public.valider_don(uuid) to authenticated;

-- annuler_don
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_annuler_don_coeur') then
    alter function public.annuler_don(uuid) rename to _annuler_don_coeur;
  end if;
end $$;
revoke all on function public._annuler_don_coeur(uuid) from public, anon, authenticated;
create or replace function public.annuler_don(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._annuler_don_coeur(p_id);
end $$;
revoke all on function public.annuler_don(uuid) from public, anon;
grant execute on function public.annuler_don(uuid) to authenticated;

-- maj_commande
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_maj_commande_coeur') then
    alter function public.maj_commande(uuid, text) rename to _maj_commande_coeur;
  end if;
end $$;
revoke all on function public._maj_commande_coeur(uuid, text) from public, anon, authenticated;
create or replace function public.maj_commande(p_id uuid, p_statut text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._maj_commande_coeur(p_id, p_statut);
end $$;
revoke all on function public.maj_commande(uuid, text) from public, anon;
grant execute on function public.maj_commande(uuid, text) to authenticated;

-- maj_fonds
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_maj_fonds_coeur') then
    alter function public.maj_fonds(integer, integer) rename to _maj_fonds_coeur;
  end if;
end $$;
revoke all on function public._maj_fonds_coeur(integer, integer) from public, anon, authenticated;
create or replace function public.maj_fonds(p_collecte integer, p_donateurs integer) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  perform public._maj_fonds_coeur(p_collecte, p_donateurs);
end $$;
revoke all on function public.maj_fonds(integer, integer) from public, anon;
grant execute on function public.maj_fonds(integer, integer) to authenticated;

-- anonymiser_inscriptions
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = '_anonymiser_inscriptions_coeur') then
    alter function public.anonymiser_inscriptions() rename to _anonymiser_inscriptions_coeur;
  end if;
end $$;
revoke all on function public._anonymiser_inscriptions_coeur() from public, anon, authenticated;
create or replace function public.anonymiser_inscriptions() returns integer
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public._exiger_staff_mfa();
  return public._anonymiser_inscriptions_coeur();
end $$;
revoke all on function public.anonymiser_inscriptions() from public, anon;
grant execute on function public.anonymiser_inscriptions() to authenticated;
