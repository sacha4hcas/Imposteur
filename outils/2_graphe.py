"""Construit le graphe pondéré (graphe.js) à partir de mots.json, jdm.json et frwac.bin.
Usage : python 2_graphe.py <dossier_donnees> <fichier_sortie>    (nécessite numpy)

Chaque mot reçoit un vecteur : la proximité de n'importe quelle paire est donc calculable (graphe complet).
Les associations humaines de JeuxDeMots s'ajoutent sous forme d'arêtes explicites."""
import base64, collections, json, math, re, sys
from pathlib import Path
import numpy as np

ICI, D, SORTIE = Path(__file__).parent, Path(sys.argv[1]), Path(sys.argv[2])
DIM, VOISINS, PAR_SENS = 96, 40, 24
ABSTRAIT_SOUS = -0.03   # monter ce seuil écarte davantage de mots abstraits

mots = json.loads((D/'mots.json').read_text(encoding='utf-8'))
jdm = json.loads((D/'jdm.json').read_text(encoding='utf-8'))
assoc, sens = jdm['assoc'], jdm['sens']
bannis = {m.strip() for l in (ICI/'mots_exclus.txt').read_text(encoding='utf-8').splitlines()
          if not l.startswith('#') for m in l.split(',')}
crus = {m.strip() for l in (ICI/'mots_crus.txt').read_text(encoding='utf-8').splitlines()
        if not l.startswith('#') for m in l.split(',')}

def vecteurs(voulus):
    r = {}
    with open(D/'frwac.bin', 'rb') as f:
        n, d = map(int, f.readline().split())
        o = f.read()
    p = 0
    for _ in range(n):
        q = o.index(b' ', p)
        m = o[p:q].strip().decode('utf-8', 'replace')
        if m in voulus: r[m] = np.frombuffer(o, '<f4', d, q + 1)
        p = q + 1 + 4 * d
    return r

etiquettes = {e for s in sens.values() for e in s}
V = vecteurs(set(mots) | etiquettes | {x for e in etiquettes for x in e.split()})
V = {m: v / (np.linalg.norm(v) or 1) for m, v in V.items()}

def moyenne(paires):
    vs = [(V[m], math.log(w)) for m, w in paires if m in V]
    return sum(v * w for v, w in vs) if len(vs) >= 4 else None

retenus, X = [], []
for m, f in mots.items():
    a = sorted(((b, w) for b, w in assoc.get(m, {}).items() if b != m), key=lambda t: -t[1])
    if m in bannis or len(a) < 5: continue        # trop peu connu des joueurs de JeuxDeMots
    v = V.get(m)
    if v is None: v = moyenne(a[:15])             # mots composés / récents : moyenne de leurs associations
    if v is None: continue
    retenus.append(m); X.append(v / np.linalg.norm(v))
num = {m: i for i, m in enumerate(retenus)}
N = len(retenus)

X = np.array(X); mu = X.mean(0); X -= mu
_, _, P = np.linalg.svd(X[::2], full_matrices=False)
Y = X @ P[:DIM].T
Y /= np.linalg.norm(Y, axis=1, keepdims=True)

# Arêtes : force 1..99, logarithmique, relative aux associations les plus fortes de chaque extrémité.
force = {}
for m in retenus:
    a = {b: w for b, w in assoc[m].items() if b in num and b != m}
    if not a: continue
    haut = math.log(max(80, sorted(a.values())[-min(3, len(a))]) / 15)
    for b, w in a.items():
        c = (min(num[m], num[b]), max(num[m], num[b]))
        force[c] = force.get(c, 0) + min(1, math.log(w / 15) / haut) * .5
# l'association dans un seul sens compte un peu plus que la moitié
force = {c: min(99, max(1, round(99 * f ** .75))) for c, f in force.items()}
par_mot = collections.defaultdict(list)
for (i, j), f in force.items(): par_mot[i].append((f, j)); par_mot[j].append((f, i))
garde = {(min(i, j), max(i, j)) for i, l in par_mot.items() for f, j in sorted(l, reverse=True)[:VOISINS]}

def vec_etiquette(e):
    vs = [V[x] for x in ([e] if e in V else [x for x in e.split() if len(x) > 3 and x in V])]
    if not vs: return None
    y = (sum(vs) / len(vs) - mu) @ P[:DIM].T
    return y / (np.linalg.norm(y) or 1)

def sens_de(m):
    i, bruts = num[m], []
    for e, w in sorted(sens.get(m, {}).items(), key=lambda t: -t[1]):
        if w < max(40, .12 * max(sens[m].values())) or e == m: continue   # sens trop obscurs
        liens = {num[b]: p / 25 for b, p in assoc.get(m + '>' + e, {}).items() if b in num and b != m}
        if e in num and e != m: liens[num[e]] = 9
        bruts.append([e, w, liens, vec_etiquette(e)])
    # les associations générales du mot sont rattachées au sens dont l'étiquette est la plus proche
    vs = [(k, b[3]) for k, b in enumerate(bruts) if b[3] is not None]
    if len(vs) > 1:
        for _, j in sorted(par_mot[i], reverse=True)[:60]:
            s = sorted(((float(Y[j] @ v), k) for k, v in vs), reverse=True)
            if s[0][0] > .3 and s[0][0] - s[1][0] > .12: bruts[s[0][1]][2].setdefault(j, 1 + s[0][0])
    gardes = []
    for e, w, liens, _ in bruts:
        l = [j for j, _ in sorted(liens.items(), key=lambda t: -t[1])][:PAR_SENS]
        if len(l) < 3: continue
        if any(len(set(l) & set(g[1])) > .4 * min(len(l), len(g[1])) for g in gardes): continue
        gardes.append([e, l])
    if len(gardes) < 2: return []
    # un mot rattaché à plusieurs sens n'est pas discriminant
    compte = collections.Counter(j for _, l in gardes for j in l)
    gardes = [[e, [j for j in l if compte[j] == 1]] for e, l in gardes[:6]]
    gardes = [g for g in gardes if len(g[1]) >= 2]
    return gardes if len(gardes) > 1 else []

S = {num[m]: s for m in retenus if (s := sens_de(m))}
aretes = [[] for _ in range(N)]
for i, j in sorted(garde): aretes[i] += [j - i, force[i, j]]

# Axe concret / abstrait : différence entre deux petits groupes de mots repères.
CONCRETS = '''table chien pomme marteau voiture maison arbre chaise couteau bateau chapeau fromage lampe cheval
bouteille pont guitare chaussure fleur poisson camion fenêtre pierre médecin pompier plage montagne pain clé'''.split()
ABSTRAITS = '''fermeté vigueur notion principe tendance certitude capacité cohérence légitimité dignité motif hypothèse
aspect intention conséquence nécessité rigueur attitude sentiment vertu loyauté possibilité opinion critère volonté'''.split()
axe = X[[num[m] for m in CONCRETS if m in num]].mean(0) - X[[num[m] for m in ABSTRAITS if m in num]].mean(0)
note = X @ axe / np.linalg.norm(X, axis=1)
abstraits = [int(i) for i in np.where(note < ABSTRAIT_SOUS * np.linalg.norm(axe))[0]]

rang = np.argsort(np.argsort([-mots[m] for m in retenus]))
donnees = {
    'mots': retenus,
    'rarete': [int(r * 100 / N) for r in rang],
    'crus': [num[m] for m in crus if m in num],
    'abstraits': abstraits,
    'sens': S,
    'aretes': aretes,
    'dim': DIM,
    'vecteurs': base64.b64encode(np.clip(np.round(Y * 300), -127, 127).astype(np.int8).tobytes()).decode(),
}
SORTIE.write_text('// Généré par outils/2_graphe.py. Sources : Lexique 3.83 (CC BY-SA), JeuxDeMots (domaine public), frWac/Fauconnier (CC BY 3.0)\n'
                  'const GRAPHE = ' + json.dumps(donnees, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print(N, 'mots,', len(garde), 'arêtes,', len(S), 'mots à sens multiples,', len(abstraits), 'abstraits,', SORTIE.stat().st_size // 1024, 'Ko')
if '--voir' in sys.argv:
    o = np.argsort(note)
    for q in (0, .2, .3, .4, .5, .6, .99): print(q, round(float(note[o[int(q * N)]] / np.linalg.norm(axe)), 2), [retenus[i] for i in o[int(q * N):][:14]])
