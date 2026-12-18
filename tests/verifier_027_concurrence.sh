#!/usr/bin/env bash
# Concurrence (027) : deux retraits SIMULTANÉS des deux derniers responsables d'une
# organisation. Le verrou pris par le déclencheur _garder_un_responsable sérialise
# les deux transactions : la seconde doit être refusée, l'organisation garde un owner.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
$P <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000027c0a1','c1@exemple.be'), ('00000000-0000-0000-0000-00000027c0a2','c2@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000027c000', 'org-27-conc', 'Concurrence') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000027c000', '00000000-0000-0000-0000-00000027c0a1', 'owner'),
  ('00000000-0000-0000-0000-00000027c000', '00000000-0000-0000-0000-00000027c0a2', 'owner') on conflict do nothing;
SQL
# Transaction A : retire le 1er owner puis attend 2 s avant de valider.
( $P -c "begin; delete from public.membres_organisation where user_id = '00000000-0000-0000-0000-00000027c0a1'; select pg_sleep(2); commit;" >/dev/null ) &
A=$!
sleep 0.7
# Transaction B : retire le 2e owner pendant que A tient le verrou.
B_SORTIE=$($P -c "delete from public.membres_organisation where user_id = '00000000-0000-0000-0000-00000027c0a2';" 2>&1 || true)
wait $A
RESTE=$($P -c "select count(*) from public.membres_organisation where organisation_id = '00000000-0000-0000-0000-00000027c000' and role = 'owner';")
$P -c "delete from public.organisations where id = '00000000-0000-0000-0000-00000027c000'; delete from auth.users where id in ('00000000-0000-0000-0000-00000027c0a1','00000000-0000-0000-0000-00000027c0a2');"
if [[ "$B_SORTIE" != *"dernier responsable"* || "$RESTE" != "1" ]]; then
  echo "ÉCHEC : retraits concurrents des deux derniers responsables (B : $B_SORTIE ; owners restants : $RESTE)"; exit 1
fi
echo 'verifier_027_concurrence : OK (le second retrait simultané est refusé, un responsable reste)'
