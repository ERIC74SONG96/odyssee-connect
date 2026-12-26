-- Tests de la migration 056 : liens courts des événements.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000056a1', 'owner56@exemple.be'), ('00000000-0000-0000-0000-0000000056a2', 'scan56@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000056a000', 'org-56', 'Organisation 56') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000056a000', '00000000-0000-0000-0000-0000000056a1', 'owner'),
  ('00000000-0000-0000-0000-00000056a000', '00000000-0000-0000-0000-0000000056a2', 'scanner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription, lieu) values
  ('00000000-0000-0000-0000-000000560e01', 'evenement', 'soiree', 'Soirée 56', true, 'soiree-56', '00000000-0000-0000-0000-00000056a000', current_date + 5, 'participation', 'Salle');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000056a1';
do $t$ declare r text; begin
  r := public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', '  CMCI27 ');
  if r <> 'cmci27' then raise exception 'ÉCHEC : raccourci non normalisé (%)', r; end if;
  begin perform public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', 'a b'); raise exception 'ÉCHEC : espace accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', 'odyris'); raise exception 'ÉCHEC : mot réservé accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu, raccourci) values
  ('00000000-0000-0000-0000-00000056a0e2', 'evenement', 'soiree', 'Autre 56', true, 'autre56', current_date + 9, 'participation', 'Salle', 'pris56');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000056a1';
do $t$ begin
  begin perform public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', 'pris56'); raise exception 'ÉCHEC : doublon accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', 'autre56'); raise exception 'ÉCHEC : slug d''un autre événement accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000056a2';
do $t$ begin
  begin perform public.org_modifier_raccourci('00000000-0000-0000-0000-000000560e01', 'scan56'); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local role anon;
do $t$ begin
  if (select raccourci from public.evenements_publics() where id = '00000000-0000-0000-0000-000000560e01') <> 'cmci27' then
    raise exception 'ÉCHEC : raccourci absent de la liste publique';
  end if;
end $t$;
reset role;
\echo 'verifier_056 : OK'
rollback;
