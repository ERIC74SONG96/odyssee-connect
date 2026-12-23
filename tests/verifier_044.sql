-- Tests de la migration 044 : Brussels Green Hackathon 2027 à jour, sans image.
\set ON_ERROR_STOP on
do $t$ begin
  if not exists (select 1 from public.evenements where slug = 'brussels-hackathon-2027'
                  and titre = 'Brussels Green Hackathon 2027' and lieu = 'ULB, Campus du Solbosch' and image is null and date_debut = '2027-04-24')
    then raise exception 'ÉCHEC : hackathon de Bruxelles non mis à jour'; end if;
end $t$;
\echo 'verifier_044 : OK (Brussels Green Hackathon 2027 à jour)'
