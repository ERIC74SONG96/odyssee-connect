-- Tests de la migration 041 : Odyris par organisation (cloisonnement, fiche, journal, équipe).
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000041a1', 'owner41@exemple.be'), ('00000000-0000-0000-0000-0000000041a2', 'admin41@exemple.be'),
  ('00000000-0000-0000-0000-0000000041a3', 'scan41@exemple.be'),  ('00000000-0000-0000-0000-0000000041a4', 'owner41b@exemple.be'),
  ('00000000-0000-0000-0000-0000000041a5', 'super41@exemple.be'), ('00000000-0000-0000-0000-0000000041a6', 'inconnu41@exemple.be')
on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000041a5', 'Super 41', 'admin') on conflict do nothing;
insert into public.organisations (id, slug, nom, couleur) values
  ('00000000-0000-0000-0000-00000041a000', 'org-41', 'Organisation 41', '#123456'),
  ('00000000-0000-0000-0000-00000041b000', 'org-41b', 'Autre 41', null) on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut) values
  ('00000000-0000-0000-0000-000000410e01', 'evenement', 'soiree', 'Soirée 41', true, 'soiree-41', '00000000-0000-0000-0000-00000041a000', current_date + 5),
  ('00000000-0000-0000-0000-000000410e02', 'evenement', 'soiree', 'Gala 41B', true, 'gala-41b', '00000000-0000-0000-0000-00000041b000', current_date + 6);
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000041a000', '00000000-0000-0000-0000-0000000041a1', 'owner'),
  ('00000000-0000-0000-0000-00000041a000', '00000000-0000-0000-0000-0000000041a2', 'admin'),
  ('00000000-0000-0000-0000-00000041a000', '00000000-0000-0000-0000-0000000041a3', 'scanner'),
  ('00000000-0000-0000-0000-00000041b000', '00000000-0000-0000-0000-0000000041a4', 'owner');
-- Même personne (même numéro) inscrite aux deux organisations ; une inscription annulée chez 41.
insert into public.participations (reference, evenement_id, nom, prenom, telephone, email, statut) values
  ('PAR-41A001', '00000000-0000-0000-0000-000000410e01', 'Mbarga', 'Salla', '+237 690 41 00 01', 'salla@exemple.cm', 'inscrit'),
  ('PAR-41A002', '00000000-0000-0000-0000-000000410e01', 'Mbarga', 'Salla', '+237690410001', null, 'annule'),
  ('PAR-41A003', '00000000-0000-0000-0000-000000410e01', 'Essomba', 'Paul', '+237690410002', null, 'present'),
  ('PAR-41B001', '00000000-0000-0000-0000-000000410e02', 'Mbarga', 'Salla', '+237690410001', 'secret-41b@exemple.cm', 'inscrit'),
  ('PAR-41B002', '00000000-0000-0000-0000-000000410e02', 'Seulement', 'B', '+237690410099', null, 'inscrit');

set local role authenticated;
do $t$ declare r jsonb; o uuid := '00000000-0000-0000-0000-00000041a000'; b uuid := '00000000-0000-0000-0000-00000041b000'; begin
  perform set_config('request.jwt.aal', 'aal1', true);
  -- 1. Contexte : le responsable ne voit que son organisation, avec ses couleurs
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  r := public.odyris_org_contexte();
  if jsonb_array_length(r -> 'organisations') <> 1 or r -> 'organisations' -> 0 ->> 'role' <> 'owner'
     or r -> 'organisations' -> 0 ->> 'couleur' <> '#123456' then raise exception 'ÉCHEC : contexte %', r; end if;
  -- L'accueil (scanner) n'entre pas dans Odyris
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a3', true);
  if jsonb_array_length(public.odyris_org_contexte() -> 'organisations') <> 0 then raise exception 'ÉCHEC : scanner admis'; end if;
  begin perform public.odyris_org_tableau(o); raise exception 'ÉCHEC : scanner voit le tableau';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  -- Super-admin : toutes les organisations
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a5', true);
  if (select count(*) from jsonb_array_elements(public.odyris_org_contexte() -> 'organisations') x
       where x ->> 'slug' in ('org-41','org-41b')) <> 2 then raise exception 'ÉCHEC : super-admin incomplet'; end if;

  -- 2. Cloisonnement : le responsable de 41B ne voit rien de 41
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a4', true);
  begin perform public.odyris_org_tableau(o); raise exception 'ÉCHEC : autre organisation voit le tableau';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.odyris_org_personnes(o); raise exception 'ÉCHEC : autre organisation voit les personnes';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.odyris_org_fiche(o, '237690410001'); raise exception 'ÉCHEC : autre organisation voit la fiche';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.odyris_org_journal(o); raise exception 'ÉCHEC : autre organisation voit le journal';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  -- Inconnu : refusé
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a6', true);
  begin perform public.odyris_org_tableau(o); raise exception 'ÉCHEC : inconnu voit le tableau';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;

  -- 3. Tableau de bord du responsable
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  r := public.odyris_org_tableau(o);
  if (r -> 'totaux' ->> 'inscrits')::int <> 2 or (r -> 'totaux' ->> 'presents')::int <> 1 or (r -> 'totaux' ->> 'annules')::int <> 1
     or (r -> 'totaux' ->> 'personnes')::int <> 2 or (r -> 'totaux' ->> 'evenements')::int <> 1 or (r -> 'totaux' ->> 'equipe')::int <> 3
     or jsonb_array_length(r -> 'evenements') <> 1 or r::text like '%Gala 41B%' then raise exception 'ÉCHEC : tableau %', r; end if;

  -- 4. Personnes : regroupées par numéro, seulement les événements de 41
  r := public.odyris_org_personnes(o);
  if jsonb_array_length(r) <> 2 then raise exception 'ÉCHEC : personnes %', r; end if;
  if r::text like '%secret-41b%' or r::text like '%Seulement%' then raise exception 'ÉCHEC : donnée d''une autre organisation : %', r; end if;
  if (select (x ->> 'inscriptions')::int from jsonb_array_elements(r) x where x ->> 'cle' = '237690410001') <> 1
     or (select x ->> 'email' from jsonb_array_elements(r) x where x ->> 'cle' = '237690410001') <> 'salla@exemple.cm'
    then raise exception 'ÉCHEC : regroupement %', r; end if;
  if jsonb_array_length(public.odyris_org_personnes(o, 'essom')) <> 1 then raise exception 'ÉCHEC : recherche par nom'; end if;
  if jsonb_array_length(public.odyris_org_personnes(o, '410002')) <> 1 then raise exception 'ÉCHEC : recherche par numéro'; end if;
  if jsonb_array_length(public.odyris_org_personnes(o, '%')) <> 0 then raise exception 'ÉCHEC : joker %% non échappé'; end if;
  begin perform public.odyris_org_personnes(o, repeat('x', 81)); raise exception 'ÉCHEC : recherche trop longue acceptée';
  exception when raise_exception then if sqlerrm <> 'Recherche trop longue' then raise; end if; end;

  -- 5. Fiche : seulement les opérations de 41
  r := public.odyris_org_fiche(o, '237690410001');
  if jsonb_array_length(r -> 'operations') <> 2 or r::text like '%PAR-41B%' then raise exception 'ÉCHEC : fiche %', r; end if;
  begin perform public.odyris_org_fiche(o, '237690410099'); raise exception 'ÉCHEC : fiche d''une personne d''une autre organisation';
  exception when raise_exception then if sqlerrm <> 'Personne introuvable' then raise; end if; end;
  begin perform public.odyris_org_fiche(o, '12%'); raise exception 'ÉCHEC : clé invalide acceptée';
  exception when raise_exception then if sqlerrm <> 'Personne introuvable' then raise; end if; end;

  -- 6. Journal : les consultations sont tracées et rattachées à l'organisation, avec l'e-mail de l'acteur
  r := public.odyris_org_journal(o);
  if not exists (select 1 from jsonb_array_elements(r) x where x ->> 'action' = 'odyris_org_fiche' and x ->> 'acteur' = 'owner41@exemple.be')
    then raise exception 'ÉCHEC : journal %', r; end if;
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a4', true);
  if exists (select 1 from jsonb_array_elements(public.odyris_org_journal(b)) x where x ->> 'acteur' = 'owner41@exemple.be')
    then raise exception 'ÉCHEC : journal d''une autre organisation visible'; end if;

  -- 7. Équipe : inviter exige une double authentification récente
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  begin perform public.odyris_org_inviter(o, 'scanner'); raise exception 'ÉCHEC : invitation sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise; end if; end;
  perform set_config('request.jwt.aal', 'aal2', true);
  perform set_config('request.jwt.mfa_ts', (extract(epoch from now()) - 3600)::text, true);
  begin perform public.odyris_org_inviter(o, 'scanner'); raise exception 'ÉCHEC : invitation avec MFA ancienne';
  exception when raise_exception then if sqlerrm not like 'Reconfirmez%' then raise; end if; end;
  perform set_config('request.jwt.mfa_ts', extract(epoch from now())::text, true);
  r := public.odyris_org_inviter(o, 'admin', 'Nouvel.Admin@exemple.be');
  if r ->> 'jeton' !~ '^[0-9a-f]{64}$' then raise exception 'ÉCHEC : jeton %', r; end if;
  r := public.odyris_org_equipe(o);
  if jsonb_array_length(r -> 'membres') <> 3 or jsonb_array_length(r -> 'invitations') <> 1
     or r -> 'invitations' -> 0 ->> 'email' <> 'nouvel.admin@exemple.be' or r::text ~ '[0-9a-f]{64}' then raise exception 'ÉCHEC : équipe %', r; end if;
  begin perform public.odyris_org_inviter(o, 'roi'); raise exception 'ÉCHEC : rôle inconnu accepté';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;

  -- 8. Administrateur : seulement l'accueil et les lecteurs
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a2', true);
  begin perform public.odyris_org_inviter(o, 'owner'); raise exception 'ÉCHEC : admin invite un responsable';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;
  begin perform public.odyris_org_annuler_invitation(o, (select (x ->> 'id')::uuid from jsonb_array_elements(public.odyris_org_equipe(o) -> 'invitations') x where x ->> 'role' = 'admin'));
    raise exception 'ÉCHEC : admin annule l''invitation d''un admin';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;
  r := public.odyris_org_equipe(o);
  if exists (select 1 from jsonb_array_elements(r -> 'invitations') x where x ->> 'role' = 'admin' and x ->> 'email' is not null)
     or not exists (select 1 from jsonb_array_elements(r -> 'invitations') x where x ->> 'role' = 'admin' and (x ->> 'reservee')::boolean)
    then raise exception 'ÉCHEC : adresse réservée d''une invitation admin visible par un admin %', r; end if;
  perform public.odyris_org_inviter(o, 'lecteur');
  perform public.odyris_org_changer_role(o, '00000000-0000-0000-0000-0000000041a3', 'lecteur');
  begin perform public.odyris_org_changer_role(o, '00000000-0000-0000-0000-0000000041a3', 'admin'); raise exception 'ÉCHEC : admin promeut en admin';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;
  begin perform public.odyris_org_changer_role(o, '00000000-0000-0000-0000-0000000041a1', 'lecteur'); raise exception 'ÉCHEC : admin rétrograde le responsable';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;
  begin perform public.odyris_org_retirer(o, '00000000-0000-0000-0000-0000000041a1'); raise exception 'ÉCHEC : admin retire le responsable';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas%' then raise; end if; end;
  begin perform public.odyris_org_retirer(o, '00000000-0000-0000-0000-0000000041a2'); raise exception 'ÉCHEC : retrait de soi-même';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas retirer votre propre%' then raise; end if; end;
  begin perform public.odyris_org_retirer(o, '00000000-0000-0000-0000-0000000041a4'); raise exception 'ÉCHEC : retrait d''un étranger à l''équipe';
  exception when raise_exception then if sqlerrm not like '%ne fait pas partie%' then raise; end if; end;

  -- 9. Responsable : retire l'administrateur, ne peut pas se modifier lui-même
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  perform public.odyris_org_retirer(o, '00000000-0000-0000-0000-0000000041a2');
  begin perform public.odyris_org_changer_role(o, '00000000-0000-0000-0000-0000000041a1', 'admin'); raise exception 'ÉCHEC : se rétrograde soi-même';
  exception when raise_exception then if sqlerrm not like 'Vous ne pouvez pas modifier votre propre%' then raise; end if; end;
  -- Ne gère pas l'équipe d'une autre organisation
  begin perform public.odyris_org_retirer(b, '00000000-0000-0000-0000-0000000041a4'); raise exception 'ÉCHEC : agit sur une autre organisation';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;

  -- 10. Super-admin : le dernier responsable reste protégé
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a5', true);
  begin perform public.odyris_org_changer_role(o, '00000000-0000-0000-0000-0000000041a1', 'admin'); raise exception 'ÉCHEC : dernier responsable rétrogradé';
  exception when raise_exception then if sqlerrm not like '%dernier responsable%' then raise; end if; end;
end $t$;
reset role;

-- 11. Journal : actions d'équipe tracées et rattachées ; acteur pas dans « staff » → e-mail
do $t$ begin
  if (select count(*) from public.odyris_journal where organisation_id = '00000000-0000-0000-0000-00000041a000'
       and action in ('odyris_org_inviter','odyris_org_changer_role','odyris_org_retirer')) <> 4
    then raise exception 'ÉCHEC : actions d''équipe non tracées'; end if;
  if not exists (select 1 from public.membres_organisation where organisation_id = '00000000-0000-0000-0000-00000041a000'
                  and user_id = '00000000-0000-0000-0000-0000000041a3' and role = 'lecteur') then raise exception 'ÉCHEC : rôle non changé'; end if;
  if exists (select 1 from public.membres_organisation where user_id = '00000000-0000-0000-0000-0000000041a2') then raise exception 'ÉCHEC : admin non retiré'; end if;
  -- Une action existante (journal via l'événement) est rattachée automatiquement
  perform public._odyris_log('organisateur_liste_inscrits', '00000000-0000-0000-0000-000000410e01', '{}'::jsonb);
  if (select organisation_id from public.odyris_journal where action = 'organisateur_liste_inscrits'
       and cible = '00000000-0000-0000-0000-000000410e01' order by at desc limit 1) <> '00000000-0000-0000-0000-00000041a000'
    then raise exception 'ÉCHEC : rattachement par l''événement'; end if;
  -- La cible réelle prime : un détail « organisation » d'une autre organisation ne détourne pas la ligne
  perform public._odyris_log('organisateur_modifier_espace', '00000000-0000-0000-0000-000000410e01',
    jsonb_build_object('organisation', '00000000-0000-0000-0000-00000041b000'));
  if (select organisation_id from public.odyris_journal where action = 'organisateur_modifier_espace'
       and cible = '00000000-0000-0000-0000-000000410e01' order by at desc limit 1) <> '00000000-0000-0000-0000-00000041a000'
    then raise exception 'ÉCHEC : rattachement détourné par les détails'; end if;
  -- Fiche : personne tracée par empreinte, jamais le numéro en clair ; consultation du journal tracée
  if exists (select 1 from public.odyris_journal where action = 'odyris_org_fiche' and (details::text like '%690410001%' or details ->> 'personne' is null))
    then raise exception 'ÉCHEC : trace de la fiche'; end if;
  if not exists (select 1 from public.odyris_journal where action = 'odyris_org_journal' and organisation_id = '00000000-0000-0000-0000-00000041a000')
    then raise exception 'ÉCHEC : consultation du journal non tracée'; end if;
  perform public._odyris_log('valider_paiement', 'ODY-INCONNU', '{}'::jsonb);
  if (select organisation_id from public.odyris_journal where cible = 'ODY-INCONNU' limit 1) is not null then raise exception 'ÉCHEC : rattachement erroné'; end if;
  if has_table_privilege('authenticated', 'public.odyris_journal', 'insert') then raise exception 'ÉCHEC : journal modifiable'; end if;
end $t$;

-- 12. Organisation suspendue : plus d'accès pour ses membres, le super-admin garde la main
update public.organisations set statut = 'suspendue' where id = '00000000-0000-0000-0000-00000041a000';
set local role authenticated;
do $t$ begin
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  perform set_config('request.jwt.aal', 'aal1', true);
  begin perform public.odyris_org_tableau('00000000-0000-0000-0000-00000041a000'); raise exception 'ÉCHEC : organisation suspendue accessible';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a5', true);
  perform public.odyris_org_tableau('00000000-0000-0000-0000-00000041a000');
  -- Un membre d'une organisation suspendue ne modifie plus l'équipe
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000041a1', true);
  perform set_config('request.jwt.aal', 'aal2', true);
  begin perform public.odyris_org_inviter('00000000-0000-0000-0000-00000041a000', 'lecteur'); raise exception 'ÉCHEC : invitation dans une organisation suspendue';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
reset role;

-- 13. Public (anon) : aucun accès ; fonctions internes non appelables
set local role anon;
do $t$ begin
  begin perform public.odyris_org_contexte(); raise exception 'ÉCHEC : anon accepté';
  exception when insufficient_privilege then null; end;
  begin perform public.odyris_org_tableau('00000000-0000-0000-0000-00000041a000'); raise exception 'ÉCHEC : anon accepté';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;
do $t$ begin
  if has_function_privilege('authenticated', 'public._odyris_role_org(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._odyris_org_de_ligne(text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public._odyris_exiger_org(uuid)', 'execute')
    then raise exception 'ÉCHEC : fonction interne exposée'; end if;
end $t$;
rollback;
\echo 'verifier_041 : OK (Odyris par organisation : cloisonnement, fiche, journal, équipe sous MFA)'
