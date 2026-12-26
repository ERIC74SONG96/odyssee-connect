// Edge Function : envoie un billet par e-mail (lien du billet + QR code d'entrée en image).
//
// Entrée (POST, JSON) : { reference, jeton }
// Sortie (toujours HTTP 200) : { ok: true } ou { ok: false, raison }
//
// Règles :
//  - la preuve du billet (référence + jeton) est vérifiée par la base (_billet_pour_email, 047),
//    qui fournit aussi l'adresse : elle vient de l'inscription, jamais de l'appelant ;
//  - limites anti-spam en base (60 s entre envois, 5 par billet, 3 billets par adresse en 24 h,
//    10 envois par heure et par IP fiable (cf-connecting-ip), 500 par jour au total), décisions sérialisées par verrous ;
//  - envoi par l'API Resend (secret RESEND_API_KEY), expéditeur fixé ici (secret BILLET_FROM possible) ;
//  - le jeton n'est ni journalisé ni renvoyé ; seul le lien envoyé à la personne le contient.

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import QRCode from 'npm:qrcode@1.5.4';

const CORS = {
  // Audit S9 : seul le site qui appelle cette fonction est autorisé (plus « * »).
  'Access-Control-Allow-Origin': Deno.env.get('ORIGINE_AUTORISEE') || 'https://inscription.odyssee-env.com',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
const APP_URL = (Deno.env.get('APP_URL') || 'https://inscription.odyssee-env.com/').replace(/\/?$/, '/');
const FROM = Deno.env.get('BILLET_FROM') || 'Odyssée Event-Connect <contact@odyssee-env.org>';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, raison: 'methode' });
  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, raison: 'invalide' }); }
  const reference = String(body?.reference ?? '').trim().toUpperCase();
  const jeton = String(body?.jeton ?? '');
  if (!/^PAR-[A-Z0-9]{4,12}$/.test(reference) || !/^[0-9a-f]{64}$/.test(jeton)) return json({ ok: false, raison: 'invalide' });

  const cle = Deno.env.get('RESEND_API_KEY');
  if (!cle) return json({ ok: false, raison: 'non_configure' });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  // IP de l'appelant : uniquement cf-connecting-ip, posé par Cloudflare devant Supabase (il remplace
  // toute valeur envoyée par le client). x-forwarded-for n'est PAS utilisé : son premier élément peut
  // être fourni par le client. Sans en-tête fiable, pas de limite par IP (les plafonds par billet,
  // par adresse et global restent). L'IP n'est stockée que sous forme d'empreinte.
  const ipBrute = (req.headers.get('cf-connecting-ip') || '').trim();
  const ip = /^[0-9a-fA-F:.]{3,45}$/.test(ipBrute) ? ipBrute : null;
  const { data: b, error } = await admin.rpc('_billet_pour_email', { p_reference: reference, p_jeton: jeton, p_ip: ip });
  if (error) { console.error('envoyer-billet : base', error.message); return json({ ok: false, raison: 'indisponible' }); }
  if (!b || b.ok !== true) return json({ ok: false, raison: (b && b.raison) || 'invalide' });

  const lien = `${APP_URL}#billet/${encodeURIComponent(b.reference)}/${jeton}`;
  const quand = b.date_texte || b.date_debut || '';
  const ou = [b.lieu, b.ville].filter(Boolean).join(', ');
  const personnes = Number(b.personnes) > 1 ? `${b.personnes} personnes` : '1 personne';

  let qr: string | null = null;
  try { qr = (await QRCode.toBuffer('ODC|B|' + jeton, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' })).toString('base64'); }
  catch (e) { console.error('envoyer-billet : QR', String(e)); }

  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f3f6f1;font-family:Arial,Helvetica,sans-serif;color:#17321f">
  <div style="max-width:520px;margin:0 auto;padding:24px 16px">
    <div style="background:#1f4d2b;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px">
      <div style="font-size:13px;opacity:.85">Odyssée Event-Connect</div>
      <div style="font-size:20px;font-weight:bold;margin-top:4px">Votre billet</div>
    </div>
    <div style="background:#fff;border-radius:0 0 14px 14px;padding:20px">
      <p style="margin:0 0 12px">Bonjour ${esc(b.prenom)},</p>
      <p style="margin:0 0 16px">Votre inscription est confirmée. Présentez ce QR code à l'entrée.</p>
      <div style="border:1px solid #dfe8dc;border-radius:12px;padding:14px 16px;margin-bottom:16px">
        <div style="font-size:18px;font-weight:bold">${esc(b.titre)}</div>
        ${quand ? `<div style="margin-top:6px">${esc(quand)}</div>` : ''}
        ${ou ? `<div style="margin-top:2px">${esc(ou)}</div>` : ''}
        <div style="margin-top:6px;color:#4d6654">Référence ${esc(b.reference)} · ${esc(personnes)}</div>
      </div>
      ${qr ? `<div style="text-align:center;margin:0 0 16px"><img src="cid:billet-qr" width="240" height="240" alt="QR code d'entrée" style="display:inline-block"></div>` : ''}
      <div style="text-align:center;margin:0 0 16px">
        <a href="${esc(lien)}" style="display:inline-block;background:#f2c230;color:#17321f;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:999px">Afficher mon billet</a>
      </div>
      <p style="font-size:13px;color:#4d6654;margin:0">Ce billet vous est personnel : ne le partagez pas. Si un nouveau billet vous est envoyé, seul le plus récent est valable.</p>
      <p style="font-size:13px;color:#4d6654;margin:12px 0 0">Une question : contact@odyssee-env.org</p>
    </div>
  </div></body></html>`;
  const text = `Bonjour ${b.prenom || ''},\n\nVotre inscription est confirmée : ${b.titre}\n${quand}\n${ou}\nRéférence ${b.reference} · ${personnes}\n\nVotre billet (QR code d'entrée) : ${lien}\n\nCe billet vous est personnel. Si un nouveau billet vous est envoyé, seul le plus récent est valable.\nUne question : contact@odyssee-env.org`;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM, to: [b.email], reply_to: 'contact@odyssee-env.org',
      subject: `Votre billet – ${String(b.titre || '').slice(0, 120)}`, html, text,
      attachments: qr ? [{ filename: `billet-${b.reference}.png`, content: qr, content_id: 'billet-qr' }] : undefined,
    }),
  }).catch((e) => { console.error('envoyer-billet : réseau', String(e)); return null; });
  if (!r || !r.ok) {
    console.error('envoyer-billet : Resend', r ? r.status : 'réseau', r ? (await r.text()).slice(0, 300) : '');
    return json({ ok: false, raison: 'envoi' });
  }
  return json({ ok: true });
});
