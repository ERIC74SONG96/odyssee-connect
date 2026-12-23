-- =====================================================================
-- 042 · Revue en 100 zones, lot 2 (zones 33 et 64)
-- =====================================================================
-- 1. Zone 33 : le consentement à la transmission des coordonnées est exigé PAR LE
--    SERVEUR pour une inscription à un événement (creer_participation, et donc
--    creer_billet qui l'appelle). Il n'était qu'enregistré : un appel direct à l'API
--    pouvait inscrire quelqu'un sans son accord. Enveloppe (comme 037/038/040) :
--    le cœur d'origine est renommé, inchangé, sans droits.
-- 2. Zone 64 : au pointage par référence tapée à la main, une référence d'un autre
--    événement répond « invalide » (et non plus « autre événement ») : la saisie
--    manuelle ne permet plus de savoir quelles références existent ailleurs.
--    Le scan d'un QR d'un autre événement garde son message clair (jeton de 64
--    caractères : impossible à deviner).
-- Non destructif, relançable.
-- =====================================================================

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_creer_participation_coeur') then
    alter function public.creer_participation(jsonb) rename to _creer_participation_coeur;
  end if;
end $$;
-- État attendu après ce bloc, première exécution comme relance : le cœur existe. Sinon on s'arrête net.
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                  where s.nspname = 'public' and p.proname = '_creer_participation_coeur') then
    raise exception '042 : _creer_participation_coeur introuvable, migration interrompue';
  end if;
end $$;
revoke all on function public._creer_participation_coeur(jsonb) from public, anon, authenticated;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if lower(coalesce(p ->> 'consentement', '')) not in ('true', 'on', '1', 'oui', 'yes') then
    raise exception 'Votre accord pour la transmission de vos coordonnées à l''organisateur est obligatoire';
  end if;
  return public._creer_participation_coeur(p);
end $$;
revoke all on function public.creer_participation(jsonb) from public;
grant execute on function public.creer_participation(jsonb) to anon, authenticated;

create or replace function public.pointer_billet(p_code text, p_evenement uuid, p_tel4 text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_code text := btrim(coalesce(p_code, '')); v_p public.participations; v_autre boolean := false; v_res text;
        v_manuel boolean := false; v_tel4 text := public._chiffres(coalesce(p_tel4, ''));
        v_fin timestamptz := public._fin_billets(p_evenement);
begin
  if not public._peut_pointer(p_evenement) then raise exception 'Accès réservé à l''équipe d''accueil de cet événement'; end if;
  if v_code ~ '^ODC\|B\|[0-9a-f]{64}\|?$' then
    select * into v_p from public.participations
     where jeton_hash = public._empreinte(split_part(v_code, '|', 3)) and evenement_id = p_evenement for update;
    if v_p.id is null then
      v_autre := exists (select 1 from public.participations where jeton_hash = public._empreinte(split_part(v_code, '|', 3)));
    end if;
  elsif upper(v_code) ~ '^PAR-[A-Z0-9]{4,12}$' then
    v_manuel := true;
    select * into v_p from public.participations where reference = upper(v_code) and evenement_id = p_evenement for update;
    -- Saisie manuelle : pas d'indication « autre événement » (sinon un agent pourrait tester
    -- des références pour savoir lesquelles existent dans d'autres événements).
  end if;

  if v_manuel and v_p.id is not null and (select count(*) from public.pointages x where x.participation_id = v_p.id and x.manuel
        and x.resultat = 'verification' and x.created_at > now() - interval '15 minutes') >= 5 then
    v_res := 'bloque';
  elsif v_manuel and v_p.id is not null and (length(v_tel4) <> 4 or right(public._chiffres(v_p.telephone), 4) <> v_tel4) then
    v_res := 'verification';
  elsif v_p.id is null then v_res := case when v_autre then 'autre_evenement' else 'invalide' end;
  elsif v_p.statut = 'annule' then v_res := 'annule';
  elsif v_fin is not null and now() >= v_fin then v_res := 'expire';
  elsif v_p.arrivee_le is not null then v_res := 'deja';
  else
    update public.participations set arrivee_le = now(), arrivee_par = auth.uid(), statut = 'present'
     where id = v_p.id and arrivee_le is null returning * into v_p;
    v_res := 'accepte';
  end if;
  insert into public.pointages (evenement_id, participation_id, agent, resultat, manuel) values (p_evenement, v_p.id, auth.uid(), v_res, v_manuel);

  return jsonb_build_object('resultat', v_res,
    'prenom', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.prenom end,
    'initiale', case when v_p.id is not null and v_res in ('accepte','deja') then left(v_p.nom, 1) end,
    'personnes', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.personnes end,
    'reference', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.reference end,
    'arrivee_le', case when v_res in ('accepte','deja') then v_p.arrivee_le end,
    'fin_billets', case when v_res = 'expire' then v_fin end);
end $$;
revoke all on function public.pointer_billet(text, uuid, text) from public;
grant execute on function public.pointer_billet(text, uuid, text) to authenticated;
