-- Tests de la migration 034 : statistiques agrégées du tableau de bord organisateur.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000034a1', 'owner34@exemple.be'), ('00000000-0000-0000-0000-0000000034a3', 'lect34@exemple.be'),
  ('00000000-0000-0000-0000-0000000034a4', 'scan34@exemple.be'), ('00000000-0000-0000-0000-0000000034a9', 'autre34@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000034a000', 'org-34', 'Organisation 34') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, lieu) values
  ('00000000-0000-0000-0000-000000340e01', 'evenement', 'conference', 'Conférence 34', true, 'conference-34', '00000000-0000-0000-0000-00000034a000', current_date + 3, 'Bruxelles');
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000034a000', '00000000-0000-0000-0000-0000000034a1', 'owner'),
  ('00000000-0000-0000-0000-00000034a000', '00000000-0000-0000-0000-0000000034a3', 'lecteur'),
  ('00000000-0000-0000-0000-00000034a000', '00000000-0000-0000-0000-0000000034a4', 'scanner');
insert into public.participations (reference, evenement_id, nom, prenom, telephone, email, personnes, statut, created_at, arrivee_le, consentement_le) values
  ('PAR-34AAA1', '00000000-0000-0000-0000-000000340e01', 'Secretnom', 'Alice', '+32470000341', 'alice34@exemple.be', 2, 'inscrit',
     (date_trunc('day', now() at time zone 'Europe/Brussels') - interval '2 days' + interval '12 hours') at time zone 'Europe/Brussels', null, now()),
  ('PAR-34AAA2', '00000000-0000-0000-0000-000000340e01', 'Dupont', 'Bob', '+32470000342', null, 1, 'inscrit',
     (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '1 hour') at time zone 'Europe/Brussels',
     (date_trunc('day', now() at time zone 'Europe/Brussels') + interval '10 hours 15 minutes') at time zone 'Europe/Brussels', null),
  ('PAR-34AAA3', '00000000-0000-0000-0000-000000340e01', 'Annule', 'Carl', '+32470000343', null, 5, 'annule', now(), null, now());
set local role authenticated;
do $t$ declare r jsonb; u text; begin
  foreach u in array array['00000000-0000-0000-0000-0000000034a1', '00000000-0000-0000-0000-0000000034a3'] loop
    perform set_config('request.jwt.uid', u, true);
    r := public.org_statistiques('00000000-0000-0000-0000-000000340e01', 'Europe/Brussels');
    if (r -> 'totaux' ->> 'personnes')::int <> 3 or (r -> 'totaux' ->> 'presents')::int <> 1 or (r -> 'totaux' ->> 'annulees')::int <> 1
       or (r -> 'totaux' ->> 'consentements')::int <> 1 or (r -> 'totaux' ->> 'avec_email')::int <> 1 then
      raise exception 'ÉCHEC : totaux faux pour % (%)', u, r -> 'totaux'; end if;
    if jsonb_array_length(r -> 'par_jour') <> 2 or (r -> 'par_jour' -> 0 ->> 'personnes')::int <> 2
       or (r -> 'par_jour' -> 0 ->> 'jour')::date <> (now() at time zone 'Europe/Brussels')::date - 2 then
      raise exception 'ÉCHEC : courbe par jour fausse (%)', r -> 'par_jour'; end if;
    if jsonb_array_length(r -> 'arrivees_par_heure') <> 1 or (r -> 'arrivees_par_heure' -> 0 ->> 'heure')::int <> 10 then
      raise exception 'ÉCHEC : arrivées par heure fausses (%)', r -> 'arrivees_par_heure'; end if;
    -- Aucune donnée personnelle dans la réponse.
    if r::text ~* '(Secretnom|Alice|alice34|\+3247|PAR-34)' then raise exception 'ÉCHEC : donnée personnelle exposée (%)', r; end if;
  end loop;
  -- Fuseau inconnu ou abusif : repli sur Bruxelles, sans erreur.
  r := public.org_statistiques('00000000-0000-0000-0000-000000340e01', 'Pas/Un_Fuseau''; drop table x;--');
  if r ->> 'fuseau' <> 'Europe/Brussels' then raise exception 'ÉCHEC : fuseau non filtré (%)', r ->> 'fuseau'; end if;
  r := public.org_statistiques('00000000-0000-0000-0000-000000340e01', 'Africa/Douala');
  if r ->> 'fuseau' <> 'Africa/Douala' then raise exception 'ÉCHEC : fuseau valide refusé'; end if;
  -- Accueil (scanner) et personne extérieure : refusés.
  foreach u in array array['00000000-0000-0000-0000-0000000034a4', '00000000-0000-0000-0000-0000000034a9'] loop
    perform set_config('request.jwt.uid', u, true);
    begin perform public.org_statistiques('00000000-0000-0000-0000-000000340e01'); raise exception 'ÉCHEC : % lit les statistiques', u;
    exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  end loop;
end $t$;
reset role;
-- Visiteur anonyme : pas le droit d'exécuter.
set local role anon;
do $t$ begin perform public.org_statistiques('00000000-0000-0000-0000-000000340e01'); raise exception 'ÉCHEC : anon exécute';
exception when insufficient_privilege then null; end $t$;
reset role;
rollback;
\echo 'verifier_034 : OK'
