-- Tests de la migration 043 : une déclaration corrigée n'est plus perdue (historique).
\set ON_ERROR_STOP on
begin;
update public.reglages_inscriptions set ouvertes = true, quota = 100000 where id = 1;
insert into public.inscriptions (reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, paiement_avant)
values ('ODY-43A001', 'Test43', 'P', '+237690043001', date '1991-03-04', 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', now() + interval '48 hours');
insert into public.dons (reference, nom, telephone, montant) values ('DON-43A001', 'Donateur', '+237690043002', 2000);
set local role anon;
do $t$ begin
  perform public.declarer_paiement('ODY-43A001', '+237690043001', 'mtn', 'MTN-43-0001');
  perform public.declarer_paiement('ODY-43A001', '+237690043001', 'mtn', 'MTN-43-0001');   -- même transaction : sans trace
  perform public.declarer_paiement('ODY-43A001', '+237690043001', 'orange', 'OM-43-0002'); -- correction : l'ancienne est gardée
end $t$;
reset role;
-- Dons : fonction fermée au public depuis 054 (Fonds retiré) ; le cœur reste testé avec le rôle propriétaire.
do $t$ begin
  perform public.declarer_don('DON-43A001', '+237690043002', 'mtn', 'MTN-43-D001');
  perform public.declarer_don('DON-43A001', '+237690043002', 'mtn', 'MTN-43-D002');
  -- Autre téléphone : refusé par le cœur, et rien n'est écrit dans l'historique
  begin perform public.declarer_don('DON-43A001', '+237690099999', 'mtn', 'MTN-43-D003'); raise exception 'ÉCHEC : mauvais numéro accepté';
  exception when raise_exception then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
do $t$ begin
  if (select string_agg(type || ':' || transaction_id, ',' order by id) from public.historique_declarations where reference in ('ODY-43A001', 'DON-43A001'))
     <> 'inscription:MTN-43-0001,don:MTN-43-D001' then raise exception 'ÉCHEC : historique %', (select string_agg(type || ':' || transaction_id, ',' order by id) from public.historique_declarations); end if;
  if (select transaction_id from public.inscriptions where reference = 'ODY-43A001') <> 'OM-43-0002' then raise exception 'ÉCHEC : correction non appliquée'; end if;
  if has_table_privilege('anon', 'public.historique_declarations', 'select') or has_table_privilege('authenticated', 'public.historique_declarations', 'select')
     or has_function_privilege('anon', 'public._declarer_don_coeur(text, text, text, text)', 'execute') then raise exception 'ÉCHEC : droits'; end if;
end $t$;
rollback;
\echo 'verifier_043 : OK (déclaration corrigée gardée dans l''historique, inscriptions et dons)'
