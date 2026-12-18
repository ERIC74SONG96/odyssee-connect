-- Tests de la migration 027 : équipe d'un événement gérée par le super-admin.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000027a1', 'membre27@exemple.be'),
  ('00000000-0000-0000-0000-0000000027a2', 'owner27@exemple.be'),
  ('00000000-0000-0000-0000-0000000027d1', 'Admin27@Exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000027d1', 'Admin 27', 'admin') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000027a000', 'org-27', 'Organisation 27') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut) values
  ('00000000-0000-0000-0000-000000270e01', 'evenement', 'soiree', 'Soirée 27', true, 'soiree-27', '00000000-0000-0000-0000-00000027a000', current_date + 5);
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000027a000', '00000000-0000-0000-0000-0000000027a1', 'scanner'),
  ('00000000-0000-0000-0000-00000027a000', '00000000-0000-0000-0000-0000000027a2', 'owner');

-- Fonction interne : réservée à la clé de service
do $t$ begin
  if has_function_privilege('authenticated', 'public._id_utilisateur_par_email(text)', 'execute')
     or has_function_privilege('anon', 'public._id_utilisateur_par_email(text)', 'execute') then
    raise exception 'ÉCHEC : _id_utilisateur_par_email exécutable par un client';
  end if;
  if not has_function_privilege('service_role', 'public._id_utilisateur_par_email(text)', 'execute') then
    raise exception 'ÉCHEC : la clé de service ne peut pas chercher un compte';
  end if;
  if public._id_utilisateur_par_email('  ADMIN27@exemple.CM ') <> '00000000-0000-0000-0000-0000000027d1' then raise exception 'ÉCHEC : recherche par e-mail (casse, espaces)'; end if;
  if public._id_utilisateur_par_email('inconnu@exemple.be') is not null then raise exception 'ÉCHEC : compte inconnu trouvé'; end if;
end $t$;

-- Un responsable d'organisation (non super-admin) ne gère pas l'équipe ici
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027a2';
do $t$ begin
  begin perform public.equipe_evenement('00000000-0000-0000-0000-000000270e01'); raise exception 'ÉCHEC : un owner lit l''équipe (e-mails)';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a1'); raise exception 'ÉCHEC : un owner retire';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;

-- Le super-admin lit l'équipe et retire une personne
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027d1';
do $t$ declare r jsonb; begin
  r := public.equipe_evenement('00000000-0000-0000-0000-000000270e01');
  if r -> 'organisation' ->> 'slug' <> 'org-27' or jsonb_array_length(r -> 'membres') <> 2 then raise exception 'ÉCHEC : équipe %', r; end if;
  if not (r -> 'membres')::text like '%membre27@exemple.be%' then raise exception 'ÉCHEC : e-mail absent'; end if;
  perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a1');
  if jsonb_array_length(public.equipe_evenement('00000000-0000-0000-0000-000000270e01') -> 'membres') <> 1 then raise exception 'ÉCHEC : retrait'; end if;
end $t$;
reset role;
do $t$ begin
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000027a1') then raise exception 'ÉCHEC : le compte a été supprimé'; end if;
  if not exists (select 1 from public.odyris_journal where action = 'equipe_retirer') then raise exception 'ÉCHEC : retrait non journalisé'; end if;
end $t$;
rollback;
\echo 'verifier_027 : OK'
