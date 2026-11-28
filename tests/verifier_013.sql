-- Tests de la migration 013 (registre des Hackathons par édition).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000013aa', 'staff13@exemple.cm'),
  ('00000000-0000-0000-0000-0000000013bb', 'admin13@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom) values
  ('00000000-0000-0000-0000-0000000013aa', 'Staff Treize') on conflict do nothing;
insert into public.staff (user_id, nom, role) values
  ('00000000-0000-0000-0000-0000000013bb', 'Admin Treize', 'admin') on conflict do nothing;

-- 1. Non-staff : lectures et actions refusées ------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000000bb';
do $t$ begin
  begin perform * from public.odyris_hackathons_lister();
    raise exception 'ÉCHEC : non-staff a listé les éditions';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message lister inattendu : %', sqlerrm; end if;
  end;
  begin perform public.odyris_hackathon_creer('Pirate', null, null);
    raise exception 'ÉCHEC : non-staff a créé une édition';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message creer inattendu : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 2. Staff : créer une édition, ajouter des participants -------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000013aa';
do $t$
declare v_id uuid; v_pid uuid; n int; np bigint; nl bigint;
begin
  v_id := public.odyris_hackathon_creer('HK Test 013', 'Yaoundé', date '2026-07-03');
  if v_id is null then raise exception 'ÉCHEC : création édition'; end if;

  perform public.odyris_participant_ajouter(v_id, 'Essomba', 'Paul', 'Alpha', 'Tri des déchets', 'participant', true, null, 'paul@ex.cm', 'Yaoundé');
  v_pid := public.odyris_participant_ajouter(v_id, 'Ngo', 'Marie', 'Alpha', 'Tri des déchets', 'participant', false, null, null, null);
  perform public.odyris_participant_ajouter(v_id, 'Kamga', 'Jean', 'Beta', 'Compostage', 'mentor', false, null, null, null);

  -- comptes dans la liste des éditions
  select nb_participants, nb_laureats into np, nl from public.odyris_hackathons_lister() where id = v_id;
  if np <> 3 then raise exception 'ÉCHEC : nb_participants = %', np; end if;
  if nl <> 1 then raise exception 'ÉCHEC : nb_laureats = %', nl; end if;

  -- liste des participants de l'édition
  select count(*) into n from public.odyris_hackathon_participants(v_id);
  if n <> 3 then raise exception 'ÉCHEC : participants = %', n; end if;

  -- bascule lauréat
  perform public.odyris_participant_laureat(v_pid, true);
  select count(*) into nl from public.odyris_hackathon_participants(v_id) where laureat;
  if nl <> 2 then raise exception 'ÉCHEC : lauréats après bascule = %', nl; end if;

  -- retirer un participant
  perform public.odyris_participant_retirer(v_pid);
  select count(*) into n from public.odyris_hackathon_participants(v_id);
  if n <> 2 then raise exception 'ÉCHEC : participants après retrait = %', n; end if;

  -- changer le statut de l'édition
  perform public.odyris_hackathon_statut(v_id, 'en_cours');
  if (select statut from public.hackathons where id = v_id) <> 'en_cours' then raise exception 'ÉCHEC : statut édition'; end if;

  -- validations
  begin perform public.odyris_participant_ajouter(v_id, 'X', null, null, null, 'roi', false, null, null, null);
    raise exception 'ÉCHEC : rôle invalide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%Rôle invalide%' then raise exception 'ÉCHEC : message rôle inattendu : %', sqlerrm; end if;
  end;
  begin perform public.odyris_participant_ajouter(v_id, '  ', null, null, null, 'participant', false, null, null, null);
    raise exception 'ÉCHEC : nom vide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%requis%' then raise exception 'ÉCHEC : message nom inattendu : %', sqlerrm; end if;
  end;
  begin perform public.odyris_participant_ajouter('00000000-0000-0000-0000-0000000000ff', 'Y', null, null, null, 'participant', false, null, null, null);
    raise exception 'ÉCHEC : participant sur édition inexistante';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%introuvable%' then raise exception 'ÉCHEC : message édition inattendu : %', sqlerrm; end if;
  end;
  begin perform public.odyris_hackathon_statut(v_id, 'n_importe');
    raise exception 'ÉCHEC : statut édition invalide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%Statut invalide%' then raise exception 'ÉCHEC : message statut inattendu : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 3. Suppression d'une édition : staff non-admin refusé -------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000013aa';
do $t$ declare v_id uuid;
begin
  select id into v_id from public.hackathons where nom = 'HK Test 013';
  begin perform public.odyris_hackathon_supprimer(v_id);
    raise exception 'ÉCHEC : staff non-admin a supprimé une édition';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message suppression inattendu : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 4. Suppression par l'admin : réussit et cascade -------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000013bb';
do $t$ declare v_id uuid; n int;
begin
  select id into v_id from public.hackathons where nom = 'HK Test 013';
  perform public.odyris_hackathon_supprimer(v_id);
  if exists (select 1 from public.hackathons where id = v_id) then raise exception 'ÉCHEC : édition non supprimée'; end if;
  select count(*) into n from public.hackathon_participants where hackathon_id = v_id;
  if n <> 0 then raise exception 'ÉCHEC : participants non supprimés en cascade = %', n; end if;
end $t$;
reset role;

-- 5. Audit présent (lecture directe superuser, hors rôle) -----------
do $t$ begin
  if (select count(*) from public.odyris_journal
        where action in ('hackathon_creer','participant_ajouter','participant_laureat',
                          'participant_retirer','hackathon_statut','hackathon_supprimer')) < 6 then
    raise exception 'ÉCHEC : actions Hackathon non journalisées';
  end if;
end $t$;

\echo 'Migration 013 : tous les tests passent'
rollback;
