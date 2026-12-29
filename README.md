# Imposteur

Ouvre `index.html` dans un navigateur : le jeu fonctionne sans installation ni connexion.

## Les mots

- 5 335 noms courants (Lexique 3.83, plus `outils/mots_en_plus.txt`), sans références ni noms propres.
- Chaque paire de mots a un poids de 0 à 100. Il combine l'usage (vecteurs frWac, calculable pour toutes les paires) et 123 830 associations faites par des humains (JeuxDeMots).
- 2 280 mots ont plusieurs sens identifiés. Le réglage « Mots à sens multiples » tire un de ces mots et le relie à un seul de ses sens (*grue / chèvre*).

## Fichiers

- `moteur.js` : graphe, tirage des paires, règles.
- `jeu.js`, `style.css` : interface.
- `graphe.js` : données générées, ne pas modifier à la main.
- `outils/` : listes de mots modifiables, scripts de génération, `node outils/test.js` pour vérifier.

## Régénérer le graphe

Mettre dans un dossier `donnees` (environ 900 Mo) :

- `lexique.tsv` : http://www.lexique.org/databases/Lexique383/Lexique383.tsv
- `frwac.bin` : https://embeddings.net/embeddings/frWac_no_postag_no_phrase_500_cbow_cut100.bin
- `r0.zip` et `r1.zip` : https://www.jeuxdemots.org/JDM-LEXICALNET-FR/ (fichiers `20260105-…-R0.txt.zip` et `20260104-…-R1.txt.zip`)

Puis :

    pip install numpy
    python outils/1_collecter.py donnees
    python outils/2_graphe.py donnees graphe.js

## Licences des données

Lexique : CC BY-SA. JeuxDeMots : domaine public. frWac, Jean-Philippe Fauconnier : CC BY 3.0.
