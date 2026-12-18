// Phrase du visuel selon le type d'événement et le genre choisi (js/cadre.js) : jamais « (E) ».
'use strict';
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'cadre.js'), 'utf8');
const code = src.slice(src.indexOf('  const PHRASES = {'), src.indexOf('  function hexRgb('));
const { phrase, genree } = new Function(code + '; return { phrase, genree };')();
let ko = 0;
const verif = (t, g, att) => { const r = phrase(t, g); if (r !== att) { ko++; console.log(`ÉCHEC ${t}/${g} : ${r} au lieu de ${att}`); } };
for (const t of ['soiree', 'forum', 'conference', 'webinaire', 'autre', 'inconnu']) {
  verif(t, 'm', 'JE SUIS INVITÉ !'); verif(t, 'f', 'JE SUIS INVITÉE !'); verif(t, undefined, 'JE SUIS INVITÉ !');
  if (!genree(t)) { ko++; console.log(`ÉCHEC : ${t} devrait proposer le choix invité / invitée`); }
}
for (const [t, p] of [['course', 'JE COURS !'], ['hackathon', 'JE PARTICIPE !'], ['atelier', 'JE PARTICIPE !'], ['collecte', "J'AGIS !"], ['reboisement', "J'AGIS !"], ['recyclage', "J'AGIS !"], ['sensibilisation', "J'AGIS !"]]) {
  verif(t, 'f', p); verif(t, 'm', p);
  if (genree(t)) { ko++; console.log(`ÉCHEC : ${t} ne dépend pas du genre`); }
}
if (/\(E\)/.test(src)) { ko++; console.log('ÉCHEC : écriture « (E) » encore présente dans js/cadre.js'); }
if (ko) process.exit(1);
console.log('Phrases du visuel : conformes (invité / invitée)');
