// Vérifie que l'appli calcule la fin des billets exactement comme la base (025 : lendemain du
// dernier jour à 06:00, Europe/Brussels), y compris aux passages à l'heure d'été et d'hiver.
'use strict';
// La même fonction sert à l'appli (masquer le QR) et au mode démonstration (js/data.js).
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'data.js'), 'utf8');
const code = src.slice(src.indexOf('  function finBillets(e)'), src.indexOf('  const finBilletsDemo'));
const finBillets = new Function(code + '; return finBillets;')();
const cas = [ // valeurs calculées par PostgreSQL : ((d + 1)::timestamp + '6 hours') at time zone 'Europe/Brussels'
  ['2026-12-24', '2026-12-25T05:00:00.000Z'], ['2027-08-21', '2027-08-22T04:00:00.000Z'],
  ['2027-03-27', '2027-03-28T04:00:00.000Z'], ['2027-03-26', '2027-03-27T05:00:00.000Z'],
  ['2027-10-30', '2027-10-31T05:00:00.000Z'], ['2027-10-29', '2027-10-30T04:00:00.000Z']];
let ko = 0;
for (const [d, att] of cas) {
  const r = new Date(finBillets({ date_debut: d })).toISOString();
  if (r !== att) { ko++; console.log(`ÉCHEC ${d} : ${r} au lieu de ${att}`); }
}
if (finBillets({ date_debut: '2027-01-10', date_fin: '2027-01-12' }) !== Date.parse('2027-01-13T05:00:00Z')) { ko++; console.log('ÉCHEC : date_fin ignorée'); }
if (finBillets({}) !== null) { ko++; console.log('ÉCHEC : un événement sans date expire'); }
if (finBillets({ fin_billets: '2027-01-01T20:00:00Z', date_debut: '2026-12-24' }) !== Date.parse('2027-01-01T20:00:00Z')) { ko++; console.log('ÉCHEC : fin_billets ignorée'); }
if (ko) process.exit(1);
console.log('Fin des billets : identique à la base (hiver, été, changements d\'heure)');
