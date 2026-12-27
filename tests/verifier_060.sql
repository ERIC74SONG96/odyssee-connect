-- Tests de la migration 060 : événements privés et dons déclarés.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000060a1', 'couple60@exemple.be'), ('00000000-0000-0000-0000-0000000060a2', 'autre60@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom, statut) values ('00000000-0000-0000-0000-0000000060f1', 'mariage60', 'Mariage 60', 'active');
insert into public.membres_organisation (organisation_id, user_id, role) values ('00000000-0000-0000-0000-0000000060f1', '00000000-0000-0000-0000-0000000060a1', 'owner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu, organisation_id, modules) values
  ('00000000-0000-0000-0000-000000600e01', 'evenement', 'soiree', 'Mariage A et B', true, 'mariage-a-b-60', current_date + 30, 'participation', 'Salle', '00000000-0000-0000-0000-0000000060f1', '{"mini_app":true}');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000060a2';
do $t$ begin
  begin perform public.org_modifier_visibilite('00000000-0000-0000-0000-000000600e01', 'prive'); raise exception 'ÉCHEC : non-membre autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000060a1';
create temp table t60 (code text) on commit drop;
grant all on t60 to authenticated, anon;
do $t$ declare r jsonb; r2 jsonb; begin
  r := public.org_modifier_visibilite('00000000-0000-0000-0000-000000600e01', 'prive');
  if r ->> 'code_invitation' !~ '^[a-z0-9]{24}$' then raise exception 'ÉCHEC : code (%)', r; end if;
  r2 := public.org_modifier_visibilite('00000000-0000-0000-0000-000000600e01', 'prive');
  if r2 ->> 'code_invitation' <> r ->> 'code_invitation' then raise exception 'ÉCHEC : code changé sans demande'; end if;
  r2 := public.org_modifier_visibilite('00000000-0000-0000-0000-000000600e01', 'prive', true);
  if r2 ->> 'code_invitation' = r ->> 'code_invitation' then raise exception 'ÉCHEC : nouveau lien non créé'; end if;
  insert into t60 values (r2 ->> 'code_invitation');
  begin perform public.org_modifier_dons('00000000-0000-0000-0000-000000600e01', true, 'XAF', ''); raise exception 'ÉCHEC : dons sans instructions';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.org_modifier_dons('00000000-0000-0000-0000-000000600e01', true, 'xaf', E'Orange Money 6 99 00 00 00\nau nom de A et B');
  if (public.org_tableau('00000000-0000-0000-0000-000000600e01') -> 'evenement' ->> 'code_invitation') <> r2 ->> 'code_invitation' then raise exception 'ÉCHEC : tableau sans lien'; end if;
end $t$;
reset role;
set local role anon;
do $t$ declare v_code text := (select code from t60); v jsonb; begin
  if exists (select 1 from public.evenements_publics() where id = '00000000-0000-0000-0000-000000600e01') then raise exception 'ÉCHEC : événement privé dans la liste publique'; end if;
  if public.espace_public('mariage-a-b-60') is not null then raise exception 'ÉCHEC : espace privé lisible sans code'; end if;
  if public.espace_public('mariage-a-b-60', v_code) is null then raise exception 'ÉCHEC : espace privé illisible avec le code'; end if;
  if exists (select 1 from public.evenement_invitation('aaaaaaaaaaaaaaaaaaaaaaaa')) then raise exception 'ÉCHEC : faux code accepté'; end if;
  select x into v from public.evenement_invitation(upper(v_code)) x;
  if v ->> 'titre' <> 'Mariage A et B' or not (v ->> 'dons_actifs')::boolean or v ->> 'dons_devise' <> 'XAF' or v ->> 'visibilite' <> 'prive' then raise exception 'ÉCHEC : invitation (%)', v; end if;
  if v ? 'code_invitation' then raise exception 'ÉCHEC : code renvoyé dans la fiche'; end if;
  begin perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-000000600e01","nom":"I","prenom":"Sans","telephone":"+32470600001","email":"s60@exemple.be","consentement":true}');
    raise exception 'ÉCHEC : billet sans code accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.creer_billet(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','I','prenom','Faux','telephone','+32470600002','email','f60@exemple.be','consentement',true,'invitation','bbbbbbbbbbbbbbbbbbbbbbbb'));
    raise exception 'ÉCHEC : billet avec faux code accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.creer_billet(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','Invite','prenom','Ok','telephone','+32470600003','email','o60@exemple.be','consentement',true,'invitation',v_code));
  begin perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','Tonton','montant',50000)); raise exception 'ÉCHEC : don sans code';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','Tonton','montant',-5,'invitation',v_code)); raise exception 'ÉCHEC : montant négatif';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','Tonton Paul','montant','50000','message','Félicitations !','invitation',v_code));
  perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000600e01','nom','Tata','montant',25000.5,'invitation',v_code));
  begin perform count(*) from public.contributions; raise exception 'ÉCHEC : dons lisibles par anon';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000060a2';
do $t$ begin
  begin perform public.org_contributions('00000000-0000-0000-0000-000000600e01'); raise exception 'ÉCHEC : dons lisibles par un autre compte';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000060a1';
do $t$ declare r jsonb; v_id uuid; begin
  r := public.org_contributions('00000000-0000-0000-0000-000000600e01');
  if jsonb_array_length(r -> 'lignes') <> 2 or (r -> 'totaux' -> 0 ->> 'annonce')::numeric <> 75000.5 or (r -> 'totaux' -> 0 ->> 'recu')::numeric <> 0 then raise exception 'ÉCHEC : liste des dons (%)', r; end if;
  v_id := (select (l ->> 'id')::uuid from jsonb_array_elements(r -> 'lignes') l where l ->> 'nom' = 'Tonton Paul');
  perform public.org_marquer_contribution('00000000-0000-0000-0000-000000600e01', v_id, true);
  r := public.org_contributions('00000000-0000-0000-0000-000000600e01');
  if (r -> 'totaux' -> 0 ->> 'recu')::numeric <> 50000 then raise exception 'ÉCHEC : don reçu non compté'; end if;
  -- Retour en public : la liste publique le montre, l'ancien code ne donne plus rien.
  perform public.org_modifier_visibilite('00000000-0000-0000-0000-000000600e01', 'public');
end $t$;
reset role;
do $t$ begin
  if not exists (select 1 from public.evenements_publics() where id = '00000000-0000-0000-0000-000000600e01') then raise exception 'ÉCHEC : retour en public'; end if;
  if exists (select 1 from public.evenement_invitation((select code from t60))) then raise exception 'ÉCHEC : code encore valable en public'; end if;
end $t$;
\echo 'verifier_060 : OK'
rollback;
