#!/usr/bin/env bash
# Applique toutes les migrations deux fois sur une base PostgreSQL vide
# (la seconde fois vérifie qu'elles peuvent être relancées sans erreur).
# Variables attendues : PGHOST, PGPORT, PGUSER, PGPASSWORD (facultatif), PGDATABASE.
set -euo pipefail
cd "$(dirname "$0")/.."
psql -v ON_ERROR_STOP=1 -q -f tests/mock_supabase.sql
for passe in 1 2; do
  for f in supabase/migrations/*.sql; do
    echo "passe $passe : $f"
    psql -v ON_ERROR_STOP=1 -q -f "$f" > /dev/null
  done
done
psql -tAc "select public.etat_public()"
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_002.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_003.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_004.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_005.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_006.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_009.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_010.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_011.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_012.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_013.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_014.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_015.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_016.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_020.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_021.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_023.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_025.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_026.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_027.sql
tests/verifier_027_concurrence.sh
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_028.sql
tests/verifier_028_concurrence.sh
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_029.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_030.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_031.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_032.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_033.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_034.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_035.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_036.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_037.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_038.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_039.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_040.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_041.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_042.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_043.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_044.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_045.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_046.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_047.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_048.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_049.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_050.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_051.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_052.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_053.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_054.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_055.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_056.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_057.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_058.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_059.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_060.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_061.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_062.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_063.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_suppression_evenement.sql
if [ "${ODC_BASE_DE_TEST:-}" = "oui" ]; then
  tests/verifier_concurrence.sh
  tests/verifier_038_concurrence.sh
  tests/verifier_039_concurrence.sh
  tests/verifier_041_concurrence.sh
  tests/verifier_047_concurrence.sh
else
  echo "Test de concurrence ignoré : il ne tourne que sur une base de test (ODC_BASE_DE_TEST=oui)."
fi
echo "Migrations : OK"
