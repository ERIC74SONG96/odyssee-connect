-- Tests de la migration 021 (billets QR, pointage) et 022 (soirée du CMCI).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000021a1', 'scanner-cmci@exemple.be'),
  ('00000000-0000-0000-0000-0000000021a2', 'lecteur-cmci@exemple.be'),
  ('00000000-0000-0000-0000-0000000021b1', 'scanner-autre@exemple.cm'),
  ('00000000-0000-0000-0000-0000000021d1', 'staff21@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000021d1', 'Staff Vingt-et-un', 'admin') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000021b000', 'org-21-autre', 'Autre org') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role)
  select id, '00000000-0000-0000-0000-0000000021a1'::uuid, 'scanner' from public.organisations where slug = 'cmci-centre-universitaire'
  union all select id, '00000000-0000-0000-0000-0000000021a2'::uuid, 'lecteur' from public.organisations where slug = 'cmci-centre-universitaire'
  union all select '00000000-0000-0000-0000-00000021b000'::uuid, '00000000-0000-0000-0000-0000000021b1'::uuid, 'scanner'
  on conflict do nothing;
-- Un 2e événement (autre organisation) pour le test « autre événement »
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-0000002e0b01', 'evenement', 'conference', 'Conférence autre org', true, 'conf-21-autre',
   '00000000-0000-0000-0000-00000021b000', current_date + 20, 'participation');
-- L'événement semé par 022 est daté du 31/12/2026 : on le remet dans le futur, sinon ces tests échouent une fois la date passée.
update public.evenements set date_debut = current_date + 5, date_fin = current_date + 5 where slug = 'cmci-nouvel-an-2027';

-- ---------- 1. Seed : la soirée du CMCI est publique ------------------
do $t$ declare v record; begin
  select * into v from public.evenements_publics() where slug = 'cmci-nouvel-an-2027';
  if v.id is null then raise exception 'ÉCHEC : soirée du CMCI absente des événements publics'; end if;
  if v.type <> 'soiree' or v.inscription <> 'participation' or v.organisation_nom <> 'CMCI-Centre Universitaire Bruxelles' then
    raise exception 'ÉCHEC : soirée du CMCI mal configurée (%)', row_to_json(v);
  end if;
  if v.couleur <> '#0B2A6B' then raise exception 'ÉCHEC : couleurs du CMCI non reprises'; end if;
end $t$;

-- ---------- 2. Inscription anonyme avec billet -------------------------
create temp table billets (nom text, ref text, jeton text) on commit drop;
grant all on billets to anon, authenticated;
set local role anon;
set local request.jwt.uid = '';
do $t$ declare r jsonb; v_ev uuid := (select id from public.evenements_publics() where slug = 'cmci-nouvel-an-2027'); begin
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', v_ev, 'prenom', 'Awa', 'nom', 'Test', 'telephone', '+32470000001', 'personnes', 3));
  if r ->> 'reference' !~ '^PAR-' or length(r ->> 'jeton') <> 64 then raise exception 'ÉCHEC : billet mal formé %', r; end if;
  insert into billets values ('awa', r ->> 'reference', r ->> 'jeton');
  r := public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', v_ev, 'prenom', 'Bob', 'nom', 'Essai', 'telephone', '+32470000002'));
  insert into billets values ('bob', r ->> 'reference', r ->> 'jeton');
  -- Doublon refusé
  begin
    perform public.creer_billet(jsonb_build_object('email', 'test@exemple.be', 'consentement', true, 'evenement_id', v_ev, 'prenom', 'Awa', 'nom', 'Test', 'telephone', '+32470000001'));
    raise exception 'ÉCHEC : double inscription acceptée';
  exception when raise_exception then if sqlerrm not like '%déjà inscrit%' then raise; end if; end;
  -- L'anonyme ne peut pas pointer
  begin
    perform public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa'), v_ev);
    raise exception 'ÉCHEC : un anonyme a pu pointer';
  exception when insufficient_privilege or raise_exception then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
  end;
  -- L'anonyme ne lit pas les participations ni les pointages
  begin
    if exists (select 1 from public.participations) then raise exception 'ÉCHEC : participations lisibles par un anonyme'; end if;
  exception when insufficient_privilege then null; end;
  begin
    if exists (select 1 from public.pointages) then raise exception 'ÉCHEC : pointages lisibles par un anonyme'; end if;
  exception when insufficient_privilege then null; end;
end $t$;
reset role;

-- Le jeton n'est jamais stocké, seule son empreinte
do $t$ begin
  if exists (select 1 from public.participations p join billets b on b.ref = p.reference where p.jeton_hash = b.jeton) then
    raise exception 'ÉCHEC : jeton stocké en clair';
  end if;
  if exists (select 1 from public.participations p join billets b on b.ref = p.reference where p.jeton_hash is null) then
    raise exception 'ÉCHEC : billet sans empreinte';
  end if;
end $t$;

-- ---------- 3. Rôles -----------------------------------------------------
set local role authenticated;
-- Lecteur du CMCI : ne peut pas pointer
set local request.jwt.uid = '00000000-0000-0000-0000-0000000021a2';
do $t$ begin
  perform public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa'),
                                (select id from public.evenements where slug = 'cmci-nouvel-an-2027'));
  raise exception 'ÉCHEC : un lecteur a pu pointer';
exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end $t$;
-- Scanner d'une autre organisation : ne peut pas pointer au CMCI
set local request.jwt.uid = '00000000-0000-0000-0000-0000000021b1';
do $t$ begin
  perform public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa'),
                                (select id from public.evenements where slug = 'cmci-nouvel-an-2027'));
  raise exception 'ÉCHEC : le scanner d''une autre organisation a pu pointer';
exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end $t$;
-- … et pour son propre événement, le billet du CMCI est « autre événement »
do $t$ declare r jsonb; begin
  r := public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa'), '00000000-0000-0000-0000-0000002e0b01');
  if r ->> 'resultat' <> 'autre_evenement' or r ->> 'prenom' is not null then raise exception 'ÉCHEC : billet d''un autre événement mal traité %', r; end if;
end $t$;

-- ---------- 4. Pointage par le scanner du CMCI --------------------------
set local request.jwt.uid = '00000000-0000-0000-0000-0000000021a1';
do $t$ declare r jsonb; v_ev uuid := (select id from public.evenements where slug = 'cmci-nouvel-an-2027'); begin
  r := public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa'), v_ev);
  if r ->> 'resultat' <> 'accepte' or r ->> 'prenom' <> 'Awa' or (r ->> 'personnes')::int <> 3 or r ->> 'initiale' <> 'T' then
    raise exception 'ÉCHEC : 1er passage %', r;
  end if;
  r := public.pointer_billet('ODC|B|' || (select jeton from billets where nom = 'awa') || '|', v_ev);
  if r ->> 'resultat' <> 'deja' or r ->> 'arrivee_le' is null then raise exception 'ÉCHEC : 2e passage non refusé %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('0', 64), v_ev);
  if r ->> 'resultat' <> 'invalide' then raise exception 'ÉCHEC : faux jeton accepté %', r; end if;
  r := public.pointer_billet('n''importe quoi', v_ev);
  if r ->> 'resultat' <> 'invalide' then raise exception 'ÉCHEC : texte quelconque accepté %', r; end if;
  -- Secours : la référence seule ne suffit pas ; il faut les 4 derniers chiffres du téléphone
  r := public.pointer_billet(lower((select ref from billets where nom = 'bob')), v_ev);
  if r ->> 'resultat' <> 'verification' or r ->> 'prenom' is not null then raise exception 'ÉCHEC : référence seule acceptée %', r; end if;
  r := public.pointer_billet((select ref from billets where nom = 'bob'), v_ev, '9999');
  if r ->> 'resultat' <> 'verification' then raise exception 'ÉCHEC : mauvais chiffres acceptés %', r; end if;
  r := public.pointer_billet(lower((select ref from billets where nom = 'bob')), v_ev, '0002');
  if r ->> 'resultat' <> 'accepte' or r ->> 'prenom' <> 'Bob' then raise exception 'ÉCHEC : pointage par référence %', r; end if;
  r := public.pointage_resume(v_ev);
  if (r ->> 'inscrits')::int <> 4 or (r ->> 'presents')::int <> 4 or (r ->> 'pointes')::int <> 2 then raise exception 'ÉCHEC : compteurs %', r; end if;
  -- Le scanner ne lit ni les participations ni l'historique
  if exists (select 1 from public.pointages) then raise exception 'ÉCHEC : historique lisible par un scanner'; end if;
end $t$;
reset role;

do $t$ begin
  if (select count(*) from public.pointages p join public.evenements e on e.id = p.evenement_id where e.slug = 'cmci-nouvel-an-2027') <> 7 then
    raise exception 'ÉCHEC : historique des scans incomplet';
  end if;
  if (select statut from public.participations p join billets b on b.ref = p.reference where b.nom = 'awa') <> 'present' then
    raise exception 'ÉCHEC : statut « present » non posé';
  end if;
end $t$;

-- ---------- 4 bis. Secours bloqué après 5 essais erronés -------------------
do $t$ declare r jsonb; v_ev uuid := (select id from public.evenements where slug = 'cmci-nouvel-an-2027'); v_ref text; begin
  insert into public.participations (reference, evenement_id, nom, prenom, telephone, personnes)
    values ('PAR-ZZ2101', v_ev, 'Force', 'Brute', '+32470000777', 1);
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000021a1', true);
  execute 'set local role authenticated';
  for i in 1..5 loop
    r := public.pointer_billet('PAR-ZZ2101', v_ev, lpad(i::text, 4, '0'));
    if r ->> 'resultat' <> 'verification' then raise exception 'ÉCHEC : essai % %', i, r; end if;
  end loop;
  r := public.pointer_billet('PAR-ZZ2101', v_ev, '0777');
  if r ->> 'resultat' <> 'bloque' then raise exception 'ÉCHEC : secours non bloqué après 5 essais %', r; end if;
  execute 'reset role';
end $t$;

-- ---------- 4 ter. Ni scanner ni lecteur ne lisent l'historique ni les inscriptions
set local role authenticated;
do $t$ declare u text; begin
  foreach u in array array['00000000-0000-0000-0000-0000000021a1', '00000000-0000-0000-0000-0000000021a2'] loop
    perform set_config('request.jwt.uid', u, true);
    if exists (select 1 from public.pointages) then raise exception 'ÉCHEC : historique lisible par %', u; end if;
    if exists (select 1 from public.participations) then raise exception 'ÉCHEC : participations lisibles par %', u; end if;
    begin perform public._empreinte('x'); raise exception 'ÉCHEC : _empreinte exécutable par %', u;
    exception when insufficient_privilege then null; end;
    begin perform public._peut_pointer(gen_random_uuid()); raise exception 'ÉCHEC : _peut_pointer exécutable par %', u;
    exception when insufficient_privilege then null; end;
  end loop;
end $t$;
reset role;

-- ---------- 5. Staff Odyssée : peut pointer partout ---------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000021d1';
do $t$ declare r jsonb; begin
  r := public.pointage_resume((select id from public.evenements where slug = 'cmci-nouvel-an-2027'));
  if (r ->> 'billets')::int <> 3 then raise exception 'ÉCHEC : staff sans accès au résumé %', r; end if;
end $t$;
reset role;

rollback;
\echo 'verifier_021 : OK'
