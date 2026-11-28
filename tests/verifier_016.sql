-- Tests de la migration 016 (messagerie d'équipe).
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000016aa', 'a16@exemple.cm'),
  ('00000000-0000-0000-0000-0000000016bb', 'b16@exemple.cm'),
  ('00000000-0000-0000-0000-0000000016cc', 'admin16@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom) values
  ('00000000-0000-0000-0000-0000000016aa', 'Alice Seize'),
  ('00000000-0000-0000-0000-0000000016bb', 'Bob Seize') on conflict do nothing;
insert into public.staff (user_id, nom, role) values
  ('00000000-0000-0000-0000-0000000016cc', 'Admin Seize', 'admin') on conflict do nothing;

-- 1. Non-staff refusé ------------------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000000bb';
do $t$ begin
  begin perform * from public.odyris_messages_lister(50);
    raise exception 'ÉCHEC : non-staff a lu les messages';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message lister : %', sqlerrm; end if;
  end;
  begin perform public.odyris_message_poster('coucou');
    raise exception 'ÉCHEC : non-staff a publié';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like 'Accès réservé%' then raise exception 'ÉCHEC : message poster : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 2. Alice publie, validations --------------------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000016aa';
do $t$ declare v_id uuid; v_nom text; n int;
begin
  v_id := public.odyris_message_poster('Bonjour l''équipe');
  if v_id is null then raise exception 'ÉCHEC : publication'; end if;
  select auteur_nom into v_nom from public.messages where id = v_id;
  if v_nom <> 'Alice Seize' then raise exception 'ÉCHEC : auteur_nom = %', v_nom; end if;
  begin perform public.odyris_message_poster('   ');
    raise exception 'ÉCHEC : message vide accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%vide%' then raise exception 'ÉCHEC : message vide : %', sqlerrm; end if;
  end;
  begin perform public.odyris_message_poster(repeat('x', 2001));
    raise exception 'ÉCHEC : message trop long accepté';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%trop long%' then raise exception 'ÉCHEC : message long : %', sqlerrm; end if;
  end;
end $t$;
reset role;

-- 3. Bob publie, lecture (ordre + est_moi) --------------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000016bb';
do $t$ declare n int; r record; premier text;
begin
  perform public.odyris_message_poster('Salut Alice');
  select count(*) into n from public.odyris_messages_lister(100);
  if n <> 2 then raise exception 'ÉCHEC : total messages = %', n; end if;
  -- ordre ancien -> récent : le 1er est celui d'Alice
  select auteur_nom into premier from public.odyris_messages_lister(100) limit 1;
  if premier <> 'Alice Seize' then raise exception 'ÉCHEC : ordre (1er = %)', premier; end if;
  -- est_moi : pour Bob, son message est est_moi=true, celui d'Alice false
  select count(*) into n from public.odyris_messages_lister(100) where est_moi;
  if n <> 1 then raise exception 'ÉCHEC : est_moi pour Bob = %', n; end if;
end $t$;
reset role;

-- 4. Suppression : Bob ne peut pas supprimer le message d'Alice -----
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000016bb';
do $t$ declare v_id uuid;
begin
  select id into v_id from public.messages where auteur_nom = 'Alice Seize' limit 1;
  begin perform public.odyris_message_supprimer(v_id);
    raise exception 'ÉCHEC : Bob a supprimé le message d''Alice';
  exception when others then
    if sqlerrm like 'ÉCHEC%' then raise; end if;
    if sqlerrm not like '%propres messages%' then raise exception 'ÉCHEC : message suppression : %', sqlerrm; end if;
  end;
  -- Bob supprime le sien : OK
  select id into v_id from public.messages where auteur_nom = 'Bob Seize' limit 1;
  perform public.odyris_message_supprimer(v_id);
end $t$;
reset role;

-- 5. Admin peut supprimer n'importe quel message --------------------
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000016cc';
do $t$ declare v_id uuid; n int;
begin
  select id into v_id from public.messages where auteur_nom = 'Alice Seize' limit 1;
  perform public.odyris_message_supprimer(v_id);
  select count(*) into n from public.messages;
  if n <> 0 then raise exception 'ÉCHEC : messages restants = %', n; end if;
end $t$;
reset role;

\echo 'Migration 016 : tous les tests passent'
rollback;
