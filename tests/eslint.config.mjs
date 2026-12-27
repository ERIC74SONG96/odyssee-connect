// Contrôle « variable non définie » sur les fichiers de l'application (js/*.js), lancé par la CI.
// Ajouté le 27/12/2026 avec le découpage d'app.js : une fonction déplacée dans un module mais encore
// utilisée ailleurs (sans être exportée) doit faire échouer la vérification, pas l'application.
import { createRequire } from "module";
// « globals » est installé hors du dépôt par la CI (ESLINT_MODULES = dossier de son package.json).
const require = createRequire(process.env.ESLINT_MODULES ? process.env.ESLINT_MODULES + "/package.json" : import.meta.url);
const globals = require("globals");
export default [
  { ignores: ["js/vendor/**"] },
  {
    files: ["js/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022, sourceType: "script",
      globals: { ...globals.browser, L: "readonly", QRCode: "readonly", supabase: "readonly", jsQR: "readonly", BarcodeDetector: "readonly" }
    },
    rules: { "no-undef": "error" }
  }
];
