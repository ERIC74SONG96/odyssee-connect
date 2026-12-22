-- =====================================================================
-- 038 · Course : empêcher de bloquer les places avec de fausses
--       déclarations de paiement
-- =====================================================================
-- Avant : n'importe qui pouvait créer des inscriptions et « déclarer » un
-- paiement imaginaire ; chaque déclaration tenait une place sans limite de
-- temps, jusqu'à la vérification par l'équipe. Quelques dizaines de fausses
-- déclarations suffisaient à afficher « complet ».
-- Maintenant :
--   1. Une déclaration non validée ne tient sa place que 72 heures. Passé ce
--      délai, la place est remise en vente ; la déclaration reste visible et
--      l'équipe peut toujours la valider si le paiement est réel.
--   2. Au plus 3 déclarations par numéro de téléphone sur 24 heures.
--   3. Coupe-circuit : au plus 100 nouvelles déclarations par heure pour tout
--      le site (un afflux de robots est arrêté, un vrai pic reste servi).
-- Méthode : _places_prises redéfinie (même signature) ; declarer_paiement
-- renommée « _declarer_paiement_coeur » (corps inchangé, plus appelable par
-- les comptes) et remplacée par une enveloppe de même nom et signature qui
-- applique 2 et 3 puis délègue. Relançable.
-- =====================================================================
create or replace function public._places_prises()
returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select ((select count(*) from public.inscriptions where statut = 'paye')
        + (select count(*) from public.inscriptions where statut = 'paiement_declare'
                                                       and coalesce(paiement_declare_at, now()) > now() - interval '72 hours')
        + (select count(*) from public.inscriptions where statut = 'en_attente' and paiement_avant > now()))::integer;
$$;

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_declarer_paiement_coeur') then
    alter function public.declarer_paiement(text, text, text, text) rename to _declarer_paiement_coeur;
  end if;
end $$;
revoke all on function public._declarer_paiement_coeur(text, text, text, text) from public, anon, authenticated;

create or replace function public.declarer_paiement(p_reference text, p_telephone text, p_operateur text, p_transaction text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_tel text := public._chiffres(p_telephone);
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
  if (select count(*) from public.inscriptions i
       where i.statut = 'paiement_declare' and i.paiement_declare_at > now() - interval '1 hour') >= 100 then
    raise exception 'Beaucoup de paiements sont en cours de vérification : réessayez dans une heure ou contactez l''organisation.';
  end if;
  return public._declarer_paiement_coeur(p_reference, p_telephone, p_operateur, p_transaction);
end $$;
revoke all on function public.declarer_paiement(text, text, text, text) from public;
grant execute on function public.declarer_paiement(text, text, text, text) to anon, authenticated;
