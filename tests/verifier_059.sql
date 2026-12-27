-- Tests de la migration 059 : catégories de billets.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000059a1', 'resp59@exemple.be'), ('00000000-0000-0000-0000-0000000059a2', 'scan59@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom, statut) values ('00000000-0000-0000-0000-0000000059f1', 'org59', 'Org 59', 'active');
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059a1', 'owner'),
  ('00000000-0000-0000-0000-0000000059f1', '00000000-0000-0000-0000-0000000059a2', 'scanner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu, organisation_id, places) values
  ('00000000-0000-0000-0000-000000590e01', 'evenement', 'soiree', 'Soirée 59', true, 'soiree-59', current_date + 5, 'participation', 'Salle', '00000000-0000-0000-0000-0000000059f1', 50);
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000059a2';
do $t$ begin
  begin perform public.org_modifier_categories('00000000-0000-0000-0000-000000590e01', '[{"id":"std","nom":"Standard"}]'); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000059a1';
do $t$ declare r jsonb; begin
  r := public.org_modifier_categories('00000000-0000-0000-0000-000000590e01',
    '[{"id":"std","nom":" Standard ","description":"Entrée simple"},{"id":"vip","nom":"VIP","places":2},{"id":"amis","nom":"Pack amis","personnes":3,"places":6}]');
  if jsonb_array_length(r) <> 3 or r -> 0 ->> 'nom' <> 'Standard' then raise exception 'ÉCHEC : enregistrement (%)', r; end if;
  begin perform public.org_modifier_categories('00000000-0000-0000-0000-000000590e01', '[{"id":"a","nom":"A"},{"id":"a","nom":"B"}]'); raise exception 'ÉCHEC : doublon accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_categories('00000000-0000-0000-0000-000000590e01', '[{"id":"a","nom":"A","personnes":50}]'); raise exception 'ÉCHEC : pack de 50 accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
set local role anon;
do $t$ declare r jsonb; v jsonb; begin
  begin perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Sans","telephone":"+32470590001","email":"a59@exemple.be","consentement":true}');
    raise exception 'ÉCHEC : billet sans catégorie accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Faux","telephone":"+32470590001","email":"a59@exemple.be","consentement":true,"categorie":"gold"}');
    raise exception 'ÉCHEC : catégorie inconnue acceptée';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  r := public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Pack","telephone":"+32470590002","email":"b59@exemple.be","consentement":true,"categorie":"amis","personnes":1}');
  if not (r ? 'jeton') then raise exception 'ÉCHEC : pas de jeton'; end if;
  perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Vip1","telephone":"+32470590003","email":"c59@exemple.be","consentement":true,"categorie":"vip"}');
  perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Vip2","telephone":"+32470590004","email":"d59@exemple.be","consentement":true,"categorie":"vip"}');
  begin perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Vip3","telephone":"+32470590005","email":"e59@exemple.be","consentement":true,"categorie":"vip"}');
    raise exception 'ÉCHEC : VIP complet accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.creer_participation('{"evenement_id":"00000000-0000-0000-0000-000000590e01","nom":"A","prenom":"Std","telephone":"+32470590006","email":"f59@exemple.be","consentement":true,"categorie":"std","personnes":2}');
  select categories into v from public.evenements_publics() where id = '00000000-0000-0000-0000-000000590e01';
  if (v -> 1 ->> 'restantes')::int <> 0 or (v -> 2 ->> 'restantes')::int <> 3 or v -> 0 -> 'restantes' <> 'null'::jsonb then raise exception 'ÉCHEC : places restantes (%)', v; end if;
end $t$;
reset role;
do $t$ begin
  if (select personnes from public.participations where prenom = 'Pack' and telephone = '+32470590002') <> 3 then raise exception 'ÉCHEC : taille du pack non imposée'; end if;
  if (select categorie from public.participations where prenom = 'Pack' and telephone = '+32470590002') <> 'amis' then raise exception 'ÉCHEC : catégorie du billet non enregistrée'; end if;
  if (select categorie from public.participations where prenom = 'Std' and telephone = '+32470590006') <> 'std' then raise exception 'ÉCHEC : catégorie de participation non enregistrée'; end if;
end $t$;
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000059a1';
do $t$ declare r jsonb; s jsonb; t jsonb; begin
  r := public.org_inscrits('00000000-0000-0000-0000-000000590e01');
  if not exists (select 1 from jsonb_array_elements(r -> 'lignes') l where l ->> 'prenom' = 'Pack' and l ->> 'categorie' = 'Pack amis') then raise exception 'ÉCHEC : catégorie absente de la liste (%)', r; end if;
  s := public.org_statistiques('00000000-0000-0000-0000-000000590e01');
  if (s -> 'par_categorie' -> 1 ->> 'inscriptions')::int <> 2 or (s -> 'par_categorie' -> 2 ->> 'personnes')::int <> 3 or not (s ? 'totaux') then raise exception 'ÉCHEC : statistiques (%)', s -> 'par_categorie'; end if;
  t := public.org_tableau('00000000-0000-0000-0000-000000590e01');
  if jsonb_array_length(t -> 'evenement' -> 'categories') <> 3 or not (t ? 'totaux') then raise exception 'ÉCHEC : tableau'; end if;
  begin perform public.org_modifier_categories('00000000-0000-0000-0000-000000590e01', '[{"id":"std","nom":"Standard"}]'); raise exception 'ÉCHEC : catégorie avec inscrits retirée';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.org_modifier_categories('00000000-0000-0000-0000-000000590e01', '[{"id":"std","nom":"Normal"},{"id":"vip","nom":"VIP","places":3},{"id":"amis","nom":"Pack amis","personnes":3,"places":6}]');
end $t$;
reset role;
\echo 'verifier_059 : OK'
rollback;
