#!/usr/bin/env bash
# Applique le schéma deux fois sur une base PostgreSQL vide (relançable), puis vérifie les règles d'accès.
set -euo pipefail
cd "$(dirname "$0")/.."
psql -v ON_ERROR_STOP=1 -q -f tests/mock_supabase.sql
for passe in 1 2; do
  for f in supabase/migrations/*.sql; do echo "passe $passe : $f"; psql -v ON_ERROR_STOP=1 -q -f "$f" > /dev/null; done
done
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_001.sql
psql -v ON_ERROR_STOP=1 -q -f tests/verifier_002.sql
echo "Schéma : OK"
