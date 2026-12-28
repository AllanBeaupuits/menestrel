# Ménestrel et Lecteur PDF

Lisent à voix haute les PDF et les livres EPUB, avec une voix neuronale naturelle, gratuite, calculée sur l'ordinateur.

- **[Ménestrel](#ménestrel-pour-mac-et-windows)** est une application pour Mac et Windows.
- **[Lecteur PDF](#lecteur-pdf-pour-chrome)** est une extension Chrome, qui lit les PDF directement dans le navigateur.

![Ménestrel lit un livre, la phrase en cours est surlignée et le mini-lecteur la montre aussi](docs/menestrel.png)

Les deux partagent la même lecture :

- La phrase lue est surlignée et la page défile. Un clic sur une phrase y amène la voix.
- Ce qui gêne l'écoute est sauté : en-têtes répétés, numéros de page, notes de bas de page, sommaire, bibliographie, texte des schémas, références comme `[12]` ou `(Dupont, 2019)`, adresses à rallonge. On peut aussi sauter toutes les parenthèses.
- Les mots et les phrases coupés d'une ligne, d'une colonne ou d'une page à l'autre sont recollés.
- La vitesse se règle sans déformer la voix, et chaque document retient où tu t'es arrêté.
- Le français et l'anglais sont reconnus automatiquement.

Aucun document ni livre ne quitte l'ordinateur. Les fichiers des voix sont téléchargés une fois, depuis GitHub et Hugging Face. Ménestrel demande aussi à GitHub, une fois par jour au plus, s'il existe une nouvelle version : cela se désactive dans les réglages.

## Ménestrel, pour Mac et Windows

| Ton ordinateur | Télécharger |
| --- | --- |
| Mac avec une puce Apple (M1 ou plus récent) | [Menestrel-Mac-Apple.dmg](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Mac-Apple.dmg) |
| Mac Intel | [Menestrel-Mac-Intel.dmg](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Mac-Intel.dmg) |
| Windows | [Menestrel-Windows.exe](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Windows.exe) |

La première fois, ton ordinateur prévient qu'il ne connaît pas Ménestrel. Le **[guide illustré](docs/installer.md)** montre où cliquer. La voix française s'installe ensuite toute seule.

- Une bibliothèque garde tes livres et tes PDF. « Reprendre l'écoute » retrouve la phrase où tu t'es arrêté. Pour retirer un document, clique sur « ⋯ » à côté de son titre.
- L'écoute continue quand tu changes de page, et le mini-lecteur reste au premier plan pendant que tu fais autre chose.
- Un double-clic sur un PDF ou un EPUB peut l'ouvrir dans Ménestrel : les réglages expliquent comment le choisir.

## Lecteur PDF, pour Chrome

L'extension prend la place du lecteur PDF de Chrome, pour les PDF en ligne comme pour les fichiers locaux. Elle garde aussi tes livres EPUB dans une petite bibliothèque. Il faut Chrome 151 ou plus récent.

![Un PDF lu dans Chrome, avec la phrase en cours surlignée](docs/apercu.png)

1. Télécharge [`lecteur-pdf.zip`](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/lecteur-pdf.zip) et décompresse-le dans un dossier que tu garderas. Le bouton « Code > Download ZIP » de GitHub ne convient pas : il ne donne que le code source.
2. Dans `chrome://extensions`, active le **Mode développeur**, puis **Charger l'extension non empaquetée** et choisis ce dossier.
3. La page de réglages s'ouvre : appuie sur **Installer la voix** (75 Mo). Sinon, elle s'installera au premier document en français. La voix anglaise (65 Mo) fait de même.

### Lire un livre EPUB

Chrome ne sait pas ouvrir un EPUB : il le télécharge. Clique donc sur l'icône de l'extension pour ouvrir **Mes livres**, puis choisis le fichier ou dépose-le sur la page. L'extension en garde une copie : la fois suivante, il suffit de cliquer sur sa couverture.

« Chapitres » ouvre le sommaire, les deux « A » changent la taille du texte. Pour retirer un livre, clique sur « ⋯ » à côté de son titre, ou fais un clic droit sur sa couverture : seule la copie gardée par l'extension est effacée.

## Raccourcis

| Touche | Effet |
| --- | --- |
| `⌥ P` (`Alt P` sous Windows) | Écouter ou mettre en pause. Dans Chrome, même depuis un autre onglet |
| `⌥` + clic (`Alt` + clic) | Lire à partir de la phrase cliquée |
| `Espace` | Pause et reprise, une fois l'écoute commencée |
| `←` `→` | Phrase précédente ou suivante, une fois l'écoute commencée |
| `⌘ O` (`Ctrl O`) | Ménestrel : ajouter un document |
| `⇧ ⌘ M` (`Ctrl Maj M`) | Ménestrel : ouvrir le mini-lecteur |

## Comment c'est fait

```
page de lecture (une par document)     moteur vocal (un seul, invisible)
src/viewer pour les PDF                src/engine
src/book pour les EPUB
affiche, extrait le texte           →  phonon-tts calcule la voix,
surligne la phrase en cours         ←  l'enchaîne et dit où il en est
```

- `src/plateforme` contient tout ce qui dépend de Chrome, ou d'Electron pour Ménestrel, dont le reste du code est dans `app`. `mime.ts` y reçoit les PDF grâce à [`chrome.mimeHandler`](https://developer.chrome.com/docs/extensions/reference/api/mimeHandler).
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

### Ménestrel

```bash
npm run app       # construit l'application et la lance
npm run test:app  # l'essaie comme une personne, après npm run build:app
```

À chaque modification, l'action « Application » la teste sur Mac, Windows et Linux, et garde ses installateurs deux semaines en bas de sa page. Le [plan](docs/application.md) explique les choix.

### Publier une version

L'extension et Ménestrel sortent ensemble, avec le même numéro. Raconte ce qui change dans `.github/nouveautes.md`, change `version` dans `public/manifest.json` et pousse sur `main` : GitHub teste tout, construit les installateurs et l'extension, puis crée la [Release](https://github.com/AllanBeaupuits/lecteur-pdf/releases). Le même travail se lance à la main depuis l'onglet Actions, « Publier », « Run workflow ». Depuis une autre branche, il fait tout sauf publier.

## Limites connues

- Les PDF scannés n'ont pas de texte : il faudrait ajouter une reconnaissance de caractères.
- Les livres protégés par un verrou numérique (DRM) et les formats Kindle (AZW, MOBI) ne s'ouvrent pas.
- Les formules et les tableaux sont lus tels quels, donc mal.
- Dans Chrome, l'impression passe par le lecteur d'origine (bouton en haut à droite).

## Voix et licences

Le code de ce dépôt est sous [licence MIT](LICENSE) : tu peux le réutiliser et le modifier en gardant la mention d'auteur. Elle ne couvre ni les voix ni les bibliothèques, qui ont chacune la leur.

- [Phonon 40M français](https://huggingface.co/gradium/phonon-40m-fr), de Gradium : CC BY-NC 4.0, **usage non commercial**. Une copie de ses fichiers, sans modification, est dans la Release [voix-francaise](https://github.com/AllanBeaupuits/lecteur-pdf/releases/tag/voix-francaise) : c'est là que Ménestrel et l'extension la prennent. Elle garde sa licence, et ses fichiers ne doivent pas être ajoutés au code.
- [Phonon 31M anglais](https://huggingface.co/gradium/phonon-31m-en) : Apache 2.0.
- [phonon-tts](https://www.npmjs.com/package/phonon-tts) : MIT ou Apache 2.0. [pdf.js](https://github.com/mozilla/pdf.js) : Apache 2.0. [fflate](https://github.com/101arrowz/fflate) : MIT. [franc](https://github.com/wooorm/franc) et [Electron](https://github.com/electron/electron) : MIT.
