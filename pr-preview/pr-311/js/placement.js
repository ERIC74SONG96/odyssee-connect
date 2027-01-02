/* Table d'un invité au moment du scan : la lire dans le plan de salle, ou lui en donner une.
 * Rien ici ne peut empêcher une entrée : l'écran d'accueil s'en sert après la réponse du billet. */
(function () {
  'use strict';
  const tables = (plan) => Object.entries((plan && plan.objets) || {}).filter(([, o]) => o && o.k === 'table')
    .map(([id, o]) => ({ id, nom: String(o.nom || 'Table').slice(0, 30), n: Math.max(0, Math.min(60, Math.round(Number(o.n)) || 0)), reservee: !!(o.v || o.vip), o: Number(o.o) || 0 })).sort((a, b) => a.o - b.o);

  /* Places d'une inscription : tables avec leurs chaises, et personnes encore sans place. */
  function places(plan, ref, nb) {
    const ts = new Map(tables(plan).map((t) => [t.id, t])), par = new Map(), manque = [];
    for (let i = 0; i < Math.max(1, nb || 1); i++) {
      const id = ref + '/' + i, v = plan && plan.places && plan.places[id], t = Array.isArray(v) && ts.get(v[0]);
      if (!t || !(v[1] >= 0 && v[1] < t.n)) { manque.push(id); continue; }
      if (!par.has(t.id)) par.set(t.id, { nom: t.nom, id: t.id, chaises: [] }); par.get(t.id).chaises.push(v[1] + 1);
    }
    return { tables: [...par.values()].map((t) => ({ ...t, chaises: t.chaises.sort((a, b) => a - b) })), manque };
  }
  function libres(plan) {   // tables avec leurs chaises libres
    const pris = new Map(); for (const v of Object.values((plan && plan.places) || {})) if (Array.isArray(v)) { if (!pris.has(v[0])) pris.set(v[0], new Set()); pris.get(v[0]).add(v[1]); }
    return tables(plan).map((t) => ({ ...t, chaises: Array.from({ length: t.n }, (_, i) => i).filter((i) => !(pris.get(t.id) && pris.get(t.id).has(i))) }));
  }
  const refus = (t) => Object.assign(new Error(t), { utilisateur: true });

  /* Chaises choisies pour les personnes sans place. idTable vide : au hasard, le groupe ensemble si une table le permet,
   * avec sa famille déjà assise en priorité, et jamais à une table réservée ou VIP. */
  function choisir(plan, ref, nb, idTable, hasard = Math.random) {
    const p = places(plan, ref, nb), m = p.manque, l = libres(plan); if (!m.length) return {};
    if (idTable) {
      const t = l.find((x) => x.id === idTable); if (!t) throw refus('Cette table n\'existe plus. Choisissez-en une autre.');
      if (t.chaises.length < m.length) throw refus(`${t.nom} n'a plus que ${t.chaises.length} place${t.chaises.length > 1 ? 's' : ''} libre${t.chaises.length > 1 ? 's' : ''}. Choisissez une autre table.`);
      return Object.fromEntries(m.map((id, i) => [id, [t.id, t.chaises[i]]]));
    }
    const ok = l.filter((t) => !t.reservee && t.chaises.length), assez = ok.filter((t) => t.chaises.length >= m.length), avec = assez.filter((t) => p.tables.some((x) => x.id === t.id)), g = avec.length ? avec : assez;
    if (g.length) { const t = g[Math.min(g.length - 1, Math.floor(hasard() * g.length))]; return Object.fromEntries(m.map((id, i) => [id, [t.id, t.chaises[i]]])); }
    const total = ok.reduce((n, t) => n + t.chaises.length, 0); if (total < m.length) throw refus(total ? `Il ne reste que ${total} place${total > 1 ? 's' : ''} libre${total > 1 ? 's' : ''} pour ${m.length} personnes.` : 'Il n\'y a plus de place libre.');
    const file = ok.sort((a, b) => b.chaises.length - a.chaises.length).flatMap((t) => t.chaises.map((c) => [t.id, c])); return Object.fromEntries(m.map((id, i) => [id, file[i]]));
  }
  /* Enregistre en repartant du dernier plan : si un autre appareil l'a changé entre-temps, on relit et on recommence. */
  async function placer(D, ev, ref, nb, idTable) {
    for (let essai = 0; essai < 6; essai++) {
      const r = await D.planSalle(ev), neuf = choisir(r.plan, ref, nb, idTable); if (!Object.keys(neuf).length) return r.plan;
      const plan = { ...r.plan, places: { ...(r.plan.places || {}), ...neuf } }, e = await D.enregistrerPlanSalle(ev, plan, r.version); if (!e.conflit) return plan;
      await new Promise((ok) => setTimeout(ok, 150 + Math.random() * 350));
    }
    throw refus('Le plan change en ce moment. Réessayez.');
  }
  const api = { tables, places, libres, choisir, placer };
  (typeof window === 'undefined' ? globalThis : window).ODC_PLACEMENT = api;
})();
