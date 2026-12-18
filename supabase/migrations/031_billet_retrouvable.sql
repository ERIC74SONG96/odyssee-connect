-- =====================================================================
-- 031 · Billet retrouvable sur n'importe quel appareil
-- =====================================================================
-- Avant : le QR (jeton) n'existait que sur le téléphone de l'inscription ;
-- la base n'en garde que l'empreinte. Changement de téléphone, navigateur
-- vidé, Safari → appli installée : billet perdu.
--
-- 1. Lien personnel du billet : #billet/<référence>/<jeton>. La personne le
--    garde (WhatsApp, e-mail à elle-même) et l'ouvre sur n'importe quel
--    appareil ; billet_public vérifie le couple référence + jeton et renvoie
--    de quoi afficher le pass. Sans le jeton, rien n'est révélé.
-- 2. Renvoi par l'organisateur (owner / admin, ou équipe Odyssée) : un
--    NOUVEAU jeton est créé (l'ancien QR ne passe plus, utile si le téléphone
--    est perdu) ; l'organisateur l'envoie à la personne. Journalisé.
-- Non destructif, relançable.
-- =====================================================================

create or replace function public.billet_public(p_reference text, p_jeton text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.participations; v_e public.evenements;
begin
  if coalesce(p_jeton, '') !~ '^[0-9a-f]{64}$' or upper(btrim(coalesce(p_reference, ''))) !~ '^PAR-[A-Z0-9]{4,12}$' then
    return jsonb_build_object('valide', false);
  end if;
  select * into v from public.participations
   where reference = upper(btrim(p_reference)) and jeton_hash = public._empreinte(p_jeton);
  if v.id is null then return jsonb_build_object('valide', false); end if;
  select * into v_e from public.evenements where id = v.evenement_id;
  return jsonb_build_object('valide', true, 'reference', v.reference, 'prenom', v.prenom, 'personnes', v.personnes,
    'annule', v.statut = 'annule', 'present', v.arrivee_le is not null,
    'evenement', jsonb_build_object('id', v_e.id, 'slug', v_e.slug, 'titre', v_e.titre));
end $$;
revoke all on function public.billet_public(text, text) from public, anon, authenticated;
grant execute on function public.billet_public(text, text) to anon, authenticated;

create or replace function public.org_renvoyer_billet(p_evenement uuid, p_reference text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v public.participations; v_jeton text;
begin
  select * into v from public.participations
   where evenement_id = p_evenement and reference = upper(btrim(coalesce(p_reference, ''))) for update;
  if v.id is null then raise exception 'Inscription introuvable'; end if;
  if v.statut = 'annule' then raise exception 'Cette inscription est annulée : pas de billet à renvoyer'; end if;
  v_jeton := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.participations set jeton_hash = public._empreinte(v_jeton) where id = v.id;
  perform public._odyris_log('organisateur_renvoyer_billet', v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
  return jsonb_build_object('reference', v.reference, 'jeton', v_jeton, 'prenom', v.prenom,
    'telephone', v.telephone, 'email', v.email);
end $$;
revoke all on function public.org_renvoyer_billet(uuid, text) from public, anon, authenticated;
grant execute on function public.org_renvoyer_billet(uuid, text) to authenticated;
