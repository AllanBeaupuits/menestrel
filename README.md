# Lecteur PDF

Extension Chrome qui lit à voix haute les PDF ouverts dans le navigateur, avec une voix neuronale naturelle, gratuite, calculée sur l'ordinateur.

![Une phrase surlignée pendant la lecture](docs/apercu.png)

- Prend la place du lecteur PDF de Chrome, pour les PDF en ligne comme pour les fichiers locaux.
- Surligne la phrase lue et fait défiler la page. Un clic sur une phrase y amène la voix.
- Saute ce qui gêne l'écoute : en-têtes répétés, numéros de page, notes de bas de page, sommaire, bibliographie, texte des schémas, références comme `[12]` ou `(Dupont, 2019)`, adresses à rallonge. Peut aussi sauter toutes les parenthèses.
- Recolle les mots et les phrases coupés d'une ligne, d'une colonne ou d'une page à l'autre.
- Règle la vitesse sans déformer la voix, retient où tu t'es arrêté dans chaque document.
- Français et anglais, reconnus automatiquement.

Aucun document ne quitte l'ordinateur. Seuls les fichiers de la voix sont téléchargés, une fois, depuis Hugging Face.

## Installer

Il faut Chrome 151 ou plus récent.

1. Télécharge [`lecteur-pdf.zip`](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/lecteur-pdf.zip) et décompresse-le dans un dossier que tu garderas. Le bouton « Code > Download ZIP » de GitHub ne convient pas : il ne donne que le code source.
2. Dans `chrome://extensions`, active le **Mode développeur**, puis **Charger l'extension non empaquetée** et choisis ce dossier.
3. La page de réglages s'ouvre. Va sur la [page du modèle](https://huggingface.co/gradium/phonon-40m-fr), connecte-toi à Hugging Face et clique sur **Agree and access repository**.
4. Reviens dans les réglages et appuie sur **Installer la voix** (75 Mo). Si Hugging Face refuse, télécharge à la main `config.json`, `tokenizer.json` et `model.q8.gguf`, et dépose-les au même endroit.
5. Pour les PDF en anglais, installe aussi la **voix anglaise** (65 Mo, sans compte). Sinon, elle s'installera au premier PDF en anglais.

## Raccourcis

| Touche | Effet |
| --- | --- |
| `⌥ P` (`Alt P` sous Windows) | Écouter ou mettre en pause, même depuis un autre onglet |
| `⌥` + clic (`Alt` + clic) | Lire à partir de la phrase cliquée |
| `Espace` | Pause et reprise, une fois l'écoute commencée |
| `←` `→` | Phrase précédente ou suivante, une fois l'écoute commencée |

## Comment c'est fait

```
page de lecture (une par PDF)          moteur vocal (un seul, invisible)
src/viewer, src/text                   src/engine
pdf.js affiche et extrait le texte  →  phonon-tts calcule la voix,
surligne la phrase en cours         ←  l'enchaîne et dit où il en est
```

- `src/viewer/mime.ts` reçoit les PDF grâce à [`chrome.mimeHandler`](https://developer.chrome.com/docs/extensions/reference/api/mimeHandler).
- `src/text/layout.ts` reconstruit un texte continu à partir des morceaux positionnés du PDF, et garde le lien entre chaque caractère et sa place sur la page. C'est là que se règlent les colonnes, notes et en-têtes.
- `src/text/sentences.ts` découpe en phrases et prépare chacune pour la voix.
- `src/text/asides.ts` décide quelles parenthèses sauter, et lit les autres comme des incises.
- `src/text/pronounce.ts` écrit en toutes lettres unités, abréviations, fractions et écriture inclusive.
- `src/engine/player.ts` prépare quatre phrases d'avance et les enchaîne.
- `src/shared/models.ts` installe et conserve les fichiers de la voix.

Le moteur vit dans un document invisible partagé : un seul modèle en mémoire quel que soit le nombre d'onglets. Il se ferme quand plus aucun PDF n'est écouté.

## Développer

Avec Node 22 ou plus récent, `npm install` puis `npm run build` construit l'extension dans `dist`, le dossier à charger dans Chrome.

```bash
npm test         # reconstruction du texte, phrases, son
npm run check    # types
npm run watch    # reconstruit à chaque modification
npm run zip      # archive de l'extension
```

Pour publier une version, change `version` dans `public/manifest.json` et pousse sur `main` : GitHub lance les tests, construit l'extension et ajoute `lecteur-pdf.zip` aux [Releases](https://github.com/AllanBeaupuits/lecteur-pdf/releases). Le même travail se lance à la main depuis l'onglet Actions, « Publier », « Run workflow ».

## Limites connues

- Les PDF scannés n'ont pas de texte : il faudrait ajouter une reconnaissance de caractères.
- Les formules et les tableaux sont lus tels quels, donc mal.
- L'impression passe par le lecteur de Chrome (bouton en haut à droite).

## Voix et licences

- [Phonon 40M français](https://huggingface.co/gradium/phonon-40m-fr), de Gradium : CC BY-NC 4.0, **usage non commercial**. Ses fichiers ne sont pas dans ce dépôt et ne doivent pas y être ajoutés.
- [Phonon 31M anglais](https://huggingface.co/gradium/phonon-31m-en) : Apache 2.0.
- [phonon-tts](https://www.npmjs.com/package/phonon-tts) : MIT ou Apache 2.0. [pdf.js](https://github.com/mozilla/pdf.js) : Apache 2.0.
