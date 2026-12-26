-- Tests de la migration 054 : signalements sans masquage, dons fermés, plafonds.
\set ON_ERROR_STOP on
begin;
-- 1. Signalements : 5 signaleurs ne masquent plus la publication
insert into public.publications (id, appareil, auteur, categorie, texte, photo, statut)
  values ('00000000-0000-0000-0000-0000000540b1', 'appareil-equipe-054-0000', 'Équipe', 'autre', 'Test 54', 'publications/test-0054.jpg', 'publie');
set local role anon;
do $t$ declare i int; begin
  for i in 1..5 loop perform public.signaler('00000000-0000-0000-0000-0000000540b1', 'appareil-test-054-' || lpad(i::text, 4, '0')); end loop;
end $t$;
reset role;
do $t$ begin
  if (select statut from public.publications where id = '00000000-0000-0000-0000-0000000540b1') <> 'publie' then
    raise exception 'ÉCHEC : la publication a été masquée par des signalements anonymes';
  end if;
  if (select count(*) from public.signalements where publication_id = '00000000-0000-0000-0000-0000000540b1') <> 5 then
    raise exception 'ÉCHEC : signalements non comptés';
  end if;
end $t$;
-- 2. Dons fermés au public
do $t$ begin
  if has_function_privilege('anon', 'public.creer_don(jsonb)', 'execute') then raise exception 'ÉCHEC : creer_don encore ouverte'; end if;
  if has_function_privilege('anon', 'public.declarer_don(text,text,text,text)', 'execute') then raise exception 'ÉCHEC : declarer_don encore ouverte'; end if;
  if not has_function_privilege('anon', 'public.creer_commande(jsonb)', 'execute') then raise exception 'ÉCHEC : creer_commande fermée'; end if;
  if has_function_privilege('anon', 'public._creer_commande_v054(jsonb)', 'execute') then raise exception 'ÉCHEC : fonction interne ouverte'; end if;
end $t$;
-- 3. Commandes : 3 par téléphone et par jour
set local role anon;
do $t$ declare i int; begin
  for i in 1..3 loop
    perform public.creer_commande(jsonb_build_object('nom', 'Test', 'telephone', '+32470000540', 'articles', jsonb_build_array(jsonb_build_object('id', 'tshirt', 'qte', 1))));
  end loop;
  begin
    perform public.creer_commande(jsonb_build_object('nom', 'Test', 'telephone', '+32470000540', 'articles', jsonb_build_array(jsonb_build_object('id', 'tshirt', 'qte', 1))));
    raise exception 'ÉCHEC : quatrième commande acceptée';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
\echo 'verifier_054 : OK'
rollback;
