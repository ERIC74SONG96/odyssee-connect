-- =====================================================================
-- 054 · Audit de sécurité, phase 1 (décembre 2026)
-- =====================================================================
-- S2 : un signalement ne masque plus jamais une publication tout seul. Il est compté
--      et l'équipe décide dans Odyris (la liste admin montre déjà le nombre de signalements).
--      Plafonds : 20 signalements par appareil et par heure, 300 au total par heure.
-- S6 : fonctions des dons retirées du public (le Fonds n'est plus dans l'application
--      depuis le 18/12) ; « j'aime » plafonné à 60 par appareil et par heure ;
--      commandes de la boutique plafonnées (3 par téléphone et par jour, 200 par jour au total).
-- S3 : au plus 500 nouveaux billets par événement et par heure, en plus des 5 billets
--      par adresse (053) : un robot ne peut plus remplir un événement en quelques minutes.
-- Non destructif, relançable.
-- =====================================================================

-- S2 — Signaler : plus de masquage automatique
create or replace function public.signaler(p_publication uuid, p_appareil text)
returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if not public._appareil_valide(p_appareil) then raise exception 'Appareil invalide'; end if;
  perform pg_advisory_xact_lock(hashtext('signalements-global'));
  if (select count(*) from public.signalements where appareil = p_appareil and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.signalements where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Trop de signalements en peu de temps : réessayez plus tard.';
  end if;
  if not exists (select 1 from public.publications where id = p_publication and statut = 'publie') then
    raise exception 'Publication introuvable';
  end if;
  insert into public.signalements (publication_id, appareil) values (p_publication, p_appareil) on conflict do nothing;
end $$;
revoke all on function public.signaler(uuid, text) from public;
grant execute on function public.signaler(uuid, text) to anon, authenticated;

-- S6 — J'aime : plafond par appareil
create or replace function public.aimer(p_publication uuid, p_appareil text)
returns integer language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if not public._appareil_valide(p_appareil) then raise exception 'Appareil invalide'; end if;
  if not exists (select 1 from public.publications where id = p_publication and statut = 'publie') then raise exception 'Publication introuvable'; end if;
  if exists (select 1 from public.reactions where publication_id = p_publication and appareil = p_appareil) then
    delete from public.reactions where publication_id = p_publication and appareil = p_appareil;
  else
    if (select count(*) from public.reactions where appareil = p_appareil and created_at > now() - interval '1 hour') >= 60 then
      raise exception 'Trop de réactions en peu de temps : réessayez plus tard.';
    end if;
    insert into public.reactions (publication_id, appareil) values (p_publication, p_appareil);
  end if;
  return (select count(*) from public.reactions where publication_id = p_publication);
end $$;
revoke all on function public.aimer(uuid, text) from public;
grant execute on function public.aimer(uuid, text) to anon, authenticated;

-- S6 — Dons : fonctions retirées du public (le code reste, l'équipe peut les rouvrir)
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'creer_don') then
    revoke all on function public.creer_don(jsonb) from public, anon, authenticated;
  end if;
  revoke all on function public.declarer_don(text, text, text, text) from public, anon, authenticated;
end $$;

-- S6 — Commandes : plafonds (enveloppe autour de la fonction d'origine, mise de côté une seule fois)
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = '_creer_commande_v054') then
    alter function public.creer_commande(jsonb) rename to _creer_commande_v054;
  end if;
  revoke all on function public._creer_commande_v054(jsonb) from public, anon, authenticated;
end $$;

create or replace function public.creer_commande(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_tel text := public._chiffres(coalesce(p ->> 'telephone', ''));
begin
  perform pg_advisory_xact_lock(hashtext('commandes-global'));
  if (select count(*) from public.commandes where public._chiffres(telephone) = v_tel and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de commandes avec ce numéro aujourd''hui : contactez l''organisation.';
  end if;
  if (select count(*) from public.commandes where created_at > now() - interval '1 day') >= 200 then
    raise exception 'Beaucoup de commandes aujourd''hui : réessayez demain ou contactez l''organisation.';
  end if;
  return public._creer_commande_v054(p);
end $$;
revoke all on function public.creer_commande(jsonb) from public;
grant execute on function public.creer_commande(jsonb) to anon, authenticated;

-- S3 — Billets : plafond par événement et par heure (même verrou que 033 et 053)
create or replace function public._limite_billets_adresse(p jsonb, p_email text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid;
begin
  begin v_ev := nullif(p ->> 'evenement_id', '')::uuid; exception when others then return; end;
  if v_ev is null then return; end if;   -- la fonction d'origine refuse elle-même un événement manquant
  -- même verrou (même clé) que les inscriptions de l'événement (033) : pas de dépassement par envois
  -- simultanés ; une collision de clé entre deux événements ne ferait que les attendre l'un l'autre
  perform pg_advisory_xact_lock(hashtext('participation-' || v_ev::text));
  if (select count(*) from public.participations
       where evenement_id = v_ev and statut <> 'annule' and lower(btrim(coalesce(email, ''))) = p_email) >= 5 then
    raise exception 'Cette adresse e-mail a déjà 5 billets pour cet événement. Pour inscrire plusieurs personnes, indiquez leur nombre dans un seul billet (jusqu''à 20).';
  end if;
  if (select count(*) from public.participations where evenement_id = v_ev and created_at > now() - interval '1 hour') >= 500 then
    raise exception 'Beaucoup d''inscriptions en ce moment pour cet événement : réessayez dans quelques minutes.';
  end if;
end $$;
revoke all on function public._limite_billets_adresse(jsonb, text) from public, anon, authenticated;
