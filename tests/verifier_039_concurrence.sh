#!/usr/bin/env bash
# Concurrence (039) : deux agents remettent le MÊME dossard au même moment → une seule remise acceptée.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
ID=00000000-0000-0000-0000-0000000039d1
STAFF=00000000-0000-0000-0000-0000000039d9
nettoyer() { $P -c "delete from public.inscriptions where id = '$ID'; delete from public.staff where user_id = '$STAFF'; delete from auth.users where id = '$STAFF';" >/dev/null; }
nettoyer
$P <<SQL
insert into auth.users (id, email) values ('$STAFF', 'staff39c@exemple.be');
insert into public.staff (user_id, nom) values ('$STAFF', 'Équipe 39c');
insert into public.inscriptions (id, reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, dossard)
values ('$ID', 'ODY-39C001', 'Conc', 'C', '+237690039901', date '1990-01-01', 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'paye', 3999);
SQL
SORTIES=$(mktemp -d)
for i in 1 2 3; do
  ( $P -c "begin; set local role authenticated; select set_config('request.jwt.uid', '$STAFF', true); select public.marquer_retrait('$ID', true); select pg_sleep(0.5); commit;" > "$SORTIES/$i" 2>&1 || true ) &
done
wait
REFUS=$(cat "$SORTIES"/* | grep -c 'Dossard déjà remis' || true)
REMISES=$($P -c "select count(*) from public.journal_retraits where inscription_id = '$ID' and action = 'remis';")
nettoyer; rm -rf "$SORTIES"
if [[ "$REMISES" != "1" || "$REFUS" != "2" ]]; then echo "ÉCHEC : double remise concurrente (remises : $REMISES, refus : $REFUS)"; exit 1; fi
echo 'verifier_039_concurrence : OK (3 remises simultanées du même dossard : 1 acceptée, 2 « déjà remis »)'
