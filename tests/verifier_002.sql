-- Vérifie la billetterie (validation unique, rôles) et le partage de position
\set ON_ERROR_STOP 1
begin;
insert into auth.users values ('00000000-0000-0000-0000-0000000000c1','controle@yafe.test'),('00000000-0000-0000-0000-0000000000e1','edit@yafe.test'),('00000000-0000-0000-0000-0000000000f1','public@yafe.test');
insert into public.organisateurs values ('00000000-0000-0000-0000-0000000000c1','Agent entrée','controleur'),('00000000-0000-0000-0000-0000000000e1','Éditeur','editeur');
insert into public.commandes (id,telephone,lignes,montant_billets,frais_service,total,statut)
  values ('11111111-1111-1111-1111-111111111111','237690000000','[]',2500,150,2650,'payee');
insert into public.billets (id,commande_id,type,jour,code) values
  ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','bracelet',null,'YF-AAAAAA'),
  ('33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111','bracelet',null,'YF-BBBBBB'),
  ('44444444-4444-4444-4444-444444444444','11111111-1111-1111-1111-111111111111','pass_jour','2026-12-20','YF-CCCCCC');
do $$ begin
  begin insert into public.commandes (telephone,lignes,montant_billets,frais_service,total) values ('237690000000','[]',500,50,600); raise exception 'total incohérent accepté';
  exception when check_violation then null; end;
end $$;

-- Public : lit sa commande avec l'identifiant, rien d'autre
set local role anon;
do $$ declare j jsonb; begin
  j := public.ma_commande('11111111-1111-1111-1111-111111111111');
  if jsonb_array_length(j->'billets') <> 3 then raise exception 'ma_commande doit rendre 3 billets'; end if;
  begin perform 1 from public.billets; raise exception 'anon lit la table billets'; exception when insufficient_privilege then null; end;
  begin perform public.valider_billet('22222222-2222-2222-2222-222222222222'); raise exception 'anon peut valider'; exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Utilisateur connecté non organisateur : validation refusée
set local role authenticated; set local request.jwt.uid = '00000000-0000-0000-0000-0000000000f1';
do $$ begin
  if public.valider_billet('22222222-2222-2222-2222-222222222222')->>'resultat' <> 'non_autorise' then raise exception 'non-orga valide un billet'; end if;
end $$;
reset role;

-- Contrôleur : un billet ne passe qu'une fois ; mauvais jour refusé ; ne modifie pas les contenus
set local role authenticated; set local request.jwt.uid = '00000000-0000-0000-0000-0000000000c1';
do $$ declare r jsonb; begin
  r := public.valider_billet('22222222-2222-2222-2222-222222222222');
  if r->>'resultat' <> 'ok' then raise exception 'premier passage refusé : %', r; end if;
  r := public.valider_billet('22222222-2222-2222-2222-222222222222');
  if r->>'resultat' <> 'deja_utilise' then raise exception 'second passage accepté : %', r; end if;
  r := public.valider_billet_code('yf-bbbbbb');
  if r->>'resultat' <> 'ok' then raise exception 'code court refusé : %', r; end if;
  if (now() at time zone 'Africa/Douala')::date <> '2026-12-20' then
    r := public.valider_billet('44444444-4444-4444-4444-444444444444');
    if r->>'resultat' <> 'mauvais_jour' then raise exception 'pass d''un autre jour accepté : %', r; end if;
  end if;
  if public.valider_billet('55555555-5555-5555-5555-555555555555')->>'resultat' <> 'inconnu' then raise exception 'billet inconnu accepté'; end if;
end $$;
do $$ begin
  insert into public.programme (jour,heure,zone,categorie,titre_fr) values ('2026-12-20','10:00','podium','concert','Pirate');
  raise exception 'contrôleur modifie le programme';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  if (public.bilan_ventes()->>'entrees_validees')::int <> 2 then raise exception 'bilan faux : %', public.bilan_ventes(); end if;
end $$;
reset role;

-- Éditeur : modifie toujours le programme
set local role authenticated; set local request.jwt.uid = '00000000-0000-0000-0000-0000000000e1';
insert into public.programme (jour,heure,zone,categorie,titre_fr) values ('2026-12-20','10:00','podium','concert','OK éditeur');
reset role;

-- Partage de position : seul le détenteur du secret met à jour
set local role anon;
do $$ declare j jsonb; begin
  if not public.partager_position('ABCD2345','secret-secret-secret-secret-1234','Awa',3.891,11.5005,12) then raise exception 'création du partage refusée'; end if;
  if public.partager_position('ABCD2345','mauvais-secret-mauvais-secret-00','Pirate',0,0,1) then raise exception 'mise à jour sans le bon secret'; end if;
  j := public.lire_position('ABCD2345');
  if (j->>'nom') <> 'Awa' or (j->>'lat')::float <> 3.891 then raise exception 'position lue fausse : %', j; end if;
  begin perform 1 from public.positions; raise exception 'anon lit la table positions'; exception when insufficient_privilege then null; end;
  perform public.arreter_partage('ABCD2345','secret-secret-secret-secret-1234');
  if public.lire_position('ABCD2345') is not null then raise exception 'partage non arrêté'; end if;
end $$;
reset role;
rollback;
\echo 'Billetterie et positions : OK'
