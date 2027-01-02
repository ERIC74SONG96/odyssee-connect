-- Tests de la migration 064 : demandes d'espace organisateur.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000064a1', 'super64@exemple.be', now()), ('00000000-0000-0000-0000-0000000064a2', 'agent64@exemple.be', now()),
  ('00000000-0000-0000-0000-0000000064a3', 'aline64@exemple.be', now()), ('00000000-0000-0000-0000-0000000064a4', 'autre64@exemple.be', now()) on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000064a1', 'Super 64', 'admin'), ('00000000-0000-0000-0000-0000000064a2', 'Agent 64', 'agent') on conflict do nothing;

create function pg_temp.refuse(q text, motif text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not ilike motif then raise exception 'ÉCHEC : « % » au lieu de « % »', sqlerrm, motif; end if; return; end;
  raise exception 'ÉCHEC : accepté alors que refus attendu (%)', q;
end $$;
grant execute on function pg_temp.refuse(text, text) to anon, authenticated;

-- 1. Visiteur sans compte : envoi, doublon, saisies refusées, aucun accès direct
set local role anon;
do $t$ declare r jsonb; r2 jsonb; i int; begin
  r := public.demander_espace('{"nom":" Aline ","organisation":"Club 64","email":"Aline64@Exemple.be","type_evenement":"fete","statut":"acceptee"}');
  if r ->> 'reference' not like 'ESP-%' then raise exception 'ÉCHEC : référence %', r; end if;
  r2 := public.demander_espace('{"nom":"Aline","organisation":"club 64","email":"aline64@exemple.be","type_evenement":"fete"}');
  if r2 <> r then raise exception 'ÉCHEC : doublon enregistré'; end if;
  perform pg_temp.refuse($q$select public.demander_espace('{"organisation":"Club","email":"a@b.be","type_evenement":"fete"}')$q$, '%nom%');
  perform pg_temp.refuse($q$select public.demander_espace('{"nom":"A","organisation":"C","email":"a@b.be","type_evenement":"fete"}')$q$, '%organisation%');
  perform pg_temp.refuse($q$select public.demander_espace('{"nom":"A","organisation":"Club","email":"ab.be","type_evenement":"fete"}')$q$, '%e-mail invalide%');
  perform pg_temp.refuse($q$select public.demander_espace('{"nom":"A","organisation":"Club","email":"a@b.be"}')$q$, '%type%');
  perform pg_temp.refuse('select public.demander_espace(null)', 'Demande invalide');
  for i in 2..3 loop perform public.demander_espace(jsonb_build_object('nom', 'A', 'organisation', 'Club 64-' || i, 'email', 'aline64@exemple.be', 'type_evenement', 'sport')); end loop;
  perform pg_temp.refuse($q$select public.demander_espace('{"nom":"A","organisation":"Club 64-4","email":"aline64@exemple.be","type_evenement":"fete"}')$q$, 'Trop de demandes%');
  perform pg_temp.refuse('select * from public.demandes_espace', '%permission denied%');
  perform pg_temp.refuse('select public.odyris_demandes_espace()', '%permission denied%');
  perform pg_temp.refuse($q$select public.odyris_demande_espace_refuser(gen_random_uuid())$q$, '%permission denied%');
  perform pg_temp.refuse($q$select public.odyris_demande_espace_accepter(gen_random_uuid(), '{}')$q$, '%permission denied%');
end $t$;

-- 2. Compte ordinaire ou agent : aucun accès, même en double authentification
set local role authenticated;
do $t$ declare u text; begin
  perform set_config('request.jwt.aal', 'aal2', true);
  foreach u in array array['00000000-0000-0000-0000-0000000064a3', '00000000-0000-0000-0000-0000000064a2'] loop
    perform set_config('request.jwt.uid', u, true);
    perform pg_temp.refuse('select public.odyris_demandes_espace()', 'Accès réservé%');
    perform pg_temp.refuse($q$select public.odyris_demande_espace_refuser(gen_random_uuid())$q$, 'Accès réservé%');
    perform pg_temp.refuse($q$select public.odyris_demande_espace_accepter(gen_random_uuid(), '{}')$q$, 'Accès réservé%');
    perform pg_temp.refuse('select * from public.demandes_espace', '%permission denied%');
  end loop;
end $t$;

-- 3. Administrateur : liste, double authentification, acceptation, refus
do $t$ declare l jsonb; a uuid; b uuid; c uuid; r jsonb; begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000064a1', true);
  l := public.odyris_demandes_espace('nouvelle');
  select (x ->> 'id')::uuid into a from jsonb_array_elements(l) x where x ->> 'organisation' = 'Club 64' and x ->> 'nom' = 'Aline' and x ->> 'email' = 'aline64@exemple.be';
  select (x ->> 'id')::uuid into b from jsonb_array_elements(l) x where x ->> 'organisation' = 'Club 64-2';
  select (x ->> 'id')::uuid into c from jsonb_array_elements(l) x where x ->> 'organisation' = 'Club 64-3';
  if a is null or b is null or c is null then raise exception 'ÉCHEC : liste %', l; end if;
  perform set_config('request.jwt.aal', 'aal1', true);
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"club-64"}')$q$, a), '%double authentification%');
  perform pg_temp.refuse(format('select public.odyris_demande_espace_refuser(%L)', b), '%double authentification%');
  perform set_config('request.jwt.aal', 'aal2', true);
  perform set_config('request.jwt.mfa_ts', extract(epoch from now() - interval '1 hour')::text, true);
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"club-64"}')$q$, a), 'Reconfirmez%');
  perform set_config('request.jwt.mfa_ts', '', true);
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"Club 64 !"}')$q$, a), 'Adresse invalide%');
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"odyssee"}')$q$, a), 'Adresse invalide%');
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"club-64","type":"x"}')$q$, a), 'Type%');
  r := public.odyris_demande_espace_accepter(a, '{"nom":"Club Soixante-Quatre","slug":"club-64","type":"club"}');
  if r ->> 'slug' <> 'club-64' or r ->> 'email' <> 'aline64@exemple.be' or char_length(r ->> 'jeton') <> 64 then raise exception 'ÉCHEC : acceptation'; end if;
  perform set_config('test.jeton64', r ->> 'jeton', true);
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64","slug":"club-64b"}')$q$, a), '%déjà été traitée');
  perform pg_temp.refuse(format('select public.odyris_demande_espace_refuser(%L)', a), '%déjà traitée');
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club 64-2","slug":"club-64"}')$q$, b), '%déjà prise%');
  perform public.odyris_demande_espace_refuser(c);
  perform pg_temp.refuse(format($q$select public.odyris_demande_espace_accepter(%L, '{"nom":"Club","slug":"club-64c"}')$q$, c), '%déjà été traitée');
  l := public.odyris_demandes_espace();
  if (select count(*) from jsonb_array_elements(l) x where (x ->> 'id')::uuid = a and x ->> 'statut' = 'acceptee' and x ->> 'espace' = 'Club Soixante-Quatre'
        or (x ->> 'id')::uuid = b and x ->> 'statut' = 'nouvelle' or (x ->> 'id')::uuid = c and x ->> 'statut' = 'refusee') <> 3 then raise exception 'ÉCHEC : statuts %', l; end if;
end $t$;

-- 4. Le lien ne sert qu'à l'adresse du demandeur, qui devient responsable de son seul espace
do $t$ declare r jsonb; begin
  perform set_config('request.jwt.aal', 'aal1', true);
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000064a4', true);
  perform pg_temp.refuse('select public.accepter_invitation_equipe(current_setting(''test.jeton64''))', '%autre adresse%');
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000064a3', true);
  r := public.accepter_invitation_equipe(current_setting('test.jeton64'));
  if r ->> 'role' <> 'owner' then raise exception 'ÉCHEC : rôle %', r; end if;
end $t$;
reset role;
do $t$ begin
  if (select string_agg(o.slug || ':' || m.role, ',') from public.membres_organisation m join public.organisations o on o.id = m.organisation_id
       where m.user_id = '00000000-0000-0000-0000-0000000064a3') <> 'club-64:owner' then raise exception 'ÉCHEC : droits'; end if;
  if exists (select 1 from public.membres_organisation where user_id = '00000000-0000-0000-0000-0000000064a4') then raise exception 'ÉCHEC : intrus'; end if;
  if (select count(*) from public.odyris_journal where action like 'demande_espace_%') <> 2 then raise exception 'ÉCHEC : journal'; end if;
  if exists (select 1 from public.odyris_journal where details::text like '%' || current_setting('test.jeton64') || '%') then raise exception 'ÉCHEC : jeton dans le journal'; end if;
end $t$;
rollback;
\echo 'verifier_064 : OK'
