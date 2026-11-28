-- Tests de la migration 015 (registre des Ambassadeurs).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000015aa', 'staff15@exemple.cm'),
  ('00000000-0000-0000-0000-0000000015bb', 'admin15@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom) values
  ('00000000-0000-0000-0000-0000000015aa', 'Staff Quinze') on conflict do nothing;
insert into public.staff (user_id, nom, role) values
  ('00000000-0000-0000-0000-0000000015bb', 'Admin Quinze', 'admin') on conflict do nothing;

-- 1. Non-staff refusé ------------------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000000bb';
do $t$ begin
  begin perform * from public.odyris_ambassadeurs_lister(null);
    raise exception 'ÉCHEC : non-staff a listé les ambassadeurs';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message lister : %', sqlerrm; end if;
  end;
  begin perform public.odyris_ambassadeur_creer('Pirate');
    raise exception 'ÉCHEC : non-staff a créé un ambassadeur';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message creer : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 2. Staff : créer, lister, modifier, statut, filtre -----------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000015aa';
do $t$
declare v_id uuid; n int; v_nom text; v_com text; v_st text;
begin
  v_id := public.odyris_ambassadeur_creer('Tchatchoua', 'Ida', 'Ixelles', 'AMB-001', date '2026-10-01', 'ida@ex.cm', '+237...', '12 rue X');
  if v_id is null then raise exception 'ÉCHEC : création'; end if;
  perform public.odyris_ambassadeur_creer('Lambert', 'Marie', 'Schaerbeek', 'AMB-002', null, null, null, null);

  select count(*) into n from public.odyris_ambassadeurs_lister(null);
  if n <> 2 then raise exception 'ÉCHEC : liste = %', n; end if;

  -- modifier (correction des champs)
  perform public.odyris_ambassadeur_modifier(v_id, 'Tchatchoua', 'Ida', 'Bastogne', 'AMB-001', date '2026-10-01', 'ida2@ex.cm', '+237999', '34 av. Y');
  select commune, email into v_com, v_nom from public.odyris_ambassadeurs_lister(null) where id = v_id;
  if v_com <> 'Bastogne' or v_nom <> 'ida2@ex.cm' then raise exception 'ÉCHEC : modification non prise en compte (% / %)', v_com, v_nom; end if;

  -- statut + filtre
  perform public.odyris_ambassadeur_statut(v_id, 'suspendu');
  select count(*) into n from public.odyris_ambassadeurs_lister('suspendu');
  if n <> 1 then raise exception 'ÉCHEC : filtre statut = %', n; end if;
  select count(*) into n from public.odyris_ambassadeurs_lister('actif');
  if n <> 1 then raise exception 'ÉCHEC : filtre actif = %', n; end if;

  -- validations
  begin perform public.odyris_ambassadeur_statut(v_id, 'n_importe');
    raise exception 'ÉCHEC : statut invalide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%Statut invalide%' then raise exception 'ÉCHEC : message statut : %', sqlerrm; end if;
  end;
  begin perform public.odyris_ambassadeur_creer('   ');
    raise exception 'ÉCHEC : nom vide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%requis%' then raise exception 'ÉCHEC : message nom : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 3. Suppression : staff non-admin refusé ---------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000015aa';
do $t$ declare v_id uuid;
begin
  select id into v_id from public.ambassadeurs where numero_carte = 'AMB-001';
  begin perform public.odyris_ambassadeur_supprimer(v_id);
    raise exception 'ÉCHEC : staff non-admin a supprimé';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message suppression : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 4. Suppression par l'admin ----------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000015bb';
do $t$ declare v_id uuid; n int;
begin
  select id into v_id from public.ambassadeurs where numero_carte = 'AMB-001';
  perform public.odyris_ambassadeur_supprimer(v_id);
  select count(*) into n from public.ambassadeurs;
  if n <> 1 then raise exception 'ÉCHEC : suppression (reste %)', n; end if;
end $t$;
reset role;

-- 5. Audit -----------------------------------------------------------
do $t$ begin
  if (select count(*) from public.odyris_journal
        where action in ('ambassadeur_creer','ambassadeur_modifier','ambassadeur_statut','ambassadeur_supprimer')) < 4 then
    raise exception 'ÉCHEC : actions ambassadeur non journalisées';
  end if;
end $t$;

\echo 'Migration 015 : tous les tests passent'
rollback;
