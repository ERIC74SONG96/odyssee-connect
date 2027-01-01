-- Tests de la migration 063 : ajouter et compléter un invité (droits, prénom seul, présence, doublon, clôture).
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000063a' || n)::uuid, 'u63' || n || '@exemple.be' from generate_series(1, 4) n on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000063a000', 'org-63', 'Organisation 63'), ('00000000-0000-0000-0000-00000063b000', 'org-63b', 'Autre 63') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000063a000', '00000000-0000-0000-0000-0000000063a1', 'owner'), ('00000000-0000-0000-0000-00000063a000', '00000000-0000-0000-0000-0000000063a2', 'lecteur'),
  ('00000000-0000-0000-0000-00000063a000', '00000000-0000-0000-0000-0000000063a3', 'scanner'), ('00000000-0000-0000-0000-00000063b000', '00000000-0000-0000-0000-0000000063a4', 'owner');
-- Événement d'hier, inscriptions closes, 3 places
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription, lieu, places) values
  ('00000000-0000-0000-0000-000000630e01', 'evenement', 'soiree', 'Soirée 63', true, 'soiree-63', '00000000-0000-0000-0000-00000063a000', current_date - 1, 'participation', 'Salle', 3);
insert into public.participations (reference, evenement_id, prenom, nom, telephone, email) values ('PAR-SEUL63', '00000000-0000-0000-0000-000000630e01', 'Eva', 'Test', '+32470112233', 'eva@exemple.be');
update public.evenements set inscriptions_fin = now() - interval '2 hours' where id = '00000000-0000-0000-0000-000000630e01';
do $t$ begin begin insert into public.participations (reference, evenement_id, prenom, nom, telephone) values ('PAR-PUBL63', '00000000-0000-0000-0000-000000630e01', 'P', 'T', '+32470112233'); raise exception 'ÉCHEC : public accepté après la clôture';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end; end $t$;
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000063a1';
do $t$ declare r jsonb; r2 jsonb; l jsonb; ev uuid := '00000000-0000-0000-0000-000000630e01'; k text := '00000000-0000-4000-8000-000000630001'; m jsonb; begin
  r := public.org_ajouter_invite(ev, jsonb_build_object('prenom', ' Paul ', 'cle', k, 'present', true, 'arrivee_le', now() - interval '12 hours'));
  if r ->> 'reference' not like 'PAR-%' or r ->> 'arrivee_le' is null or (r ->> 'depasse')::boolean then raise exception 'ÉCHEC : prénom seul %', r; end if;
  r2 := public.org_ajouter_invite(ev, jsonb_build_object('prenom', 'Paul', 'cle', k, 'present', true));
  if r2 ->> 'reference' <> r ->> 'reference' or not (r2 ->> 'deja')::boolean then raise exception 'ÉCHEC : doublon %', r2; end if;
  l := public.org_inscrits(ev, null, 100, 0); if (l ->> 'total')::int <> 2 then raise exception 'ÉCHEC : total %', l; end if;
  select x into m from jsonb_array_elements(l -> 'lignes') x where x ->> 'reference' = r ->> 'reference';
  if m ->> 'prenom' <> 'Paul' or m ->> 'nom' <> '' or m ->> 'telephone' <> '' or m ->> 'email' is not null or not (m ->> 'ajoute')::boolean or m ->> 'statut' <> 'present' then raise exception 'ÉCHEC : ligne %', m; end if;
  if (select (x ->> 'ajoute')::boolean from jsonb_array_elements(l -> 'lignes') x where x ->> 'reference' = 'PAR-SEUL63') then raise exception 'ÉCHEC : inscription publique marquée ajoutée'; end if;
  l := public.org_statistiques(ev); if (l #>> '{totaux,personnes}')::int <> 2 or (l #>> '{totaux,presents}')::int <> 1 or (l #>> '{totaux,consentements}')::int <> 0 then raise exception 'ÉCHEC : statistiques %', l -> 'totaux'; end if;
  r2 := public.org_ajouter_invite(ev, '{"prenom":"Awa","personnes":"4"}'); if not (r2 ->> 'depasse')::boolean or r2 ->> 'arrivee_le' is not null then raise exception 'ÉCHEC : places dépassées non signalées %', r2; end if;
  perform public.org_completer_invite(ev, r ->> 'reference', '{"prenom":"Paul","nom":"Exemple","telephone":"+32470998877","email":"Paul@Exemple.be","personnes":2}');
  select x into m from jsonb_array_elements(public.org_inscrits(ev, 'Exemple', 100, 0) -> 'lignes') x where x ->> 'reference' = r ->> 'reference';
  if m ->> 'nom' <> 'Exemple' or m ->> 'email' <> 'paul@exemple.be' or (m ->> 'personnes')::int <> 2 or m ->> 'arrivee_le' is null then raise exception 'ÉCHEC : complément %', m; end if;
  foreach m in array array['{}', '{"prenom":"  "}', '{"prenom":"A","telephone":"12"}', '{"prenom":"A","email":"x"}', '{"prenom":"A","personnes":0}', '{"prenom":"A","personnes":"x"}', '{"prenom":"A","cle":"x"}', '{"prenom":"A","categorie":"vip"}',
      '{"prenom":"A","present":true,"arrivee_le":"2001-01-01T00:00:00Z"}', '{"prenom":"A","present":true,"arrivee_le":"infinity"}', '[]']::jsonb[] loop
    begin perform public.org_ajouter_invite(ev, m); raise exception 'ÉCHEC : accepté %', m; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  end loop;
  begin perform public.org_completer_invite(ev, 'PAR-SEUL63', '{"prenom":"Pirate"}'); raise exception 'ÉCHEC : inscription personnelle modifiée'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin insert into public.participations (reference, evenement_id, prenom, nom, telephone, ajout_equipe) values ('PAR-DIRE63', ev, 'A', '', '', true); raise exception 'ÉCHEC : écriture directe'; exception when insufficient_privilege then null; when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
do $t$ declare u text; begin foreach u in array array['a2', 'a3', 'a4'] loop
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000063' || u, true);
  begin perform public.org_ajouter_invite('00000000-0000-0000-0000-000000630e01', '{"prenom":"X"}'); raise exception 'ÉCHEC : ajout permis à %', u; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_completer_invite('00000000-0000-0000-0000-000000630e01', 'PAR-SEUL63', '{"prenom":"X"}'); raise exception 'ÉCHEC : complément permis à %', u; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end loop; end $t$;
reset role;
set local role anon;
do $t$ begin begin perform public.org_ajouter_invite('00000000-0000-0000-0000-000000630e01', '{"prenom":"X"}'); raise exception 'ÉCHEC : public ajoute'; exception when insufficient_privilege then null; end; end $t$;
reset role;
do $t$ begin if (select count(*) from public.pointages where evenement_id = '00000000-0000-0000-0000-000000630e01') <> 1 then raise exception 'ÉCHEC : journal des entrées'; end if; end $t$;
\echo 'verifier_063 : OK'
rollback;
