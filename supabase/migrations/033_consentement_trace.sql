-- =====================================================================
-- 033 · Trace du consentement des inscrits (RGPD / loi camerounaise 2024/017)
-- =====================================================================
-- Revue en 10 zones (19/12, zone 2) : la case de consentement du formulaire
-- d'inscription était obligatoire côté appli, mais le serveur ne gardait
-- aucune trace de l'accord. On enregistre désormais la date du consentement
-- quand l'appli l'envoie.
-- Volontairement NON bloquant ici : les téléphones qui ont encore l'ancienne
-- version de l'appli en cache n'envoient pas ce champ ; les rendre incapables
-- de s'inscrire le jour d'un événement serait pire. Une migration ultérieure
-- pourra l'exiger quand toutes les versions en circulation l'enverront.
-- Non destructif, relançable. Corps identique à 001 hormis le consentement.
-- =====================================================================
alter table public.participations add column if not exists consentement_le timestamptz;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_ev public.evenements; v_tel text := public._texte(p, 'telephone', 20, true);
        v_n integer := greatest(1, least(coalesce((p ->> 'personnes')::integer, 1), 20)); v_ref text; v_pris integer;
        v_consent boolean := lower(coalesce(p ->> 'consentement', '')) in ('true', 'on', '1', 'oui', 'yes');
begin
  select * into v_ev from public.evenements where id = (p ->> 'evenement_id')::uuid and publie;
  if v_ev.id is null then raise exception 'Événement introuvable'; end if;
  if v_ev.inscription <> 'participation' then raise exception 'L''inscription à cet événement se fait ailleurs'; end if;
  if v_ev.date_fin is not null and v_ev.date_fin < current_date or v_ev.date_fin is null and v_ev.date_debut < current_date then
    raise exception 'Cet événement est terminé';
  end if;
  if not public._tel_valide(v_tel) then raise exception 'Numéro de téléphone invalide'; end if;
  perform pg_advisory_xact_lock(hashtext('participation-' || v_ev.id::text));
  if exists (select 1 from public.participations x where x.evenement_id = v_ev.id and x.statut <> 'annule'
              and public._chiffres(x.telephone) = public._chiffres(v_tel) and lower(x.prenom) = lower(btrim(p ->> 'prenom'))) then
    raise exception 'Vous êtes déjà inscrit à cet événement';
  end if;
  if v_ev.places is not null then
    select coalesce(sum(personnes), 0) into v_pris from public.participations where evenement_id = v_ev.id and statut <> 'annule';
    if v_pris + v_n > v_ev.places then raise exception 'Il ne reste plus assez de places'; end if;
  end if;
  v_ref := public._nouvelle_reference('PAR', 'participations');
  insert into public.participations (reference, evenement_id, nom, prenom, telephone, email, personnes, message, consentement_le)
  values (v_ref, v_ev.id, public._texte(p, 'nom', 80, true), public._texte(p, 'prenom', 80, true), v_tel,
          public._texte(p, 'email', 120, false), v_n, public._texte(p, 'message', 500, false), case when v_consent then now() end);
  return v_ref;
end $$;
