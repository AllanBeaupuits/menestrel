# Choix techniques

Ménestrel, l'application, et Lecteur PDF, l'extension Chrome, partagent presque tout leur code. Cette page explique comment il est organisé, et pourquoi.

## Vue d'ensemble

```
page de lecture (une par document)     moteur vocal (un seul, invisible)
src/viewer pour les PDF                src/engine
src/book pour les EPUB
affiche, extrait le texte           →  phonon-tts calcule la voix,
surligne la phrase en cours         ←  l'enchaîne et dit où il en est
```

Le moteur vit à part, dans une page invisible : un seul modèle en mémoire, quel que soit le nombre de documents ouverts. Il garde le texte des phrases et les chapitres, et chaque page qui s'affiche se raccroche à lui. C'est ce qui permet à l'écoute de continuer quand on change de page. Une seule écoute à la fois : ouvrir un autre document met la précédente en pause.

## Du document à la voix

1. **Extraire.** `src/text/layout.ts` reconstruit un texte continu à partir des morceaux positionnés d'un PDF, et garde le lien entre chaque caractère et sa place sur la page. C'est là que se règlent les colonnes, les notes et les en-têtes. Pour un EPUB, `src/book/epub.ts` ouvre l'archive, lit l'ordre de lecture et le sommaire, et `render.ts` recopie les pages sans scripts ni mise en page de l'éditeur.
2. **Découper.** `src/text/sentences.ts` découpe en phrases et prépare chacune pour la voix.
3. **Sauter.** `src/text/asides.ts` décide quelles parenthèses sauter, et lit les autres comme des incises.
4. **Prononcer.** `src/text/pronounce.ts` écrit en toutes lettres les unités, abréviations, fractions et l'écriture inclusive.
5. **Dire.** `src/engine/player.ts` prépare quatre phrases d'avance et les enchaîne. `src/shared/timeline.ts` dit où en est l'écoute : la phrase, le chapitre, le temps restant.

## Un code, deux cibles

Rien n'appelle Chrome ni Electron directement : tout passe par `src/plateforme`, avec une version par cible.

| Besoin | Extension | Application |
| --- | --- | --- |
| Réglages, positions, liste des documents | `chrome.storage.local` | `localStorage`, dans le dossier de l'application |
| Langue de l'interface | `localStorage`, et une copie pour l'infobulle de l'icône | `localStorage`, et une copie pour les menus |
| Livres, PDF et fichiers des voix | Cache du navigateur | Le même cache |
| Moteur vocal | Document invisible (`offscreen`) | Page cachée |
| Fil entre la page et le moteur | `chrome.runtime.connect` | Canal de messages d'Electron |
| Recevoir un PDF | [`chrome.mimeHandler`](https://developer.chrome.com/docs/extensions/reference/api/mimeHandler) | Double-clic, glisser-déposer, menu Fichier |
| Pause depuis une autre application | `Alt P`, dans Chrome | Touche lecture du clavier |

`scripts/build.mjs` construit les deux : `dist` pour l'extension, `dist-app` pour l'application. Dans une page, `<!-- extension -->` et `<!-- application -->` entourent ce qui ne concerne que l'une des deux.

```
src/
  plateforme/   ce qui dépend de Chrome ou d'Electron
  library/      les documents gardés, leurs couvertures, la page de la bibliothèque
  viewer/       la page d'un PDF
  book/         la page d'un livre
  reading/      les commandes d'écoute et les positions, communes aux deux
  text/         de la page aux phrases à dire
  engine/       le moteur vocal
  options/      les réglages
  mini/         le mini-lecteur
  welcome/      l'accueil du premier lancement
  shared/       ce que tous utilisent : voix, réglages, messages, langue de l'interface
app/
  principal.ts        démarrage, moteur vocal caché, demandes des pages
  fenetres.ts         la fenêtre principale et le mini-lecteur
  fichiers.ts         les fichiers ouverts depuis l'ordinateur
  pages.ts            les pages, servies avec leurs règles de sécurité
  menus.ts            menus et raccourcis
  langue.ts           la langue des menus, gardée d'un démarrage à l'autre
  pont.ts             le seul passage entre les pages et l'ordinateur
  installateurs.mjs   ce que construit electron-builder
  installateur.nsh    l'inscription de Ménestrel auprès de Windows
  essais/             les tests qui lancent la vraie application
```

## Français et anglais

L'interface est écrite en français. Elle suit la langue de l'ordinateur, en français s'il est en français et en anglais sinon, jusqu'à ce qu'on en choisisse une dans les réglages. La langue de la voix n'en dépend pas : elle suit chaque document.

- Dans le code, `t('Écouter', 'Listen')` donne le texte dans la langue choisie.
- Dans les pages HTML, `src/shared/page.ts` remplace chaque texte français par sa traduction, prise dans `english.ts`. Avec `blocking="render"`, la page ne s'affiche qu'ensuite : on ne voit pas passer le français.
- L'extension prend la langue de Chrome (`navigator.language`). Dans l'application, `app/langue.ts` la demande au système et `pont.ts` la donne aux pages : `navigator.language` n'y suit pas la langue des menus.
- Le choix s'applique tout de suite aux autres pages ouvertes, et l'écoute continue.

Restent en français ce que Chrome lit dans `manifest.json` et ce que l'installateur Windows inscrit dans le système, comme le type « Livre EPUB ».

## Sécurité

Un EPUB ou un PDF vient souvent d'Internet : les pages qui les affichent n'ont aucun accès direct à l'ordinateur.

- Les pages sont isolées et en bac à sable, sans accès à Node.
- `app/pont.ts` n'expose que quelques actions. Il transmet le contenu d'un fichier choisi, jamais un accès au disque.
- Aucun script extérieur n'est accepté, et ceux des EPUB sont retirés avant l'affichage.
- Un lien s'ouvre dans le navigateur, et seulement une adresse web ou un courriel.

## Pourquoi ces choix

**Electron.** Il embarque le moteur de Chrome : l'affichage et la voix se comportent comme dans l'extension, sur Mac comme sur Windows. Le prix est le poids, environ 150 Mo sans les voix.

**La voix française dans une Release.** Hugging Face demande un compte pour la télécharger. Gradium permet de la fournir avec une application, sous sa licence, pour un usage non commercial. Elle n'est ni dans le code, ni dans les installateurs : l'application la télécharge au premier lancement. Les réglages permettent aussi de l'installer à partir de ses trois fichiers.

**Pas de signature.** Apple et Microsoft la font payer. Un avertissement s'affiche donc au premier lancement, et un [guide illustré](installer.md) l'explique. Sur Mac, une signature locale et gratuite évite que l'application soit dite « endommagée ». Sans signature payante, l'application ne peut pas non plus se mettre à jour seule : elle annonce la nouvelle version et propose de la télécharger.

**Ne prendre la place de personne.** Ménestrel s'ajoute à « Ouvrir avec », et la personne le choisit si elle le veut. Seule exception, les EPUB sous Windows, si rien d'autre ne les ouvre.

## La vitesse de la voix

Voici ce que produisent les machines de GitHub en une seconde, avec les vraies voix. En dessous de 1, la voix ne suit plus. Ces machines sont partagées : un vrai ordinateur fait souvent mieux.

| Système | Voix française | Voix anglaise |
| --- | --- | --- |
| Mac Apple | 3,4 à 3,7 s | 3,7 à 4,8 s |
| Windows | 2,7 à 5,4 s | 2,8 à 5,9 s |
| Linux | 3,3 à 4,4 s | 3,1 à 4,4 s |
| Mac Intel | 1,1 à 1,3 s | 0,8 à 1,4 s |

## Bon à savoir

- Sur Mac, un accent dans le nom du programme empêche Electron de démarrer. Le programme s'appelle donc `Menestrel`, et `app/noms-mac` donne au système le nom à afficher.
- `confirm()` est à éviter : dans Electron, ses boutons sont en anglais et il fige la page.
- Les fichiers des voix ne doivent jamais arriver dans le dépôt : leur licence n'est pas celle du code.
