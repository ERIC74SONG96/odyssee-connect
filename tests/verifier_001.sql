-- Vérifie les règles d'accès du schéma YA-FE (public anonyme, organisateur, inconnu connecté)
\set ON_ERROR_STOP 1
begin;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','orga@yafe.test'),('00000000-0000-0000-0000-00000000000b','autre@yafe.test');
insert into public.organisateurs values ('00000000-0000-0000-0000-00000000000a','Orga','admin');
insert into public.programme (jour,heure,zone,categorie,titre_fr) values ('2026-12-20','20:30','podium','concert','Visible');
insert into public.programme (jour,heure,zone,categorie,titre_fr,publie) values ('2026-12-20','21:30','podium','concert','Cache',false);
insert into public.avis (note) values (4);

-- 1. Public anonyme
set local role anon;
do $$ begin
  if (select count(*) from public.programme) <> 1 then raise exception 'anon doit voir 1 ligne publiée'; end if;
  insert into public.demandes_exposant (entreprise,contact,telephone,categorie) values ('Ent','Awa','+237 690000000','artisanat');
  insert into public.signalements (zone,type) values ('eco','dechets');
  insert into public.avis (note) values (5);
  begin perform 1 from public.avis; raise exception 'anon ne doit pas lire les avis'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.demandes_exposant; raise exception 'anon ne doit pas lire les demandes'; exception when insufficient_privilege then null; end;
  begin insert into public.programme (jour,heure,zone,categorie,titre_fr) values ('2026-12-20','10:00','podium','concert','Pirate'); raise exception 'anon ne doit pas écrire le programme';
  exception when insufficient_privilege then null; end;
  begin insert into public.demandes_exposant (entreprise,contact,telephone,categorie,statut) values ('Ent','Awa','+237 690000000','artisanat','acceptee'); raise exception 'anon ne doit pas forcer le statut';
  exception when insufficient_privilege or check_violation then null; end;
  begin insert into public.avis (note) values (9); raise exception 'note hors bornes acceptée'; exception when check_violation then null; end;
  begin insert into public.programme (jour,heure,zone,categorie,titre_fr) values ('2027-02-01','10:00','podium','concert','x'); exception when check_violation or insufficient_privilege then null; end;
end $$;
reset role;

-- 2. Utilisateur connecté mais pas organisateur
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  if (select count(*) from public.programme) <> 1 then raise exception 'non-orga voit les lignes masquées'; end if;
  if (select count(*) from public.avis) <> 0 then raise exception 'non-orga lit les avis'; end if;
  update public.programme set titre_fr = 'Pirate';
  if exists (select 1 from public.programme where titre_fr = 'Pirate') then raise exception 'non-orga modifie le programme'; end if;
end $$;
reset role;

-- 3. Organisateur
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  if not public.est_organisateur() then raise exception 'orga non reconnu'; end if;
  if (select count(*) from public.programme) <> 2 then raise exception 'orga doit voir les lignes masquées'; end if;
  if (select count(*) from public.avis) <> 2 then raise exception 'orga doit lire les avis'; end if;
  if (select count(*) from public.demandes_exposant) <> 1 then raise exception 'orga doit lire les demandes'; end if;
  update public.demandes_exposant set statut = 'acceptee';
  update public.signalements set traite = true;
  insert into public.annonces (texte_fr, urgente) values ('Pluie : le concert commence à 21 h', true);
  delete from public.programme where titre_fr = 'Cache';
end $$;
reset role;
rollback;
\echo 'Règles d''accès YA-FE : OK'
