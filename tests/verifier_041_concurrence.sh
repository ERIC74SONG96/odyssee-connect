#!/usr/bin/env bash
# Concurrence (041) : deux responsables se retirent MUTUELLEMENT en même temps depuis Odyris.
# odyris_org_retirer verrouille la ligne de l'organisation : la seconde opération attend la
# première, puis est refusée. L'organisation garde exactement un responsable.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
O='00000000-0000-0000-0000-00000041c000'; U1='00000000-0000-0000-0000-00000041c0a1'; U2='00000000-0000-0000-0000-00000041c0a2'
$P <<SQL
insert into auth.users (id, email) values ('$U1','c41a@exemple.be'), ('$U2','c41b@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('$O', 'org-41-conc', 'Concurrence 41') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values ('$O','$U1','owner'), ('$O','$U2','owner') on conflict do nothing;
SQL
appel() {  # $1 = acteur, $2 = personne retirée, $3 = attente avant validation
  echo "begin; set local role authenticated;
    select set_config('request.jwt.uid', '$1', true), set_config('request.jwt.aal', 'aal2', true);
    select public.odyris_org_retirer('$O', '$2'); select pg_sleep($3); commit;"
}
( $P -c "$(appel $U1 $U2 2)" >/dev/null 2>&1 || true ) &
A=$!
sleep 0.7
B_SORTIE=$($P -c "$(appel $U2 $U1 0)" 2>&1 || true)
wait $A
RESTE=$($P -c "select string_agg(user_id::text, ',') from public.membres_organisation where organisation_id = '$O' and role = 'owner';")
$P -c "delete from public.organisations where id = '$O'; delete from auth.users where id in ('$U1','$U2');"
if [[ "$RESTE" != "$U1" || "$B_SORTIE" != *"Accès réservé"* ]]; then
  echo "ÉCHEC : retraits mutuels simultanés (B : $B_SORTIE ; responsables restants : $RESTE)"; exit 1
fi
echo 'verifier_041_concurrence : OK (retrait mutuel simultané : le second est refusé, un responsable reste)'
