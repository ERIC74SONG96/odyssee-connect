-- Tests de la migration 025 : expiration des billets QR à la fin de l'événement.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000025d1', 'staff25@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000025d1', 'Staff Vingt-cinq', 'admin') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, date_fin, fin_billets, inscription) values
  ('00000000-0000-0000-0000-000000250a01', 'evenement', 'soiree', 'À venir',        true, 'ev25-avenir',   current_date + 5, null, null, 'participation'),
  ('00000000-0000-0000-0000-000000250a02', 'evenement', 'soiree', 'Terminé',        true, 'ev25-fini',     current_date - 3, null, null, 'participation'),
  ('00000000-0000-0000-0000-000000250a03', 'evenement', 'soiree', 'Fin avancée',    true, 'ev25-avance',   current_date + 5, null, now() - interval '1 minute', 'participation'),
  ('00000000-0000-0000-0000-000000250a04', 'evenement', 'soiree', 'Fin prolongée',  true, 'ev25-prolonge', current_date - 3, null, now() + interval '1 hour', 'participation'),
  ('00000000-0000-0000-0000-000000250a05', 'evenement', 'soiree', 'Sans date',      true, 'ev25-sansdate', null, null, null, 'participation'),
  ('00000000-0000-0000-0000-000000250a06', 'evenement', 'soiree', 'Plusieurs jours',true, 'ev25-jours',    current_date - 3, current_date + 1, null, 'participation');
insert into public.participations (reference, evenement_id, nom, prenom, telephone, personnes, jeton_hash)
  select 'PAR-250' || n, ('00000000-0000-0000-0000-000000250a0' || n)::uuid, 'Test', 'P' || n, '+3247000025' || n, 1, public._empreinte(repeat(n::text, 64))
    from generate_series(1, 6) n;

-- Règle d'expiration : lendemain du dernier jour à 06:00 (Bruxelles)
do $t$ begin
  if public._fin_billets('00000000-0000-0000-0000-000000250a01') <> ((current_date + 6)::timestamp + interval '6 hours') at time zone 'Europe/Brussels' then
    raise exception 'ÉCHEC : heure de fin des billets %', public._fin_billets('00000000-0000-0000-0000-000000250a01');
  end if;
  if public._fin_billets('00000000-0000-0000-0000-000000250a05') is not null then raise exception 'ÉCHEC : un événement sans date expire'; end if;
  -- Changements d'heure (mêmes valeurs que tests/verifier_fin_billets.js côté appli)
  if (('2027-03-28'::date)::timestamp + interval '6 hours') at time zone 'Europe/Brussels' <> '2027-03-28 04:00:00+00'::timestamptz
     or (('2027-10-31'::date)::timestamp + interval '6 hours') at time zone 'Europe/Brussels' <> '2027-10-31 05:00:00+00'::timestamptz then
    raise exception 'ÉCHEC : heure d''été / d''hiver';
  end if;
  if '2026-12-25 05:00:00+00'::timestamptz <> (('2026-12-24'::date + 1)::timestamp + interval '6 hours') at time zone 'Europe/Brussels' then
    raise exception 'ÉCHEC : la soirée du 24/12 doit expirer le 25/12 à 06:00 (Bruxelles)';
  end if;
end $t$;

set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000025d1';
do $t$ declare r jsonb; begin
  -- Événement à venir : 1er scan enregistré, 2e scan « déjà entré »
  r := public.pointer_billet('ODC|B|' || repeat('1', 64), '00000000-0000-0000-0000-000000250a01');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : 1er scan %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('1', 64), '00000000-0000-0000-0000-000000250a01');
  if r ->> 'resultat' <> 'deja' or r ->> 'arrivee_le' is null then raise exception 'ÉCHEC : 2e scan %', r; end if;
  -- Événement terminé : billet expiré, aucune entrée enregistrée, aucune donnée personnelle renvoyée
  r := public.pointer_billet('ODC|B|' || repeat('2', 64), '00000000-0000-0000-0000-000000250a02');
  if r ->> 'resultat' <> 'expire' or r ->> 'prenom' is not null or r ->> 'fin_billets' is null then raise exception 'ÉCHEC : billet d''un événement terminé %', r; end if;
  -- … même par la référence + téléphone
  r := public.pointer_billet('PAR-2502', '00000000-0000-0000-0000-000000250a02', '0252');
  if r ->> 'resultat' <> 'expire' then raise exception 'ÉCHEC : secours après la fin %', r; end if;
  -- Heure de fin fixée par l'équipe : avancée → expiré ; prolongée → accepté
  r := public.pointer_billet('ODC|B|' || repeat('3', 64), '00000000-0000-0000-0000-000000250a03');
  if r ->> 'resultat' <> 'expire' then raise exception 'ÉCHEC : fin avancée %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('4', 64), '00000000-0000-0000-0000-000000250a04');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : fin prolongée %', r; end if;
  -- Sans date : n'expire pas ; plusieurs jours : valable jusqu'au lendemain du dernier jour
  r := public.pointer_billet('ODC|B|' || repeat('5', 64), '00000000-0000-0000-0000-000000250a05');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : événement sans date %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('6', 64), '00000000-0000-0000-0000-000000250a06');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : événement sur plusieurs jours %', r; end if;
  -- _fin_billets n'est pas appelable directement
  begin perform public._fin_billets('00000000-0000-0000-0000-000000250a01'); raise exception 'ÉCHEC : _fin_billets exécutable';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

do $t$ begin
  if exists (select 1 from public.participations where reference in ('PAR-2502','PAR-2503') and arrivee_le is not null) then
    raise exception 'ÉCHEC : une entrée a été enregistrée avec un billet expiré';
  end if;
  if (select count(*) from public.pointages where resultat = 'expire') <> 3 then raise exception 'ÉCHEC : scans expirés non journalisés'; end if;
end $t$;

rollback;
\echo 'verifier_025 : OK'
