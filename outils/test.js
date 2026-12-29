// node outils/test.js : vérifie le graphe et les règles.
const fs = require('fs'), path = require('path'), ok = require('assert');
const R = path.join(__dirname, '..');
const d = new Function(fs.readFileSync(path.join(R, 'graphe.js'), 'utf8') + ';return GRAPHE')();
const { Graphe, Regles } = require(path.join(R, 'moteur.js'));
const G = new Graphe(d), N = G.mots.length;
ok(N > 4000); ok.strictEqual(G.v.length, N * G.dim); ok.strictEqual(G.index.size, N);
for (const s of Object.values(G.sens)) { ok(s.length > 1); s.forEach(([, l]) => l.forEach(i => ok(G.mots[i]))); }
for (let k = 0; k < 20000; k++) {
  const a = Math.random() * N | 0, b = Math.random() * N | 0, p = G.proximite(a, b);
  ok(p >= 0 && p <= 100 && p === G.proximite(b, a));
}
for (const rarete of [15, 60, 100]) for (const polysemie of [0, 100]) for (const concret of [true, false]) for (let proximite = 10; proximite <= 90; proximite += 5) {
  let hors = 0;
  for (let k = 0; k < 60; k++) {
    const o = { proximite, polysemie, rarete, crus: false, concret }, exclus = new Set([k, k + 1]), t = G.tirer(o, exclus);
    ok(t && t.a !== t.b && !G.memeFamille(t.a, t.b));
    for (const i of [t.a, t.b]) ok(G.permis(i, o) && !exclus.has(i));
    ok.strictEqual(t.p, G.proximite(t.a, t.b));
    if (polysemie) { ok(t.pivot === t.a || t.pivot === t.b); ok(G.sens[t.pivot][t.sens][1].includes(t.pivot === t.a ? t.b : t.a)); }
    if (t.ecart > 5) hors++;
  }
  if (hors > 6) console.log('proximité souvent hors cible', { rarete, polysemie, concret, proximite, hors: hors + '/60' });
}
const fins = {};
for (let k = 0; k < 20000; k++) {
  const n = 3 + k % 10, m = Regles.maxInfiltres(n), nb = Math.random() * (m + 1) | 0, ni = Math.max(nb ? 0 : 1, Math.random() * (m - nb + 1) | 0);
  const j = Regles.distribuer([...Array(n)].map((_, i) => 'J' + i), ni, nb, { a: 1, b: 2 });
  ok.strictEqual(j.filter(x => x.role === 'imposteur').length, ni); ok.strictEqual(j.filter(x => x.role === 'blanc').length, nb);
  ok.strictEqual(Regles.gagnant(j), null);
  let g, tour = 0;
  while (!(g = Regles.gagnant(j))) {
    const o = Regles.ordre(j, ++tour), v = j.filter(x => x.vivant).length;
    ok.strictEqual(new Set(o).size, v); if (tour === 1) ok(j[o[0]].role !== 'blanc');
    j[o[Math.random() * v | 0]].vivant = false; ok(tour < n);
  }
  fins[g] = (fins[g] || 0) + 1;
}
ok.deepStrictEqual(Regles.depouiller([1, 2, 2]), [2]); ok.deepStrictEqual(Regles.depouiller([1, 2]), [1, 2]);
console.log('OK', N, 'mots', fins);
