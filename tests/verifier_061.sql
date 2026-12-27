-- Tests de la migration 061 : moyens de paiement des dons, durcissements.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000061a1', 'couple61@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom, statut) values ('00000000-0000-0000-0000-0000000061f1', 'mariage61', 'Mariage 61', 'active');
insert into public.membres_organisation (organisation_id, user_id, role) values ('00000000-0000-0000-0000-0000000061f1', '00000000-0000-0000-0000-0000000061a1', 'owner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription, lieu, organisation_id) values
  ('00000000-0000-0000-0000-000000610e01', 'evenement', 'soiree', 'Mariage C et D', true, 'mariage-c-d-61', current_date + 30, 'participation', 'Salle', '00000000-0000-0000-0000-0000000061f1');
create temp table t61 (code text) on commit drop;
grant all on t61 to authenticated, anon;
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000061a1';
do $t$ declare r jsonb; begin
  r := public.org_modifier_visibilite('00000000-0000-0000-0000-000000610e01', 'prive');
  insert into t61 values (r ->> 'code_invitation');
  begin perform public.org_modifier_dons('00000000-0000-0000-0000-000000610e01', true, 'XAF', null, '[{"type":"orange_money","valeur":"12345"}]'); raise exception 'ÉCHEC : numéro invalide accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_dons('00000000-0000-0000-0000-000000610e01', true, 'XAF', null, '[{"type":"lien","valeur":"javascript:alert(1)"}]'); raise exception 'ÉCHEC : lien non https accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_dons('00000000-0000-0000-0000-000000610e01', true, 'XAF', null, '[{"type":"bitcoin","valeur":"x"}]'); raise exception 'ÉCHEC : type inconnu accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_dons('00000000-0000-0000-0000-000000610e01', true, 'XAF', null, null); raise exception 'ÉCHEC : dons sans moyen ni instructions';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.org_modifier_dons('00000000-0000-0000-0000-000000610e01', true, 'XAF', null,
    '[{"type":"orange_money","valeur":"+237 699 00 00 00","titulaire":"C et D"},{"type":"mtn_marchand","valeur":"123456"},{"type":"lien","valeur":"https://pay.wave.com/m/ABC"},{"type":"iban","valeur":"be71 0961 2345 6769","titulaire":"C et D"}]');
  r := public.org_tableau('00000000-0000-0000-0000-000000610e01') -> 'evenement' -> 'dons_moyens';
  if r -> 0 ->> 'valeur' <> '699000000' or r -> 3 ->> 'valeur' <> 'BE71096123456769' or jsonb_array_length(r) <> 4 then raise exception 'ÉCHEC : moyens normalisés (%)', r; end if;
end $t$;
reset role;
set local role anon;
do $t$ declare v_code text := (select code from t61); v jsonb; begin
  select x into v from public.evenement_invitation(v_code) x;
  if jsonb_array_length(v -> 'dons_moyens') <> 4 then raise exception 'ÉCHEC : moyens absents de la fiche (%)', v; end if;
  perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000610e01','nom','Tante','montant',20000,'moyen','orange_money','invitation',v_code));
  perform public.declarer_contribution(jsonb_build_object('evenement_id','00000000-0000-0000-0000-000000610e01','nom','Oncle','montant',10000,'moyen','paypal','invitation',v_code));
  begin perform public.creer_billet('{"evenement_id":"00000000-0000-0000-0000-00000061ffff","nom":"X","prenom":"Y","telephone":"+32470610001","email":"x61@exemple.be","consentement":true}');
    raise exception 'ÉCHEC : événement inexistant accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; if sqlerrm not like 'Événement introuvable%' then raise exception 'ÉCHEC : message attendu « Événement introuvable », reçu %', sqlerrm; end if; end;
  if exists (select 1 from public.evenement_invitation(repeat('a', 100000))) then raise exception 'ÉCHEC : code géant'; end if;
end $t$;
reset role;
do $t$ begin
  if (select moyen from public.contributions where nom = 'Tante') <> 'orange_money' then raise exception 'ÉCHEC : moyen non enregistré'; end if;
  if (select moyen from public.contributions where nom = 'Oncle') is not null then raise exception 'ÉCHEC : moyen inconnu gardé'; end if;
end $t$;
\echo 'verifier_061 : OK'
rollback;
