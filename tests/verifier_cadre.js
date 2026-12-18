// Phrase du visuel selon le type d'événement (js/cadre.js) : « JE SUIS INVITÉ(E) ! » par défaut.
'use strict';
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'cadre.js'), 'utf8');
const code = src.slice(src.indexOf('  const PHRASES = {'), src.indexOf('  function hexRgb('));
const phrase = new Function(code + '; return phrase;')();
const attendu = { soiree: 'JE SUIS INVITÉ(E) !', forum: 'JE SUIS INVITÉ(E) !', conference: 'JE SUIS INVITÉ(E) !', webinaire: 'JE SUIS INVITÉ(E) !',
  autre: 'JE SUIS INVITÉ(E) !', inconnu: 'JE SUIS INVITÉ(E) !', course: 'JE COURS !', hackathon: 'JE PARTICIPE !', atelier: 'JE PARTICIPE !',
  collecte: "J'AGIS !", reboisement: "J'AGIS !", recyclage: "J'AGIS !", sensibilisation: "J'AGIS !" };
let ko = 0;
for (const [t, p] of Object.entries(attendu)) if (phrase(t) !== p) { ko++; console.log(`ÉCHEC ${t} : ${phrase(t)} au lieu de ${p}`); }
if (ko) process.exit(1);
console.log('Phrases du visuel : conformes');
