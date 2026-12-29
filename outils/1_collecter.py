"""Choisit les mots candidats puis extrait leurs associations et leurs sens des exports JeuxDeMots.
Usage : python 1_collecter.py <dossier_donnees>   (contient lexique.tsv, r0.zip et r1.zip)
Produit mots.json et jdm.json dans ce même dossier. Durée : une à quelques minutes."""
import collections, csv, html, json, multiprocessing, os, sys, time, zipfile
import html.entities
from pathlib import Path

ICI, D = Path(__file__).parent, Path(sys.argv[1])

def candidats():
    lignes = list(csv.DictReader(open(D/'lexique.tsv', encoding='utf-8'), delimiter='\t'))
    total, nom = collections.Counter(), collections.Counter()
    for x in lignes:
        f = float(x['freqfilms2']) + float(x['freqlivres'])
        total[x['ortho']] += f
        if x['cgram'] == 'NOM': nom[x['ortho']] += f
    mots = {}
    for x in lignes:
        m = x['ortho']
        if x['cgram'] != 'NOM' or x['islem'] != '1' or len(m) < 3 or m in mots: continue
        films, livres = float(x['freqlemfilms2']), float(x['freqlemlivres'])
        if films < 1 or films + livres < 4 or nom[m] < .5 * total[m]: continue
        mots[m] = round(films + livres, 2)
    for l in (ICI/'mots_en_plus.txt').read_text(encoding='utf-8').splitlines():
        if not l.startswith('#'):
            for m in filter(None, map(str.strip, l.split(','))): mots.setdefault(m, 8)
    return mots

def blocs(zip_):
    """Blocs d'environ 16 Mo coupés en fin de ligne."""
    z = zipfile.ZipFile(zip_)
    with z.open(z.infolist()[0]) as f:
        reste = b''
        while bloc := f.read(1 << 24):
            tete, _, fin = bloc.rpartition(b'\n')
            yield reste + tete
            reste = fin
        yield reste

def lignes(zip_):
    """Rend (terme1, terme2, poids) en octets : on ne décode que les lignes utiles."""
    for bloc in blocs(zip_):
        for l in bloc.split(b'\n'):
            t = l.split(b' ; ')
            if len(t) == 3: yield t

def preparer(sources, vocab): global SRC, VOC; SRC, VOC = sources, vocab

def filtrer(bloc):
    r = []
    ls = bloc.split(b'\n')
    for l in ls:
        a, _, suite = l.partition(b' ; ')
        if a in SRC:
            b, _, w = suite.partition(b' ; ')
            if b in VOC and (p := poids(w)) >= 20: r.append((SRC[a], VOC[b], p))
    return len(ls), r

def lire(o): return html.unescape(o.decode('cp1252', 'replace')).strip()

def coder(m):
    """Le terme tel qu'écrit dans l'export : accents en entités HTML."""
    return ''.join('&%s;' % html.entities.codepoint2name[ord(c)] if ord(c) in html.entities.codepoint2name
                   else c for c in m).encode('cp1252', 'replace')

def poids(o):
    try: return int(float(o.strip(b' ;\r')))
    except ValueError: return 0

if __name__ == '__main__':
    t0 = time.time()
    mots = candidats()
    vocab = {}
    for m in mots:
        vocab[coder(m)] = m
        vocab[coder(m).replace(b'&#39;', b"'")] = m
    sens = collections.defaultdict(dict)
    for a, b, w in lignes(D/'r1.zip'):
        if a in vocab:
            nom = lire(b)
            etiq = nom.split('>', 1)[-1]
            if '>' in nom and '>' not in etiq and ':' not in etiq and poids(w) > 0:
                sens[vocab[a]][etiq] = poids(w)
    sources = dict(vocab)
    for m, ss in sens.items():
        if len(ss) > 1:
            for e in ss: sources[coder(m) + b'>' + coder(e)] = m + '>' + e
            for e in ss: sources[coder(m) + b'&gt;' + coder(e)] = m + '>' + e
    print(len(mots), 'mots,', sum(len(s) > 1 for s in sens.values()), 'à plusieurs sens', flush=True)
    assoc, n = collections.defaultdict(dict), 0
    # Au plus quelques blocs en vol, pour ne pas remplir la mémoire.
    coeurs = max(1, (os.cpu_count() or 2) // 2)
    place = multiprocessing.BoundedSemaphore(coeurs * 2)
    with multiprocessing.Pool(coeurs, preparer, (sources, vocab)) as pool:
        def envoyer():
            for b in blocs(D/'r0.zip'): place.acquire(); yield b
        for k, r in pool.imap(filtrer, envoyer()):
            place.release(); n += k
            for a, b, p in r: assoc[a][b] = p
    print(n, 'relations lues,', sum(map(len, assoc.values())), 'gardées', round(time.time() - t0), 's')
    (D/'mots.json').write_text(json.dumps(mots, ensure_ascii=False), encoding='utf-8')
    (D/'jdm.json').write_text(json.dumps({'sens': sens, 'assoc': assoc}, ensure_ascii=False), encoding='utf-8')
