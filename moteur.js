'use strict';
// Graphe de mots et règles du jeu, sans affichage (utilisable aussi sous Node pour les tests).
class Graphe {
  constructor(d) {
    this.mots = d.mots; this.rarete = d.rarete; this.sens = d.sens; this.dim = d.dim;
    this.crus = new Set(d.crus); this.abstraits = new Set(d.abstraits);
    this.index = new Map(d.mots.map((m, i) => [m, i]));
    const o = atob(d.vecteurs);
    this.v = new Int8Array(o.length);
    for (let i = 0; i < o.length; i++) this.v[i] = o.charCodeAt(i);
    this.norme = d.mots.map((_, i) => Math.sqrt(this.produit(i, i)));
    this.lien = d.mots.map(() => new Map());
    d.aretes.forEach((l, i) => {
      for (let k = 0; k < l.length; k += 2) {
        this.lien[i].set(i + l[k], l[k + 1]); this.lien[i + l[k]].set(i, l[k + 1]);
      }
    });
    this.polysemes = Object.keys(d.sens).map(Number);
  }
  produit(a, b) {
    let s = 0; const n = this.dim, v = this.v;
    for (let i = a * n, j = b * n, f = i + n; i < f;) s += v[i++] * v[j++];
    return s;
  }
  // Poids de l'arête entre deux mots quelconques, de 0 (sans rapport) à 100 (quasi synonymes).
  proximite(a, b) {
    const cos = this.produit(a, b) / (this.norme[a] * this.norme[b]);
    const usage = Math.min(1, Math.max(0, (cos - .02) / .8));
    const humain = (this.lien[a].get(b) || 0) / 99;
    return Math.round(100 * (1 - (1 - usage) * (1 - .6 * humain)));
  }
  voisins(a, n, ok = () => true) {
    const r = [];
    for (let b = 0; b < this.mots.length; b++) if (b !== a && ok(b)) r.push([b, this.proximite(a, b)]);
    return r.sort((x, y) => y[1] - x[1]).slice(0, n);
  }
  // « boulanger / boulangerie » : même famille, paire sans intérêt.
  memeFamille(a, b) {
    const [x, y] = [normaliser(this.mots[a]), normaliser(this.mots[b])];
    let k = 0; while (k < x.length && x[k] === y[k]) k++;
    if (k >= 4 && k >= .6 * Math.min(x.length, y.length)) return true;
    const mx = x.split(/[ '-]/), my = y.split(/[ '-]/);
    return mx.some(m => m.length > 3 && my.includes(m)) || (Math.min(x.length, y.length) > 3 && (x.endsWith(y) || y.endsWith(x)));
  }
  permis(i, o) {
    return this.rarete[i] <= o.rarete && (o.crus || !this.crus.has(i)) && (!o.concret || !this.abstraits.has(i));
  }
  // o : {proximite, polysemie, rarete, crus, concret}, exclus : Set d'indices, interdites : Set de « a|b »
  tirer(o, exclus = new Set(), interdites = new Set(), alea = Math.random) {
    const permis = i => this.permis(i, o) && !exclus.has(i);
    const choix = l => l[Math.floor(alea() * l.length)];
    const poly = alea() * 100 < o.polysemie;
    const base = (poly ? this.polysemes : this.mots.map((_, i) => i)).filter(permis);
    let mieux = null;
    for (let essai = 0; essai < 250 && base.length; essai++) {
      const a = choix(base);
      let s = -1, cand;
      if (poly) {
        s = Math.floor(alea() * this.sens[a].length);
        cand = this.sens[a][s][1];
      } else {
        // Au-delà du hasard complet, on préfère les liens que des humains ont réellement faits.
        cand = o.proximite >= 25 && alea() < .8 ? [...this.lien[a].keys()] : Array.from({ length: 400 }, () => Math.floor(alea() * this.mots.length));
      }
      cand = cand.filter(b => b !== a && permis(b) && !this.memeFamille(a, b) && !interdites.has(Graphe.cle(a, b)));
      const notes = cand.map(b => [b, this.proximite(a, b)]);
      const dans = notes.filter(([, p]) => Math.abs(p - o.proximite) <= 5);
      const [b, p] = dans.length ? choix(dans) : notes.sort((x, y) => Math.abs(x[1] - o.proximite) - Math.abs(y[1] - o.proximite))[0] || [];
      if (b === undefined) continue;
      const ecart = Math.abs(p - o.proximite);
      if (!mieux || ecart < mieux.ecart) mieux = { a, b, p, ecart, pivot: poly ? a : -1, sens: s };
      if (ecart <= 5) break;
    }
    if (mieux && alea() < .5) [mieux.a, mieux.b] = [mieux.b, mieux.a];
    return mieux; // a : mot des civils, b : mot des imposteurs
  }
  static cle(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
}

const normaliser = s => s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
function melanger(l, alea = Math.random) {
  l = [...l];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

const Regles = {
  maxInfiltres: n => Math.max(1, Math.floor((n - 1) / 2)),
  distribuer(noms, nImp, nBlancs, paire, alea = Math.random) {
    const roles = melanger([...Array(nImp).fill('imposteur'), ...Array(nBlancs).fill('blanc'),
      ...Array(noms.length - nImp - nBlancs).fill('civil')], alea);
    return noms.map((nom, i) => ({ nom, role: roles[i], vivant: true,
      mot: roles[i] === 'civil' ? paire.a : roles[i] === 'imposteur' ? paire.b : null }));
  },
  // Ordre de parole : départ au hasard, mais jamais par Mister White au premier tour.
  ordre(joueurs, tour, alea = Math.random) {
    const v = joueurs.map((_, i) => i).filter(i => joueurs[i].vivant);
    const dep = v.filter(i => tour > 1 || joueurs[i].role !== 'blanc');
    const k = v.indexOf(dep[Math.floor(alea() * dep.length)]);
    return [...v.slice(k), ...v.slice(0, k)];
  },
  // votes : liste d'indices de joueurs désignés → [indices en tête]
  depouiller(votes) {
    const c = {}; votes.forEach(v => c[v] = (c[v] || 0) + 1);
    const m = Math.max(0, ...Object.values(c));
    return Object.keys(c).filter(k => c[k] === m).map(Number);
  },
  gagnant(joueurs) {
    const v = joueurs.filter(j => j.vivant), inf = v.filter(j => j.role !== 'civil').length;
    return inf === 0 ? 'civils' : inf >= v.length - inf ? 'infiltres' : null;
  },
  points: { civil: 2, imposteur: 5, blanc: 6 },
  gains(joueurs, gagnant) {
    return joueurs.map(j => gagnant === 'civils' ? (j.role === 'civil' ? 2 : 0)
      : gagnant === 'blanc' ? (j.role === 'blanc' ? 6 : 0)
      : j.role === 'civil' ? 0 : Regles.points[j.role]);
  },
};
if (typeof module !== 'undefined') module.exports = { Graphe, Regles, normaliser, melanger };
