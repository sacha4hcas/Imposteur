'use strict';
{
const G = new Graphe(GRAPHE), app = document.getElementById('app');
const CLE = 'imposteur-v1';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NIVEAUX = [[15, 'Sans rapport'], [35, 'Lointains'], [50, 'Cousins'], [65, 'Proches'], [80, 'Jumeaux']];
const ROLES = { civil: 'Civil', imposteur: 'Imposteur', blanc: 'Mister White' };
const neuf = () => ({
  ecran: 'accueil', centre: G.index.get('glace') ?? 0,
  o: { joueurs: [], imposteurs: 1, blancs: 0, sait: false, vote: 'gm', chrono: 0, proximite: 65, polysemie: 50, rarete: 60, crus: false, concret: true },
  scores: {}, vus: [], interdites: [],
});
let E = neuf();
try {
  const s = JSON.parse(localStorage.getItem(CLE));
  if (s && s.o) E = { ...E, ...s, o: { ...E.o, ...s.o } };
} catch { /* stockage indisponible : on joue sans mémoire */ }
const sauver = () => { try { localStorage.setItem(CLE, JSON.stringify(E)); } catch { /* idem */ } };
let exemples = [], erreur = '', montre = false;

const masque = `<svg viewBox="0 0 130 70" aria-hidden="true"><path d="M5 14C30 2 50 8 65 18 80 8 100 2 125 14 128 44 108 66 88 60 76 57 72 46 65 46S54 57 42 60C22 66 2 44 5 14Z" fill="#e6215f"/><path d="M5 14C30 2 50 8 65 18 80 8 100 2 125 14c-28-6-46 2-60 14C51 16 33 8 5 14Z" fill="#ff6f9c"/><path d="M22 32c12-10 26-6 32 6-12 8-26 6-32-6Zm86 0c-12-10-26-6-32 6 12 8 26 6 32-6Z" fill="#fff"/></svg>`;
const nomP = p => (NIVEAUX.findLast(([v]) => p >= v - 7) || NIVEAUX[0])[1];
const vivants = () => E.j.map((_, i) => i).filter(i => E.j[i].vivant);

// ---------- Carte des mots ----------
function carteMots() {
  const c = E.centre, W = 520, H = 440;
  const v = G.voisins(c, 10, i => (E.o.crus || !G.crus.has(i)) && G.rarete[i] <= 85 && !G.memeFamille(c, i));
  // un voisin par sens, pour que les différents sens du mot apparaissent
  const libre = i => (E.o.crus || !G.crus.has(i)) && !v.some(x => x[0] === i);
  const plus = (G.sens[c] || []).filter(([, l]) => !v.some(x => l.includes(x[0])))
    .map(([e, l]) => { const k = G.index.get(e); return l.includes(k) && libre(k) ? k : l.find(libre); })
    .filter(x => x !== undefined).slice(0, 4);
  const pts = [...v.slice(0, 10 - plus.length), ...plus.map(i => [i, G.proximite(c, i)])];
  const pos = pts.map(([i, p], k) => {
    // Deux colonnes courbées autour du centre : les étiquettes ne se chevauchent jamais.
    const n = Math.ceil(pts.length / 2), l = k >> 1, u = n > 1 ? l / (n - 1) * 2 - 1 : 0;
    return { i, p, x: W / 2 + (k % 2 ? 1 : -1) * (168 - 58 * u * u), y: H / 2 + u * 190 };
  });
  const noeud = (x, y, t, i, centre) => {
    const l = Math.min(180, t.length * (centre ? 14 : 9.6) + 26), h = centre ? 50 : 36;
    x = Math.max(l / 2 + 2, Math.min(W - l / 2 - 2, x));
    return `<g class="n" data-a="centrer" data-v="${i}"><rect x="${x - l / 2}" y="${y - h / 2}" width="${l}" height="${h}" rx="${h / 2}" fill="${centre ? '#201335' : '#fff'}"/><text x="${x}" y="${y + (centre ? 8 : 6)}" text-anchor="middle" font-size="${centre ? 25 : 17}" font-weight="${centre ? 900 : 500}" fill="${centre ? '#fff' : '#201335'}">${esc(t)}</text></g>`;
  };
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mots reliés à ${esc(G.mots[c])}">
    ${pos.map(q => `<line x1="${W / 2}" y1="${H / 2}" x2="${q.x}" y2="${q.y}" stroke="#201335" stroke-width="${1 + q.p / 14}" opacity="${.25 + q.p / 160}"/>`).join('')}
    ${pos.map(q => { const x = W / 2 + (q.x - W / 2) * .56, y = H / 2 + (q.y - H / 2) * .56; return `<circle cx="${x}" cy="${y}" r="13" fill="#ffcb2e"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#201335">${q.p}</text>`; }).join('')}
    ${pos.map(q => noeud(q.x, q.y, G.mots[q.i], q.i)).join('')}${noeud(W / 2, H / 2, G.mots[c], c, true)}</svg>`;
}

// ---------- Écrans ----------
const reglage = (id, nom, val, max = 100) => `<div class="reg"><label for="${id}">${nom}<b id="${id}-v">${val}</b></label><input type="range" id="${id}" data-r="${id}" min="${id === 'proximite' ? 10 : id === 'rarete' ? 15 : 0}" max="${max}" step="5" value="${E.o[id]}"></div>`;
const textes = {
  proximite: () => `${nomP(E.o.proximite)} · ${E.o.proximite}`,
  polysemie: () => E.o.polysemie ? `${E.o.polysemie} % des manches` : 'non privilégiés',
  rarete: () => `${E.o.rarete <= 30 ? 'très courants' : E.o.rarete <= 60 ? 'courants' : E.o.rarete <= 85 ? 'variés' : 'tout le dictionnaire'} · ${G.mots.filter((_, i) => G.permis(i, E.o)).length} mots`,
};
const compteur = (id, nom, aide) => `<div class="compte"><span>${nom}<br><small>${aide}</small></span><div><button data-a="moins" data-v="${id}" aria-label="Moins : ${nom}">−</button><b>${E.o[id]}</b><button data-a="plus" data-v="${id}" aria-label="Plus : ${nom}">+</button></div></div>`;
const seg = (id, opts) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="opt" data-k="${id}" data-v="${v}" aria-pressed="${E.o[id] == v}">${t}</button>`).join('')}</div>`;
const ex = () => exemples.length ? `<ul class="exemples">${exemples.map(t => `<li><span>${esc(G.mots[t.a])} / ${esc(G.mots[t.b])}${t.pivot >= 0 ? ' <small>(sens multiples)</small>' : ''}</span><b>${t.p}</b></li>`).join('')}</ul>` : '';

const ecrans = {
  accueil: () => `<div class="accueil"><section class="carte-mots"><h1>Imposteur</h1><p>Un mot pour tous, un mot voisin pour l'intrus. Touche un mot pour explorer ses liens.</p><div id="carte">${carteMots()}</div>
    <form data-f="chercher"><input type="text" id="recherche" list="" autocomplete="off" aria-label="Chercher un mot" placeholder="Chercher un mot"><button>Voir</button></form><p class="erreur" id="err-mot" role="status"></p></section>
  <section><div class="bloc"><h3>Joueurs (${E.o.joueurs.length})</h3><div class="joueurs">${E.o.joueurs.map((n, i) => `<div><span>${esc(n)}</span><button data-a="retirer" data-v="${i}" aria-label="Retirer ${esc(n)}">✕</button></div>`).join('')}</div>
    <form class="ligne" data-f="ajouter"><input type="text" id="nom" maxlength="16" autocomplete="off" aria-label="Prénom" placeholder="Prénom"><button>Ajouter</button></form></div>
  <div class="bloc"><h3>Rôles</h3>${compteur('imposteurs', 'Imposteurs', 'reçoivent le mot voisin')}${compteur('blancs', 'Mister White', 'ne reçoit aucun mot')}
    <label class="coche"><input type="checkbox" id="sait" data-c="sait" ${E.o.sait ? 'checked' : ''}><span>L'imposteur sait qu'il l'est</span></label></div>
  <div class="bloc"><h3>Mots</h3>${seg('proximite', NIVEAUX)}${reglage('proximite', 'Proximité des deux mots', textes.proximite(), 90)}${reglage('polysemie', 'Mots à sens multiples', textes.polysemie())}${reglage('rarete', 'Vocabulaire', textes.rarete())}
    <label class="coche"><input type="checkbox" id="concret" data-c="concret" ${E.o.concret ? 'checked' : ''}><span>Éviter les mots abstraits</span></label>
    <label class="coche"><input type="checkbox" id="crus" data-c="crus" ${E.o.crus ? 'checked' : ''}><span>Autoriser les mots crus</span></label>
    <div id="ex">${ex()}</div><button data-a="exemples">Voir des exemples de paires</button></div>
  <div class="bloc"><h3>Fin de tour</h3>${seg('vote', [['gm', 'Le GM décide'], ['chacun', 'Chacun vote']])}<p class="aide">${E.o.vote === 'gm' ? 'On débat à voix haute, puis celui qui tient le téléphone désigne l\'éliminé.' : 'Le téléphone passe de main en main et chacun vote en secret.'}</p>
    <h3>Chrono de discussion</h3>${seg('chrono', [[0, 'Aucun'], [60, '1 min'], [120, '2 min'], [180, '3 min']])}</div>
  <p class="erreur" role="alert">${esc(erreur)}</p><button class="go" data-a="lancer">Lancer la partie</button></section></div>
  <p class="sources">Mots : Lexique 3.83 (New &amp; Pallier, CC BY-SA). Associations et sens : JeuxDeMots (LIRMM, domaine public). Proximité d'usage : vecteurs frWac de <a href="https://fauconnier.github.io">Jean-Philippe Fauconnier</a> (CC BY 3.0), modifiés.</p>`,

  distribution: () => {
    const j = E.j[E.qui];
    if (!montre) return `<h2>Passe le téléphone à ${esc(j.nom)}</h2><div class="mot cache">${masque}<span>Mot caché</span></div><button class="go" data-a="montrer">Je suis ${esc(j.nom)}, voir mon mot</button>`;
    const corps = j.role === 'blanc' ? `<span>Tu es</span><strong>Mister White</strong><span>Tu n'as pas de mot. Écoute, improvise, et devine celui des civils.</span>`
      : `<span>${E.o.sait && j.role === 'imposteur' ? 'Tu es l\'imposteur. Ton mot :' : 'Ton mot :'}</span><strong>${esc(G.mots[j.mot])}</strong>`;
    return `<h2>${esc(j.nom)}</h2><div class="mot">${corps}</div><button class="go" data-a="cacher">C'est retenu, cacher</button>`;
  },

  tour: () => `<h2>Tour ${E.tour}</h2><p>Chacun donne un indice sur son mot, dans cet ordre, puis on débat.</p><ol class="ordre">${E.ordre.map(i => `<li>${esc(E.j[i].nom)}</li>`).join('')}</ol>
    ${E.o.chrono ? `<div class="chrono" id="chrono" role="timer">${duree(resteChrono())}</div><button data-a="chrono">${E.finChrono ? 'Remettre à zéro' : 'Lancer le chrono'}</button>` : ''}
    <div class="pile" style="margin-top:12px"><button class="go" data-a="voter">${E.o.vote === 'gm' ? 'Désigner l\'éliminé' : 'Passer au vote'}</button><button class="nu" data-a="revoir">Quelqu'un a oublié son mot</button></div>`,

  revoir: () => `<h2>Qui a oublié son mot ?</h2><div class="choix">${vivants().map(i => `<button data-a="revoirqui" data-v="${i}">${esc(E.j[i].nom)}</button>`).join('')}</div><button data-a="retourtour">Retour</button>`,

  gm: () => `<h2>Qui est éliminé ?</h2><p>Le GM tranche selon le débat.</p><div class="choix">${vivants().map(i => `<button data-a="cibler" data-v="${i}" aria-pressed="${E.cible === i}">${esc(E.j[i].nom)}</button>`).join('')}</div>
    <div class="pile"><button class="go" data-a="eliminer" ${E.cible == null ? 'disabled' : ''}>${E.cible == null ? 'Choisis un joueur' : 'Éliminer ' + esc(E.j[E.cible].nom)}</button><button data-a="personne">Personne ce tour-ci</button><button class="nu" data-a="retourtour">Retour au débat</button></div>`,

  chacun: () => {
    const q = E.votants[E.votes.length], j = E.j[q];
    if (!montre) return `<h2>Passe le téléphone à ${esc(j.nom)}</h2><p>${E.second ? 'Égalité : second vote entre ' + E.candidats.map(i => esc(E.j[i].nom)).join(' et ') + '. ' : ''}Vote ${E.votes.length + 1} sur ${E.votants.length}.</p><div class="mot cache">${masque}<span>Vote secret</span></div><button class="go" data-a="montrer">Je suis ${esc(j.nom)}, voter</button>`;
    return `<h2>${esc(j.nom)}, qui accuses-tu ?</h2><div class="choix">${E.candidats.filter(i => i !== q).map(i => `<button data-a="cibler" data-v="${i}" aria-pressed="${E.cible === i}">${esc(E.j[i].nom)}</button>`).join('')}</div><button class="go" data-a="valider" ${E.cible == null ? 'disabled' : ''}>Valider mon vote</button>`;
  },

  resultat: () => {
    const e = E.elimine, j = e == null ? null : E.j[e];
    const c = {}; (E.votes || []).forEach(v => c[v] = (c[v] || 0) + 1);
    const barres = E.o.vote === 'chacun' ? `<div class="bloc">${Object.entries(c).sort((a, b) => b[1] - a[1]).map(([i, n]) => `<div class="barre"><span>${esc(E.j[i].nom)}<b>${n}</b></span><i style="width:${n / E.votes.length * 100}%"></i></div>`).join('')}</div>` : '';
    if (!j) return `<h2>Personne n'est éliminé</h2>${barres}<button class="go" data-a="suite">Tour suivant</button>`;
    const devine = j.role === 'blanc' && !E.devine;
    return `<h2>${esc(j.nom)} est éliminé</h2><div class="mot">${j.role === 'civil' ? '' : masque}<span>C'était</span><strong>${ROLES[j.role]}</strong></div>${barres}
      ${devine ? `<div class="bloc"><h3>Dernière chance : quel est le mot des civils ?</h3><form class="pile" data-f="deviner"><input type="text" id="devine" autocomplete="off" aria-label="Mot deviné"><button class="danger">Proposer ce mot</button></form></div>`
        : `${E.devine ? `<div class="bloc"><p>Proposition « ${esc(E.devine)} » : raté.</p><button data-a="juste">Le compter comme juste</button></div>` : ''}<button class="go" data-a="suite">Continuer</button>`}`;
  },

  fin: () => {
    const { a, b, p, pivot, sens } = E.paire, autre = pivot === a ? b : a;
    const titre = { civils: 'Les civils gagnent', infiltres: E.j.some(j => j.role === 'blanc') ? 'Les infiltrés gagnent' : E.o.imposteursJoues > 1 ? 'Les imposteurs gagnent' : 'L\'imposteur gagne', blanc: 'Mister White gagne' }[E.gagnant];
    return `<h2>${titre}</h2><div class="duo"><div>Civils<strong>${esc(G.mots[a])}</strong></div><div>Imposteur<strong>${esc(G.mots[b])}</strong></div></div>
      <p>Proximité ${p} sur 100. ${pivot >= 0 ? `« ${esc(G.mots[pivot])} » a plusieurs sens : ${G.sens[pivot].map(s => esc(s[0])).join(', ')}. « ${esc(G.mots[autre])} » se rattache à « ${esc(G.sens[pivot][sens][0])} ».` : ''}</p>
      <div class="bloc"><table><tr><th>Joueur</th><th>Rôle</th><th>Points</th></tr>${E.j.map((j, i) => [j, E.gains[i]]).sort((x, y) => (E.scores[y[0].nom] || 0) - (E.scores[x[0].nom] || 0)).map(([j, g]) => `<tr><td>${esc(j.nom)}</td><td>${ROLES[j.role]}</td><td>${E.scores[j.nom] || 0}${g ? ` (+${g})` : ''}</td></tr>`).join('')}</table></div>
      <div class="pile"><button class="go" data-a="lancer">Nouvelle manche</button><button data-a="accueil">Changer les réglages</button><button data-a="bannir" ${E.banni ? 'disabled' : ''}>${E.banni ? 'Cette paire ne reviendra plus' : 'Mauvaise paire, ne plus la proposer'}</button><button class="nu" data-a="razscores">Remettre les scores à zéro</button></div>`;
  },
};

function rendre(haut = true) {
  const jeu = E.ecran !== 'accueil';
  app.innerHTML = jeu ? `<div class="scene">${E.ecran === 'fin' ? '' : `<div class="haut"><b>Imposteur</b>${E.quitter ? `<span><button class="danger" data-a="accueil">Abandonner la manche</button> <button data-a="rester">Non</button></span>` : '<button data-a="quitter">Quitter</button>'}</div>`}${ecrans[E.ecran]()}</div>` : ecrans.accueil();
  if (haut) scrollTo(0, 0);
  sauver();
}
const aller = (ecran, plus = {}) => { montre = false; Object.assign(E, { cible: null, quitter: false }, plus, { ecran }); rendre(); };

// ---------- Déroulé ----------
function borner() {
  const m = Regles.maxInfiltres(Math.max(3, E.o.joueurs.length));
  E.o.imposteurs = Math.min(E.o.imposteurs, m);
  E.o.blancs = Math.min(E.o.blancs, m - E.o.imposteurs);
}
function lancer() {
  erreur = '';
  if (E.o.joueurs.length < 3) { erreur = 'Il faut au moins 3 joueurs.'; return E.ecran === 'accueil' ? rendre(false) : aller('accueil'); }
  borner();
  if (E.o.imposteurs + E.o.blancs < 1) { erreur = 'Il faut au moins un imposteur ou un Mister White.'; return aller('accueil'); }
  const paire = G.tirer(E.o, new Set(E.vus), new Set(E.interdites));
  if (!paire) { E.vus = []; erreur = 'Aucune paire trouvée : élargis le vocabulaire.'; return aller('accueil'); }
  E.vus = [...E.vus, paire.a, paire.b].slice(-300);
  const j = Regles.distribuer(E.o.joueurs, E.o.imposteurs, E.o.blancs, paire);
  E.o.imposteursJoues = E.o.imposteurs;
  aller('distribution', { paire, j, qui: 0, seul: false, tour: 0, banni: false, gagnant: null, elimine: null, votes: [], devine: '' });
}
const nouveauTour = () => aller('tour', { tour: E.tour + 1, ordre: Regles.ordre(E.j, E.tour + 1), finChrono: 0, votes: [], elimine: null, devine: '' });
const ouvrirVote = (candidats, second) => aller('chacun', { votants: vivants(), candidats, second, votes: [] });
function eliminer(i) { E.j[i].vivant = false; aller('resultat', { elimine: i, devine: '' }); }
function finir(g) {
  const gains = Regles.gains(E.j, g);
  E.j.forEach((j, i) => E.scores[j.nom] = (E.scores[j.nom] || 0) + gains[i]);
  aller('fin', { gagnant: g, gains });
}
const duree = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const resteChrono = () => E.finChrono ? Math.max(0, Math.ceil((E.finChrono - Date.now()) / 1000)) : +E.o.chrono;
setInterval(() => { const c = document.getElementById('chrono'); if (c && E.finChrono) c.textContent = resteChrono() ? duree(resteChrono()) : 'Temps !'; }, 250);

const actions = {
  centrer: v => { E.centre = +v; document.getElementById('carte').innerHTML = carteMots(); sauver(); },
  retirer: v => { E.o.joueurs.splice(+v, 1); borner(); rendre(false); },
  plus: v => { const m = Regles.maxInfiltres(Math.max(3, E.o.joueurs.length)); if (E.o.imposteurs + E.o.blancs < m) E.o[v]++; else erreur = `Avec ${Math.max(3, E.o.joueurs.length)} joueurs, ${m} infiltré${m > 1 ? 's' : ''} au maximum.`; rendre(false); erreur = ''; },
  moins: v => { E.o[v] = Math.max(0, E.o[v] - 1); rendre(false); },
  opt: (v, k) => { E.o[k] = k === 'vote' ? v : +v; if (k === 'proximite') exemples = []; rendre(false); },
  exemples: () => { const vus = new Set(E.vus); exemples = []; for (let i = 0; i < 5; i++) { const t = G.tirer(E.o, vus); if (t) { exemples.push(t); vus.add(t.a).add(t.b); } } document.getElementById('ex').innerHTML = ex(); },
  lancer, accueil: () => aller('accueil'),
  quitter: () => { E.quitter = true; rendre(false); }, rester: () => { E.quitter = false; rendre(false); },
  montrer: () => { montre = true; rendre(); },
  cacher: () => { montre = false; if (E.seul) aller('tour', { seul: false }); else if (E.qui + 1 < E.j.length) aller('distribution', { qui: E.qui + 1 }); else nouveauTour(); },
  chrono: () => { E.finChrono = E.finChrono ? 0 : Date.now() + E.o.chrono * 1000; rendre(false); },
  revoir: () => aller('revoir'), revoirqui: v => aller('distribution', { qui: +v, seul: true }), retourtour: () => aller('tour'),
  voter: () => E.o.vote === 'gm' ? aller('gm') : ouvrirVote(vivants(), false),
  cibler: v => { E.cible = +v; rendre(false); },
  eliminer: () => eliminer(E.cible), personne: () => aller('resultat', { elimine: null }),
  valider: () => {
    const votes = [...E.votes, E.cible];
    if (votes.length < E.votants.length) return aller('chacun', { votes });
    E.votes = votes;
    const tete = Regles.depouiller(votes);
    if (tete.length === 1) return eliminer(tete[0]);
    // À deux ex æquo ou plus : un second vote entre eux, puis personne si l'égalité persiste.
    E.second || tete.length === vivants().length && tete.length < 3 ? aller('resultat', { elimine: null }) : ouvrirVote(tete, true);
  },
  juste: () => finir('blanc'),
  suite: () => { const g = Regles.gagnant(E.j); g ? finir(g) : nouveauTour(); },
  bannir: () => { E.interdites.push(Graphe.cle(E.paire.a, E.paire.b)); E.banni = true; rendre(false); },
  razscores: () => { E.scores = {}; E.gains = E.j.map(() => 0); rendre(false); },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) actions[b.dataset.a](b.dataset.v, b.dataset.k); });
app.addEventListener('input', e => {
  const r = e.target.dataset.r, c = e.target.dataset.c;
  if (r) { E.o[r] = +e.target.value; for (const k in textes) document.getElementById(k + '-v').textContent = textes[k](); }
  if (c) { E.o[c] = e.target.checked; document.getElementById('rarete-v').textContent = textes.rarete(); }
  if (r || c === 'crus' || c === 'concret') { exemples = []; document.getElementById('ex').innerHTML = ''; }
  if (r === 'proximite') document.querySelectorAll('[data-k=proximite]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === e.target.value));
  if (r || c) sauver();
});
app.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target.dataset.f, val = e.target.querySelector('input').value.trim();
  if (!val) return;
  if (f === 'ajouter') {
    erreur = '';
    if (E.o.joueurs.some(n => normaliser(n) === normaliser(val))) erreur = `${val} est déjà dans la partie.`;
    else E.o.joueurs.push(val);
    rendre(false); document.getElementById('nom').focus(); erreur = '';
  } else if (f === 'chercher') {
    const n = normaliser(val), i = G.index.get(val.toLowerCase()) ?? G.mots.findIndex(m => normaliser(m) === n);
    document.getElementById('err-mot').textContent = i >= 0 ? '' : `« ${val} » n'est pas dans le graphe. Essaie au singulier.`;
    if (i >= 0) actions.centrer(i);
  } else if (f === 'deviner') {
    if (normaliser(val) === normaliser(G.mots[E.paire.a])) finir('blanc'); else { E.devine = val; rendre(); }
  }
});
rendre();
}
