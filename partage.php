<?php
/*
 * Odyssée Event-Connect · aperçu de partage d'un événement (revue 1, n°100)
 *
 * Adresse courte : https://inscription.odyssee-env.com/e/<slug>
 * (réécrite vers partage.php?s=<slug> par .htaccess).
 *
 * WhatsApp, Facebook, X, LinkedIn… lisent les balises Open Graph de cette page
 * (titre, résumé, affiche de l'événement) ; une personne est aussitôt renvoyée
 * vers la page de l'événement dans l'application (#event/<slug>).
 *
 * Données : la liste publique evenements_publics() (la même que l'application),
 * lue avec la clé publique (« publishable ») de js/config.js. Aucune clé secrète.
 * Aucune donnée gardée sur le serveur.
 */

declare(strict_types=1);

const HOTE = 'https://inscription.odyssee-env.com';

function vers_appli(string $ancre): void {
    header('Location: ' . HOTE . '/' . $ancre, true, 302);
    exit;
}

$slug = isset($_GET['s']) ? (string) $_GET['s'] : '';
if (!preg_match('/^[a-z0-9][a-z0-9-]{0,79}$/', $slug)) {
    vers_appli('');
}

function reglages(): ?array {
    $c = @file_get_contents(__DIR__ . '/js/config.js');
    if ($c === false) return null;
    if (!preg_match("/supabaseUrl:\\s*'(https:\\/\\/[a-z0-9]+\\.supabase\\.co)'/", $c, $u)) return null;
    if (!preg_match("/supabaseAnonKey:\\s*'(sb_publishable_[A-Za-z0-9_-]+)'/", $c, $k)) return null;
    return [$u[1], $k[1]];
}

function evenements(?string &$base): ?array {
    // Pas de cache sur disque (dossier temporaire partagé sur un hébergement mutualisé) :
    // une seule lecture de la liste publique par ouverture de lien.
    $r = reglages();
    if ($r === null) return null;
    [$url, $cle] = $r;
    $base = $url;
    $adresse = $url . '/rest/v1/rpc/evenements_publics';
    $entetes = ['apikey: ' . $cle, 'Authorization: Bearer ' . $cle, 'Content-Type: application/json', 'Accept: application/json'];
    $corps = null;
    if (function_exists('curl_init')) {
        $ch = curl_init($adresse);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => '{}', CURLOPT_HTTPHEADER => $entetes,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 5]);
        $corps = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code !== 200) $corps = null;
    } elseif (ini_get('allow_url_fopen')) {
        $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $entetes), 'content' => '{}',
            'timeout' => 5, 'follow_location' => 0, 'ignore_errors' => true]]);
        $corps = @file_get_contents($adresse, false, $ctx);
        $statut = isset($http_response_header[0]) ? (string) $http_response_header[0] : '';
        if (!preg_match('#^HTTP/\S+\s+200\b#', $statut)) $corps = null;
    }
    if (!is_string($corps)) return null;
    $d = json_decode($corps, true);
    if (!is_array($d) || ($d !== [] && !array_key_exists(0, $d))) return null;
    return $d;
}

$ancre = '#event/' . rawurlencode($slug);
$base = null;
$liste = evenements($base);
$ev = null;
if (is_array($liste)) {
    foreach ($liste as $x) {
        if (is_array($x) && isset($x['slug']) && $x['slug'] === $slug) { $ev = $x; break; }
    }
}
if ($ev === null) vers_appli($ancre);

function h(?string $t): string { return htmlspecialchars((string) $t, ENT_QUOTES | ENT_HTML5, 'UTF-8'); }
function court(string $t, int $n): string {
    $t = trim(preg_replace('/\s+/u', ' ', $t) ?? '');
    if (!function_exists('mb_strlen')) {
        // Sans mbstring : coupe sur un caractère complet grâce à preg_split en mode UTF-8.
        $c = preg_split('//u', $t, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        return count($c) > $n ? rtrim(implode('', array_slice($c, 0, $n - 1))) . '…' : $t;
    }
    return mb_strlen($t, 'UTF-8') > $n ? rtrim(mb_substr($t, 0, $n - 1, 'UTF-8')) . '…' : $t;
}

$titre = court((string) ($ev['titre'] ?? 'Événement'), 90);
$mois = ['', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
$quand = '';
if (!empty($ev['date_texte'])) {
    $quand = (string) $ev['date_texte'];
} elseif (!empty($ev['date_debut']) && preg_match('/^(\d{4})-(\d{2})-(\d{2})/', (string) $ev['date_debut'], $m)) {
    $quand = ((int) $m[3]) . ' ' . $mois[(int) $m[2]] . ' ' . $m[1];
    if (!empty($ev['heure_debut']) && preg_match('/^(\d{1,2}):(\d{2})/', (string) $ev['heure_debut'], $hm)) {
        $quand .= ' à ' . ((int) $hm[1]) . ' h' . ($hm[2] !== '00' ? ' ' . $hm[2] : '');
    }
}
$lieu = trim(implode(', ', array_filter([(string) ($ev['lieu'] ?? ''),
    (!empty($ev['ville']) && stripos((string) ($ev['lieu'] ?? ''), (string) $ev['ville']) === false) ? (string) $ev['ville'] : ''])));
$resume = court((string) ($ev['resume'] ?? ''), 160);
$desc = court(implode(' · ', array_filter([$quand, $lieu, $resume])), 200);
if ($desc === '') $desc = 'Inscription et billet QR sur Odyssée Event-Connect.';

$image = HOTE . '/images/partage-app.jpg';
$img = (string) ($ev['image'] ?? '');
// Images de l'application ou du stockage de la base seulement (pas de domaine quelconque).
if (preg_match('#^' . preg_quote(HOTE, '#') . '/images/[A-Za-z0-9/_.%-]+$#', $img) && strpos($img, '..') === false) $image = $img;
elseif (is_string($base) && preg_match('#^' . preg_quote($base, '#') . '/storage/v1/object/public/[A-Za-z0-9/_.%-]+$#', $img) && strpos($img, '..') === false) $image = $img;
elseif (preg_match('#^images/[A-Za-z0-9/_.-]+$#', $img) && strpos($img, '..') === false) $image = HOTE . '/' . $img;

$adresse = HOTE . '/e/' . rawurlencode($slug);
$appli = HOTE . '/' . $ancre;

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: public, max-age=300');
header('X-Robots-Tag: noindex');
?><!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= h($titre) ?> · Odyssée Event-Connect</title>
<meta name="description" content="<?= h($desc) ?>">
<link rel="canonical" href="<?= h($appli) ?>">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Odyssée Event-Connect">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="<?= h($titre) ?>">
<meta property="og:description" content="<?= h($desc) ?>">
<meta property="og:url" content="<?= h($adresse) ?>">
<meta property="og:image" content="<?= h($image) ?>">
<meta property="og:image:alt" content="<?= h($titre) ?>">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="<?= h($titre) ?>">
<meta name="twitter:description" content="<?= h($desc) ?>">
<meta name="twitter:image" content="<?= h($image) ?>">
<meta http-equiv="refresh" content="0;url=<?= h($appli) ?>">
<link rel="icon" href="/icons/icon-192.png">
<style>body{font-family:system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f4f6f3;color:#13241a;text-align:center}a{color:#0b5a2e;font-weight:600}</style>
</head>
<body>
<main>
<p><b><?= h($titre) ?></b><?= $quand !== '' ? '<br>' . h($quand) : '' ?></p>
<p><a href="<?= h($appli) ?>">Ouvrir l'événement dans Odyssée Event-Connect</a></p>
</main>
</body>
</html>
