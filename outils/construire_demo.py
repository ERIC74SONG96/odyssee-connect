"""Construit une démo YA-FE autonome (un seul fichier HTML, aucune ressource externe)."""
import base64, pathlib, re
R = pathlib.Path('' + str(pathlib.Path(__file__).resolve().parent.parent) + '')
def b64(p, mime): return f'data:{mime};base64,' + base64.b64encode((R / p).read_bytes()).decode()
polices = (R / 'css/polices.css').read_text()
polices = re.sub(r'url\((polices/[^)]+\.woff2)\)', lambda m: 'url(' + b64('css/' + m.group(1), 'font/woff2') + ')', polices)
css = polices + '\n' + (R / 'css/app.css').read_text() + '\n' + (R / 'css/demo.css').read_text()
leaflet_css = (R / 'js/vendor/leaflet/leaflet.css').read_text()
fichiers = {f'images/{n}.webp': b64(f'images/{n}.webp', 'image/webp') for n in ['hero-clair', 'hero-sombre', 'logo-clair', 'logo-sombre']}
import json
tabs = re.search(r'<nav class="tabs".*?</nav>', (R / 'index.html').read_text(), re.S).group(0)
def js(p): return (R / p).read_text().replace('</script', '<\\/script')
html = f'''<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>YA-FE Connect · démonstration</title>
<style>{css}</style><style data-leaflet>{leaflet_css}</style>
<style>body{{margin:0;padding:16px 0}}</style>
</head><body>
<div class="demo-tel" id="yafe-tel"><div class="app"><main id="vue" tabindex="-1"></main>
{tabs}
</div></div>
<p class="demo-legende">Démonstration · proposition de L'Odyssée de l'environnement, soumise à l'accord de YA-FE · paiements simulés</p>
<script>window.YAFE_HOTE=document.getElementById('yafe-tel');window.YAFE_FICHIERS={json.dumps(fichiers)};try{{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'sombre':'clair'}}catch(e){{document.documentElement.dataset.theme='clair'}}</script>
<script>{js('js/config.js')}</script>
<script>YAFE_CONFIG.supabaseUrl='';YAFE_CONFIG.langue='fr';YAFE_CONFIG.billetterie.mode='demo';</script>
<script>{js('js/vendor/leaflet/leaflet.js')}</script>
<script>{js('js/vendor/qrcode.min.js')}</script>
<script>{js('js/donnees.js')}</script>
<script>{js('js/app.js')}</script>
</body></html>'''
out = R / 'Demo_YA-FE_Connect.html'; out.write_text(html)
print(out, round(out.stat().st_size / 1024), 'Ko')
