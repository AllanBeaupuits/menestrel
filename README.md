# Lecteur PDF

Extension Chrome qui lit à voix haute les PDF ouverts dans le navigateur et les livres EPUB, avec une voix neuronale naturelle, gratuite, calculée sur l'ordinateur.

![Une phrase surlignée pendant la lecture](docs/apercu.png)

- Prend la place du lecteur PDF de Chrome, pour les PDF en ligne comme pour les fichiers locaux.
- Garde tes livres EPUB dans une petite bibliothèque, avec leur sommaire et ce que tu en as déjà écouté.
- Surligne la phrase lue et fait défiler la page. Un clic sur une phrase y amène la voix.
- Saute ce qui gêne l'écoute : en-têtes répétés, numéros de page, notes de bas de page, sommaire, bibliographie, texte des schémas, références comme `[12]` ou `(Dupont, 2019)`, adresses à rallonge. Peut aussi sauter toutes les parenthèses.
- Recolle les mots et les phrases coupés d'une ligne, d'une colonne ou d'une page à l'autre.
- Règle la vitesse sans déformer la voix, retient où tu t'es arrêté dans chaque document.
- Français et anglais, reconnus automatiquement.

Aucun document ni livre ne quitte l'ordinateur. Seuls les fichiers de la voix sont téléchargés, une fois, depuis Hugging Face.

## Installer

Il faut Chrome 151 ou plus récent.

1. Télécharge [`lecteur-pdf.zip`](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/lecteur-pdf.zip) et décompresse-le dans un dossier que tu garderas. Le bouton « Code > Download ZIP » de GitHub ne convient pas : il ne donne que le code source.
2. Dans `chrome://extensions`, active le **Mode développeur**, puis **Charger l'extension non empaquetée** et choisis ce dossier.
3. La page de réglages s'ouvre. Va sur la [page du modèle](https://huggingface.co/gradium/phonon-40m-fr), connecte-toi à Hugging Face et clique sur **Agree and access repository**.
4. Reviens dans les réglages et appuie sur **Installer la voix** (75 Mo). Si Hugging Face refuse, télécharge à la main `config.json`, `tokenizer.json` et `model.q8.gguf`, et dépose-les au même endroit.
5. Pour les textes en anglais, installe aussi la **voix anglaise** (65 Mo, sans compte). Sinon, elle s'installera au premier document en anglais.

## Lire un livre EPUB

Chrome ne sait pas ouvrir un EPUB : il le télécharge. Clique donc sur l'icône de l'extension pour ouvrir **Mes livres**, puis choisis le fichier ou dépose-le sur la page. L'extension en garde une copie : la fois suivante, il suffit de cliquer sur sa couverture.

« Chapitres » ouvre le sommaire, les deux « A » changent la taille du texte. Retirer un livre n'efface que la copie gardée par l'extension.

## Raccourcis

| Touche | Effet |
| --- | --- |
| `⌥ P` (`Alt P` sous Windows) | Écouter ou mettre en pause, même depuis un autre onglet |
| `⌥` + clic (`Alt` + clic) | Lire à partir de la phrase cliquée |
| `Espace` | Pause et reprise, une fois l'écoute commencée |
| `←` `→` | Phrase précédente ou suivante, une fois l'écoute commencée |

## Comment c'est fait

```
page de lecture (une par document)     moteur vocal (un seul, invisible)
src/viewer pour les PDF                src/engine
src/book pour les EPUB
affiche, extrait le texte           →  phonon-tts calcule la voix,
surligne la phrase en cours         ←  l'enchaîne et dit où il en est
```

- `src/plateforme` contient tout ce qui dépend de Chrome, ou d'Electron pour l'application Ménestrel. `mime.ts` y reçoit les PDF grâce à [`chrome.mimeHandler`](https://developer.chrome.com/docs/extensions/reference/api/mimeHandler).
- `src/book/epub.ts` ouvre l'archive d'un EPUB et lit son ordre de lecture et son sommaire. `render.ts` en recopie les pages sans scripts ni mise en page de l'éditeur.
- `src/library/library.ts` garde les livres, et les PDF dans Ménestrel. `desk.ts` tient ce qui n'existe que dans Ménestrel : la reprise, la recherche et la barre d'écoute.
- `src/reading/controls.ts` tient les commandes d'écoute, les mêmes pour les PDF et les livres.
- `src/text/layout.ts` reconstruit un texte continu à partir des morceaux positionnés du PDF, et garde le lien entre chaque caractère et sa place sur la page. C'est là que se règlent les colonnes, notes et en-têtes.
- `src/text/sentences.ts` découpe en phrases et prépare chacune pour la voix.
- `src/text/asides.ts` décide quelles parenthèses sauter, et lit les autres comme des incises.
- `src/text/pronounce.ts` écrit en toutes lettres unités, abréviations, fractions et écriture inclusive.
- `src/engine/player.ts` prépare quatre phrases d'avance et les enchaîne.
- `src/shared/timeline.ts` dit où en est l'écoute : la phrase, le chapitre, le temps restant.
- `src/shared/models.ts` installe et conserve les fichiers de la voix.

Le moteur vit dans un document invisible partagé : un seul modèle en mémoire quel que soit le nombre d'onglets. Il se ferme quand plus aucun document n'est écouté.

## Développer

Avec Node 22 ou plus récent, `npm install` puis `npm run build` construit l'extension dans `dist`, le dossier à charger dans Chrome.

```bash
npm test         # reconstruction du texte, phrases, livres, son
npm run check    # types
npm run watch    # reconstruit à chaque modification
npm run zip      # archive de l'extension
```

Pour publier une version, change `version` dans `public/manifest.json` et pousse sur `main` : GitHub lance les tests, construit l'extension et ajoute `lecteur-pdf.zip` aux [Releases](https://github.com/AllanBeaupuits/lecteur-pdf/releases). Le même travail se lance à la main depuis l'onglet Actions, « Publier », « Run workflow ».

### Ménestrel, l'application Mac et Windows

En préparation : le [plan](docs/application.md) dit où elle en est. Elle partage le code de l'extension, et son propre code est dans `app`.

```bash
npm run app       # construit l'application et la lance
npm run test:app  # l'essaie comme une personne, après npm run build:app
```

À chaque modification, l'action « Application » la teste sur Mac, Windows et Linux, et garde ses installateurs deux semaines en bas de sa page.

## Limites connues

- Les PDF scannés n'ont pas de texte : il faudrait ajouter une reconnaissance de caractères.
- Les livres protégés par un verrou numérique (DRM) et les formats Kindle (AZW, MOBI) ne s'ouvrent pas.
- Les formules et les tableaux sont lus tels quels, donc mal.
- L'impression passe par le lecteur de Chrome (bouton en haut à droite).

## Voix et licences

Le code de ce dépôt est sous [licence MIT](LICENSE) : tu peux le réutiliser et le modifier en gardant la mention d'auteur. Elle ne couvre ni les voix ni les bibliothèques, qui ont chacune la leur.

- [Phonon 40M français](https://huggingface.co/gradium/phonon-40m-fr), de Gradium : CC BY-NC 4.0, **usage non commercial**. Ses fichiers ne sont pas dans ce dépôt et ne doivent pas y être ajoutés.
- [Phonon 31M anglais](https://huggingface.co/gradium/phonon-31m-en) : Apache 2.0.
- [phonon-tts](https://www.npmjs.com/package/phonon-tts) : MIT ou Apache 2.0. [pdf.js](https://github.com/mozilla/pdf.js) : Apache 2.0. [fflate](https://github.com/101arrowz/fflate) : MIT. [franc](https://github.com/wooorm/franc) : MIT.
