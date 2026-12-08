// YA-FE Connect · fonction serveur « billetterie »
// Encaisse les pass par Mobile Money (MTN, Orange) via CamPay, puis émet les billets QR.
//
// Secrets à définir (Supabase > Edge Functions > Secrets) — jamais dans l'appli :
//   CAMPAY_USERNAME, CAMPAY_PASSWORD   identifiants « App » du compte CamPay de l'ORGANISATEUR
//   CAMPAY_BASE                        https://demo.campay.net/api (tests) ou https://campay.net/api (réel)
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.
//
// Actions (POST JSON) :
//   { action: "commander", telephone, lignes: [{ type: "pass_jour", jour: "2026-12-20", qte: 2 }, { type: "bracelet", qte: 1 }] }
//      -> { commande_id, total, ussd_code }   le client confirme avec son code PIN sur son téléphone
//   { action: "statut", commande_id }
//      -> { statut: "en_attente" | "payee" | "echouee", billets: [...] }

import { createClient } from "npm:@supabase/supabase-js@2";

// Tarifs et frais de service (convention, annexe C). Les prix affichés dans l'appli ne font pas foi :
// seuls ceux-ci sont facturés.
const TARIFS: Record<string, { prix: number; frais: number }> = {
  pass_jour: { prix: 500, frais: 50 },
  bracelet: { prix: 2000, frais: 100 },
};
const DEBUT = "2026-12-18", FIN = "2027-01-03";
const MAX_BILLETS = 20;

const ORIGINES = (Deno.env.get("ORIGINES_AUTORISEES") ?? "https://yafe.odyssee-env.com").split(",");
function cors(origine: string | null) {
  const ok = origine && ORIGINES.includes(origine) ? origine : ORIGINES[0];
  return { "Access-Control-Allow-Origin": ok, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
}
const json = (corps: unknown, statut: number, h: Record<string, string>) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...h, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CAMPAY = (Deno.env.get("CAMPAY_BASE") ?? "https://demo.campay.net/api").replace(/\/$/, "");

async function jetonCampay(): Promise<string> {
  const r = await fetch(`${CAMPAY}/token/`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: Deno.env.get("CAMPAY_USERNAME"), password: Deno.env.get("CAMPAY_PASSWORD") }),
  });
  if (!r.ok) throw new Error("campay_token");
  return (await r.json()).token;
}

function aujourdhuiYaounde(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Douala" }).format(new Date());
}
function telephoneNormalise(t: unknown): string | null {
  const c = String(t ?? "").replace(/\D/g, "").replace(/^00/, "");
  const n = c.length === 9 ? "237" + c : c;
  return /^2376[0-9]{8}$/.test(n) ? n : null;
}
function codeCourt(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const o = crypto.getRandomValues(new Uint8Array(6));
  return "YF-" + Array.from(o, (x) => a[x % a.length]).join("");
}

async function commander(corps: any, h: Record<string, string>) {
  const tel = telephoneNormalise(corps.telephone);
  if (!tel) return json({ erreur: "telephone_invalide" }, 400, h);
  if (!Array.isArray(corps.lignes) || !corps.lignes.length) return json({ erreur: "panier_vide" }, 400, h);
  const auj = aujourdhuiYaounde();
  let montant = 0, frais = 0, nb = 0;
  const lignes = [];
  for (const l of corps.lignes) {
    const t = TARIFS[l?.type]; const qte = Number(l?.qte);
    if (!t || !Number.isInteger(qte) || qte < 1) return json({ erreur: "ligne_invalide" }, 400, h);
    let jour = null;
    if (l.type === "pass_jour") {
      jour = String(l.jour ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour < DEBUT || jour > FIN || jour < auj) return json({ erreur: "jour_invalide" }, 400, h);
    }
    nb += qte; montant += qte * t.prix; frais += qte * t.frais;
    lignes.push({ type: l.type, jour, qte, prix: t.prix, frais: t.frais });
  }
  if (nb > MAX_BILLETS) return json({ erreur: "trop_de_billets" }, 400, h);
  const total = montant + frais;

  const { data: c, error } = await db.from("commandes")
    .insert({ telephone: tel, lignes, montant_billets: montant, frais_service: frais, total }).select("id").single();
  if (error) return json({ erreur: "base" }, 500, h);

  try {
    const jeton = await jetonCampay();
    const r = await fetch(`${CAMPAY}/collect/`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Token ${jeton}` },
      body: JSON.stringify({ amount: String(total), currency: "XAF", from: tel, description: `YA-FE 2026 - ${nb} billet(s)`, external_reference: c.id }),
    });
    const p = await r.json();
    if (!r.ok || !p.reference) {
      await db.from("commandes").update({ statut: "echouee" }).eq("id", c.id);
      return json({ erreur: "paiement_refuse", detail: p?.message ?? null }, 402, h);
    }
    await db.from("commandes").update({ reference: p.reference, operateur: p.operator ?? null }).eq("id", c.id);
    return json({ commande_id: c.id, total, ussd_code: p.ussd_code ?? null }, 200, h);
  } catch (_e) {
    await db.from("commandes").update({ statut: "echouee" }).eq("id", c.id);
    return json({ erreur: "operateur_injoignable" }, 502, h);
  }
}

async function emettreBillets(commandeId: string, lignes: any[]) {
  const { count } = await db.from("billets").select("id", { count: "exact", head: true }).eq("commande_id", commandeId);
  if (count && count > 0) return; // déjà émis (idempotent)
  const billets = [];
  for (const l of lignes) for (let i = 0; i < l.qte; i++) billets.push({ commande_id: commandeId, type: l.type, jour: l.jour, code: codeCourt() });
  await db.from("billets").insert(billets);
}

async function statut(corps: any, h: Record<string, string>) {
  const id = String(corps.commande_id ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ erreur: "commande_invalide" }, 400, h);
  const { data: c } = await db.from("commandes").select("*").eq("id", id).single();
  if (!c) return json({ erreur: "commande_inconnue" }, 404, h);

  if (c.statut === "en_attente" && c.reference) {
    try {
      const jeton = await jetonCampay();
      const r = await fetch(`${CAMPAY}/transaction/${encodeURIComponent(c.reference)}/`, { headers: { Authorization: `Token ${jeton}` } });
      const t = await r.json();
      if (t.status === "SUCCESSFUL" && Number(t.amount) === c.total) {
        // Mise à jour conditionnelle : un seul appel émet les billets
        const { data: maj } = await db.from("commandes").update({ statut: "payee", payee_le: new Date().toISOString(), operateur: t.operator ?? c.operateur })
          .eq("id", id).eq("statut", "en_attente").select("id");
        if (maj && maj.length) await emettreBillets(id, c.lignes);
      } else if (t.status === "FAILED") {
        await db.from("commandes").update({ statut: "echouee" }).eq("id", id).eq("statut", "en_attente");
      }
    } catch (_e) { /* on réessaiera au prochain appel */ }
  }
  const { data: res } = await db.rpc("ma_commande", { p_commande: id });
  return json(res, 200, h);
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return json({ erreur: "methode" }, 405, h);
  let corps: any;
  try { corps = await req.json(); } catch { return json({ erreur: "json" }, 400, h); }
  if (corps.action === "commander") return commander(corps, h);
  if (corps.action === "statut") return statut(corps, h);
  return json({ erreur: "action_inconnue" }, 400, h);
});
