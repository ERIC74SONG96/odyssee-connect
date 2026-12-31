-- Tests de la migration 062 : plan de salle (droits, versions, conflit, suppression).
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) select ('00000000-0000-0000-0000-0000000062a' || n)::uuid, 'u62' || n || '@exemple.be' from generate_series(1, 5) n on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000062a000', 'org-62', 'Organisation 62'), ('00000000-0000-0000-0000-00000062b000', 'org-62b', 'Autre 62') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000062a000', '00000000-0000-0000-0000-0000000062a1', 'owner'), ('00000000-0000-0000-0000-00000062a000', '00000000-0000-0000-0000-0000000062a2', 'lecteur'),
  ('00000000-0000-0000-0000-00000062a000', '00000000-0000-0000-0000-0000000062a3', 'scanner'), ('00000000-0000-0000-0000-00000062b000', '00000000-0000-0000-0000-0000000062a4', 'owner'),
  ('00000000-0000-0000-0000-00000062a000', '00000000-0000-0000-0000-0000000062a5', 'admin');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription, lieu) values
  ('00000000-0000-0000-0000-000000620e01', 'evenement', 'soiree', 'Soirée 62', true, 'soiree-62', '00000000-0000-0000-0000-00000062a000', current_date + 5, 'participation', 'Salle');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000062a1';
do $t$ declare r jsonb; ev uuid := '00000000-0000-0000-0000-000000620e01'; begin
  r := public.org_plan_salle(ev); if (r ->> 'version')::int <> 0 or r ->> 'role' <> 'owner' then raise exception 'ÉCHEC : plan vide %', r; end if;
  r := public.org_enregistrer_plan_salle(ev, '{"a":1}', 0); if (r ->> 'version')::int <> 1 then raise exception 'ÉCHEC : création %', r; end if;
  r := public.org_enregistrer_plan_salle(ev, '{"a":2}', 1); if (r ->> 'version')::int <> 2 then raise exception 'ÉCHEC : mise à jour %', r; end if;
  r := public.org_enregistrer_plan_salle(ev, '{"a":3}', 1); if not (r ->> 'conflit')::boolean or r -> 'plan' <> '{"a":2}' then raise exception 'ÉCHEC : conflit écrasé %', r; end if;
  r := public.org_enregistrer_plan_salle(ev, '{"a":3}', 0); if not (r ->> 'conflit')::boolean then raise exception 'ÉCHEC : seconde création acceptée'; end if;
  begin perform public.org_enregistrer_plan_salle(ev, '[1]', 2); raise exception 'ÉCHEC : tableau accepté'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_enregistrer_plan_salle(ev, null, 2); raise exception 'ÉCHEC : vide accepté'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_enregistrer_plan_salle(ev, jsonb_build_object('x', repeat('a', 400001)), 2); raise exception 'ÉCHEC : trop grand accepté'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform 1 from public.plans_salle; raise exception 'ÉCHEC : table lisible directement'; exception when insufficient_privilege then null; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000062a5';
do $t$ begin if (public.org_enregistrer_plan_salle('00000000-0000-0000-0000-000000620e01', '{"a":4}', 2) ->> 'version')::int <> 3 then raise exception 'ÉCHEC : admin refusé'; end if; end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000062a2';
do $t$ begin
  if public.org_plan_salle('00000000-0000-0000-0000-000000620e01') -> 'plan' <> '{"a":4}' then raise exception 'ÉCHEC : le lecteur ne lit pas'; end if;
  begin perform public.org_enregistrer_plan_salle('00000000-0000-0000-0000-000000620e01', '{}', 3); raise exception 'ÉCHEC : lecteur écrit'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000062a3';
do $t$ begin begin perform public.org_plan_salle('00000000-0000-0000-0000-000000620e01'); raise exception 'ÉCHEC : accueil lit'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end; end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000062a4';
do $t$ begin
  begin perform public.org_plan_salle('00000000-0000-0000-0000-000000620e01'); raise exception 'ÉCHEC : autre organisation lit'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_enregistrer_plan_salle('00000000-0000-0000-0000-000000620e01', '{}', 3); raise exception 'ÉCHEC : autre organisation écrit'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
set local role anon;
do $t$ begin begin perform public.org_plan_salle('00000000-0000-0000-0000-000000620e01'); raise exception 'ÉCHEC : public lit'; exception when insufficient_privilege then null; end; end $t$;
reset role;
delete from public.evenements where id = '00000000-0000-0000-0000-000000620e01';
do $t$ begin if exists (select 1 from public.plans_salle where evenement_id = '00000000-0000-0000-0000-000000620e01') then raise exception 'ÉCHEC : plan orphelin'; end if; end $t$;
\echo 'verifier_062 : OK'
rollback;
