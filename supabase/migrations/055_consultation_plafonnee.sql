-- =====================================================================
-- 055 · Audit de sécurité S12 : consultation d'une inscription plafonnée
-- =====================================================================
-- consulter_inscription(référence, téléphone) n'avait aucune limite d'essais : une personne
-- qui connaît un numéro pouvait tenter des références à volonté. Désormais :
--   - au plus 10 essais infructueux par numéro et par heure ;
--   - seuls les essais infructueux sont notés (empreinte du numéro, jamais le numéro lui-même),
--     et effacés après 24 h (table lisible par personne, pas même l'équipe).
--   Pas de plafond global : il permettrait à un tiers de bloquer la consultation pour tout le monde.
-- Même signature et même résultat qu'en 005. Non destructif, relançable.
-- =====================================================================

create table if not exists public.tentatives_consultation (
  id       bigint generated always as identity primary key,
  tel_hash text not null,
  le       timestamptz not null default now()
);
create index if not exists tentatives_consultation_tel_le on public.tentatives_consultation (tel_hash, le);
create index if not exists tentatives_consultation_le on public.tentatives_consultation (le);
alter table public.tentatives_consultation enable row level security;
revoke all on public.tentatives_consultation from public, anon, authenticated;

create or replace function public.consulter_inscription(p_reference text, p_telephone text)
returns table (reference text, prenom text, nom text, distance text, categorie text, montant integer,
               don integer, statut text, dossard integer, retire boolean, created_at timestamptz, taille_tshirt text,
               paiement_avant timestamptz, motif_refus text)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_h text := md5('odc-consultation|' || coalesce(public._chiffres(p_telephone), ''));
        v_n integer;
begin
  -- un seul essai à la fois par numéro : des envois simultanés ne dépassent pas le plafond
  perform pg_advisory_xact_lock(hashtext('consultation-' || v_h));
  if (select count(*) from public.tentatives_consultation t where t.tel_hash = v_h and t.le > now() - interval '1 hour') >= 10 then
    raise exception 'Trop d''essais : réessayez dans une heure ou contactez l''organisation.';
  end if;
  return query
    select i.reference, i.prenom, i.nom, i.distance, i.categorie, i.montant, i.don, i.statut,
           i.dossard, i.retire, i.created_at, i.taille_tshirt, i.paiement_avant, i.motif_refus
      from public.inscriptions i
     where i.reference = upper(btrim(p_reference))
       and public._chiffres(i.telephone) = public._chiffres(p_telephone)
     limit 1;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    insert into public.tentatives_consultation (tel_hash) values (v_h);
    delete from public.tentatives_consultation t where t.le < now() - interval '1 day';
  end if;
end $$;
revoke all on function public.consulter_inscription(text, text) from public;
grant execute on function public.consulter_inscription(text, text) to anon, authenticated;
