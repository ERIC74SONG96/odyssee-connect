#!/usr/bin/env bash
# Concurrence (047) : 6 envois SIMULTANÉS de billets différents vers la même adresse.
# Les verrous transactionnels sérialisent les décisions : jamais plus de 3 envois acceptés.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -qtA"
EV='00000000-0000-0000-0000-000000470c01'
$P <<SQL
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription)
  values ('$EV', 'evenement', 'autre', 'Concurrence 47', true, 'conc-47', current_date, 'participation') on conflict do nothing;
insert into public.participations (evenement_id, reference, prenom, nom, telephone, email, personnes, statut, jeton_hash)
  select '$EV', 'PAR-47C' || g, 'C', 'D', '+3247047200' || g, 'meme47@exemple.be', 1, 'inscrit', public._empreinte(repeat(g::text, 64))
  from generate_series(1, 6) g;
delete from public.billets_email_envois;
SQL
for g in 1 2 3 4 5 6; do
  ( $P -c "begin; select public._billet_pour_email('PAR-47C$g', repeat('$g', 64)) ->> 'ok'; select pg_sleep(0.5); commit;" >/tmp/c47_$g.txt 2>&1 || true ) &
done
wait
OK=$(cat /tmp/c47_*.txt | grep -c '^true$' || true)
N=$($P -c "select count(*) from public.billets_email_envois where email_hash = public._empreinte('mail:meme47@exemple.be');")
$P -c "delete from public.evenements where id = '$EV'; delete from public.billets_email_envois;"
rm -f /tmp/c47_*.txt
if [[ "$OK" != "3" || "$N" != "3" ]]; then echo "ÉCHEC : envois simultanés vers une même adresse (acceptés : $OK, journal : $N)"; exit 1; fi
echo 'verifier_047_concurrence : OK (6 envois simultanés vers une même adresse : 3 acceptés)'
