#!/usr/bin/env bash
# Concurrence (028) : 8 demandes SIMULTANÉES de création de compte sur la même invitation.
# La réservation atomique ne doit accorder que 3 places, jamais plus.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
J=$(printf 'c%.0s' $(seq 1 64))
$P <<SQL
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000028c000', 'org-28-conc', 'Concurrence 28') on conflict do nothing;
insert into public.invitations_equipe (id, organisation_id, role, jeton_hash, expire_le)
  values ('00000000-0000-0000-0000-00000028c0e1', '00000000-0000-0000-0000-00000028c000', 'admin', public._empreinte('$J'), now() + interval '1 day') on conflict do nothing;
SQL
SORTIES=$(mktemp -d)
for i in $(seq 1 8); do
  ( $P -c "begin; select coalesce(public._reserver_creation_compte('$J', 'p$i@exemple.be')::text, 'refus'); select pg_sleep(0.5); commit;" > "$SORTIES/$i" 2>&1 ) &
done
wait
ACCORDEES=$(cat "$SORTIES"/* | grep -c '00000000-0000-0000-0000-00000028c0e1' || true)
COMPTEUR=$($P -c "select comptes_crees from public.invitations_equipe where id = '00000000-0000-0000-0000-00000028c0e1';")
$P -c "delete from public.organisations where id = '00000000-0000-0000-0000-00000028c000';"
rm -rf "$SORTIES"
if [[ "$ACCORDEES" != "3" || "$COMPTEUR" != "3" ]]; then
  echo "ÉCHEC : réservations simultanées (accordées : $ACCORDEES, compteur : $COMPTEUR)"; exit 1
fi
echo 'verifier_028_concurrence : OK (8 demandes simultanées, 3 places accordées)'
