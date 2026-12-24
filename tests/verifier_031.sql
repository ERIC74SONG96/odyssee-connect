-- Tests de la migration 031 : billet retrouvable (lien personnel) et renvoi par l'organisateur.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000031a1', 'owner31@exemple.be'), ('00000000-0000-0000-0000-0000000031a2', 'scan31@exemple.be'),
  ('00000000-0000-0000-0000-0000000031a3', 'lect31@exemple.be'), ('00000000-0000-0000-0000-0000000031b1', 'autre31@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000031a000', 'org-31', 'Organisation 31'), ('00000000-0000-0000-0000-00000031b000', 'org-31b', 'Autre 31') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000310e01', 'evenement', 'soiree', 'Soirée 31', true, 'soiree-31', '00000000-0000-0000-0000-00000031a000', current_date + 5, 'participation');
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000031a000', '00000000-0000-0000-0000-0000000031a1', 'owner'), ('00000000-0000-0000-0000-00000031a000', '00000000-0000-0000-0000-0000000031a2', 'scanner'),
  ('00000000-0000-0000-0000-00000031a000', '00000000-0000-0000-0000-0000000031a3', 'lecteur'), ('00000000-0000-0000-0000-00000031b000', '00000000-0000-0000-0000-0000000031b1', 'owner');
create temp table t31 (cle text primary key, val text);
grant all on t31 to anon, authenticated;

-- Inscription anonyme, puis lecture du billet par le lien personnel
set local role anon;
do $t$ declare b jsonb; r jsonb; begin
  b := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', '00000000-0000-0000-0000-000000310e01', 'nom', 'Test', 'prenom', 'Awa', 'telephone', '+32470310031', 'personnes', 2));
  insert into t31 values ('ref', b ->> 'reference'), ('jeton', b ->> 'jeton');
  r := public.billet_public(b ->> 'reference', b ->> 'jeton');
  if (r ->> 'valide')::boolean is not true or r ->> 'prenom' <> 'Awa' or (r ->> 'personnes')::int <> 2 or r -> 'evenement' ->> 'slug' <> 'soiree-31' then raise exception 'ÉCHEC : billet_public %', r; end if;
  if r::text ~ '470310031|telephone|email' then raise exception 'ÉCHEC : billet_public révèle des coordonnées %', r; end if;
  if (public.billet_public(b ->> 'reference', repeat('a', 64)) ->> 'valide')::boolean then raise exception 'ÉCHEC : faux jeton accepté'; end if;
  if (public.billet_public('PAR-ZZZZ99', b ->> 'jeton') ->> 'valide')::boolean then raise exception 'ÉCHEC : mauvaise référence acceptée'; end if;
  if (public.billet_public(b ->> 'reference', 'x') ->> 'valide')::boolean then raise exception 'ÉCHEC : jeton mal formé accepté'; end if;
  begin perform public.org_renvoyer_billet('00000000-0000-0000-0000-000000310e01', b ->> 'reference'); raise exception 'ÉCHEC : anonyme peut renvoyer';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

-- Accueil (scanner), lecteur et responsable d'une autre organisation : refusés
set local role authenticated;
do $t$ declare u text; begin
  foreach u in array array['00000000-0000-0000-0000-0000000031a2', '00000000-0000-0000-0000-0000000031a3', '00000000-0000-0000-0000-0000000031b1'] loop
    perform set_config('request.jwt.uid', u, true);
    begin perform public.org_renvoyer_billet('00000000-0000-0000-0000-000000310e01', (select val from t31 where cle = 'ref'));
      raise exception 'ÉCHEC : % peut renvoyer un billet', u;
    exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  end loop;
end $t$;

-- Responsable : nouveau jeton ; l'ancien QR ne passe plus, le nouveau oui
do $t$ declare r jsonb; v_ancien text := (select val from t31 where cle = 'jeton'); v_ref text := (select val from t31 where cle = 'ref'); p jsonb; begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000031a1', true);
  r := public.org_renvoyer_billet('00000000-0000-0000-0000-000000310e01', lower(v_ref));
  if r ->> 'jeton' !~ '^[0-9a-f]{64}$' or r ->> 'jeton' = v_ancien or r ->> 'reference' <> v_ref or r ->> 'telephone' <> '+32470310031' then raise exception 'ÉCHEC : renvoi %', r; end if;
  if (public.billet_public(v_ref, v_ancien) ->> 'valide')::boolean then raise exception 'ÉCHEC : l''ancien lien reste valable'; end if;
  if (public.billet_public(v_ref, r ->> 'jeton') ->> 'valide')::boolean is not true then raise exception 'ÉCHEC : le nouveau lien ne marche pas'; end if;
  p := public.pointer_billet('ODC|B|' || v_ancien, '00000000-0000-0000-0000-000000310e01');
  if p ->> 'resultat' <> 'invalide' then raise exception 'ÉCHEC : l''ancien QR passe encore (%)', p; end if;
  p := public.pointer_billet('ODC|B|' || (r ->> 'jeton'), '00000000-0000-0000-0000-000000310e01');
  if p ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : le nouveau QR ne passe pas (%)', p; end if;
  if (public.billet_public(v_ref, r ->> 'jeton') ->> 'present')::boolean is not true then raise exception 'ÉCHEC : présence non indiquée'; end if;
  -- Inscription annulée : pas de renvoi
  perform public.org_annuler_inscription('00000000-0000-0000-0000-000000310e01', v_ref);
  begin perform public.org_renvoyer_billet('00000000-0000-0000-0000-000000310e01', v_ref); raise exception 'ÉCHEC : renvoi d''un billet annulé';
  exception when raise_exception then if sqlerrm not like '%annulée%' then raise; end if; end;
  if (public.billet_public(v_ref, r ->> 'jeton') ->> 'annule')::boolean is not true then raise exception 'ÉCHEC : annulation non indiquée'; end if;
end $t$;
reset role;
do $t$ begin
  if not exists (select 1 from public.odyris_journal where action = 'organisateur_renvoyer_billet') then raise exception 'ÉCHEC : renvoi non journalisé'; end if;
end $t$;
rollback;
\echo 'verifier_031 : OK'
