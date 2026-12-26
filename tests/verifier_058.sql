-- Tests de la migration 058 : relevé des erreurs de l'application.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000058a1', 'admin58@exemple.be'), ('00000000-0000-0000-0000-0000000058a2', 'agent58@exemple.be') on conflict do nothing;
insert into public.staff (user_id, nom) values ('00000000-0000-0000-0000-0000000058a1', 'Admin 58'), ('00000000-0000-0000-0000-0000000058a2', 'Agent 58') on conflict do nothing;
update public.staff set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000058a1';
update public.staff set role = 'agent' where user_id = '00000000-0000-0000-0000-0000000058a2';
delete from public.erreurs_application;
set local role anon;
do $t$ begin
  perform public.signaler_erreur('{"message":"TypeError: x de jean@exemple.be au +32 470 12 34 56","source":"https://inscription.odyssee-env.com/js/app.js?v=1:12:5","page":"event/soiree?jeton=abc","version":"odc-v106-4176230"}');
  perform public.signaler_erreur('{"message":"TypeError: x de jean@exemple.be au +32 470 12 34 56","source":"https://inscription.odyssee-env.com/js/app.js?v=1:12:5","page":"event/soiree","version":"odc-v106-4176230"}');
  perform public.signaler_erreur('{"message":"   "}');
  begin perform count(*) from public.erreurs_application; raise exception 'ÉCHEC : table lisible par anon';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.odyris_erreurs_lire(10); raise exception 'ÉCHEC : relevé lisible par anon';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
do $t$ declare r record; begin
  if (select count(*) from public.erreurs_application) <> 1 then raise exception 'ÉCHEC : doublon non regroupé ou message vide enregistré'; end if;
  select * into r from public.erreurs_application;
  if r.nombre <> 2 then raise exception 'ÉCHEC : compteur (%)', r.nombre; end if;
  if r.message like '%jean@%' or r.message like '%470%' then raise exception 'ÉCHEC : données personnelles gardées (%)', r.message; end if;
  if r.version <> 'odc-v106-4176230' then raise exception 'ÉCHEC : version abîmée (%)', r.version; end if;
  if r.source like '%?%' or r.page like '%jeton%' then raise exception 'ÉCHEC : paramètres gardés (% / %)', r.source, r.page; end if;
end $t$;
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000058a2';
do $t$ begin
  begin perform public.odyris_erreurs_lire(10); raise exception 'ÉCHEC : agent autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000058a1';
do $t$ begin
  if (select count(*) from public.odyris_erreurs_lire(10)) <> 1 then raise exception 'ÉCHEC : administrateur sans relevé'; end if;
end $t$;
reset role;
\echo 'verifier_058 : OK'
rollback;
