#!/usr/bin/env bash
# Concurrence (038) : 99 déclarations reçues dans l'heure (journal), puis 2 déclarations SIMULTANÉES de deux numéros différents.
# Le coupe-circuit (100 / heure) ne doit en accepter qu'une : le compteur ne dépasse jamais 100.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
nettoyer() { $P -c "delete from public.inscriptions where reference like 'ODY-38Q%'; delete from public.journal_declarations_paiement;" >/dev/null; }
nettoyer
$P <<'SQL'
insert into public.journal_declarations_paiement (declare_at) select now() from generate_series(1, 99);
insert into public.inscriptions (reference, nom, prenom, telephone, date_naissance, sexe, distance, categorie, urgence_nom, urgence_tel, consentement, montant, statut, paiement_avant)
values ('ODY-38Q001', 'Conc', 'Q1', '+237690038801', date '1991-01-01', 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', now() + interval '48 hours'),
       ('ODY-38Q002', 'Conc', 'Q2', '+237690038802', date '1991-01-02', 'M', '10', 'travailleur', 'U', '+237690000000', true, 5000, 'en_attente', now() + interval '48 hours');
SQL
SORTIES=$(mktemp -d)
for i in 1 2; do
  ( $P -c "begin; set local role anon; select public.declarer_paiement('ODY-38Q00$i', '+23769003880$i', 'mtn', 'QONC-38-$i'); select pg_sleep(0.5); commit;" > "$SORTIES/$i" 2>&1 || true ) &
done
wait
REFUS=$(cat "$SORTIES"/* | grep -c 'Beaucoup de paiements' || true)
TOTAL=$($P -c "select count(*) from public.journal_declarations_paiement where declare_at > now() - interval '1 hour';")
ACCEPTEES=$($P -c "select count(*) from public.inscriptions where reference like 'ODY-38Q%' and statut = 'paiement_declare';")
nettoyer
rm -rf "$SORTIES"
if [[ "$ACCEPTEES" != "1" || "$REFUS" != "1" || "$TOTAL" != "100" ]]; then
  echo "ÉCHEC : coupe-circuit concurrent (acceptées : $ACCEPTEES, refus : $REFUS, compteur : $TOTAL)"; exit 1
fi
echo 'verifier_038_concurrence : OK (2 déclarations simultanées à 99/100, une seule acceptée)'
