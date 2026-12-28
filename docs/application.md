# Ménestrel, l'application Mac et Windows : plan

Ménestrel est une application autonome qui lit à voix haute les PDF et les livres EPUB, avec la voix Phonon calculée sur l'ordinateur. L'extension Chrome continue d'exister sous son nom actuel : les deux partagent le même code et vivent dans ce dépôt.

## Choix de départ

| Sujet | Choix | Pourquoi |
| --- | --- | --- |
| Socle | Electron | Il embarque le moteur de Chrome : l'affichage et la voix se comportent comme dans l'extension, sur Mac comme sur Windows. Le prix est le poids, environ 100 à 150 Mo sans les voix. |
| Installateurs | electron-builder, sur les machines de GitHub | Un `.dmg` pour Mac (Apple et Intel), un `.exe` pour Windows, sans posséder les deux ordinateurs. |
| Signature | Aucune au début | Un avertissement s'affiche au premier lancement. Un guide illustré l'explique. |
| Voix française | Téléchargée au premier lancement, depuis une Release de ce dépôt | Hugging Face demande un compte pour la télécharger. Gradium permet de la fournir avec une application, sous sa licence : usage non commercial, en citant Gradium. Elle n'est ni dans le code, ni dans les installateurs. |
| Données | Tout reste sur l'ordinateur | Aucun compte, aucune mesure d'usage. Seul le numéro de la dernière version est demandé à GitHub. |

## Ce qui a été vérifié

Un essai jetable avec Electron 45.8.2 (Chrome 156), sous Linux :

- la page est bien isolée, ce qui permet à la voix d'utiliser plusieurs cœurs ;
- le moteur vocal se charge et lit sa configuration ;
- un fichier de 75 Mo, le poids de la voix, est conservé d'un lancement à l'autre ;
- une page cachée n'est pas ralentie : on peut écouter en parcourant sa bibliothèque.

Restent à vérifier dès l'étape 2 : la voix avec ses vrais fichiers, sa vitesse sur un vrai Mac et un vrai Windows, et l'ouverture d'une application non signée sur les deux.

## Organisation du code

Rien n'appelle Chrome ni Electron directement : tout passe par une petite couche commune, avec une version par cible.

```
src/
  plateforme/
    types.ts          ce que le reste du code a le droit de demander
    chrome.ts         la version de l'extension
    application.ts    la version de l'application
    pont.ts           les actions que les pages peuvent demander à l'ordinateur
  library/
    library.ts        les documents gardés, leurs couvertures
    page.ts           la page de la bibliothèque
    actions.ts        le menu « ⋯ » d'un document
    desk.ts           ce que l'application y ajoute : reprise, recherche, barre d'écoute
  mini/               le mini-lecteur
  welcome/            l'accueil du premier lancement
  shared/news.ts      l'annonce des nouvelles versions
  viewer, book, reading, text, engine, shared    code commun
app/
  principal.ts        démarrage, moteur vocal caché, demandes des pages
  fenetres.ts         la fenêtre principale et le mini-lecteur
  fichiers.ts         les fichiers ouverts depuis l'ordinateur
  pages.ts            les pages, servies avec leurs règles de sécurité
  menus.ts            menus et raccourcis
  pont.ts             le seul passage entre les pages et l'ordinateur
  installateurs.mjs   ce que construit electron-builder
  installateur.nsh    l'inscription de Ménestrel auprès de Windows
  essais/             les tests qui lancent la vraie application
```

| Besoin | Extension | Application |
| --- | --- | --- |
| Réglages, positions, liste des documents | `chrome.storage.local` | `localStorage`, dans le dossier de l'application |
| Livres, PDF et fichiers des voix | Cache du navigateur | Le même cache, sans changement |
| Moteur vocal | Document invisible (`offscreen`) | Page cachée |
| Fil entre la page et le moteur | `chrome.runtime.connect` | Canal de messages d'Electron |
| Recevoir un PDF | `chrome.mimeHandler` | Double-clic, glisser-déposer, menu Fichier |
| Pause depuis une autre application | `⌥ P`, dans Chrome | Touche lecture du clavier |
| Ouvrir les réglages ou un lien | Onglet Chrome | Page de l'application, ou navigateur pour un lien |

`scripts/build.mjs` construit les deux cibles : `dist` pour l'extension, `dist-app` pour l'application. Dans une page, `<!-- extension -->` et `<!-- application -->` entourent ce qui ne concerne que l'une des deux.

### Sécurité

Un EPUB ou un PDF vient souvent d'Internet : les pages qui les affichent n'ont aucun accès direct à l'ordinateur.

- Pages isolées et en bac à sable, sans accès à Node.
- `pont.ts` n'expose que les quelques actions du tableau. Il transmet le contenu d'un fichier choisi, jamais un accès au disque.
- Mêmes règles de contenu que l'extension : aucun script extérieur, et les scripts des EPUB sont déjà retirés par `render.ts`.
- Un lien s'ouvre dans le navigateur, et seulement une adresse web ou un courriel.

## Étapes

Chaque étape se termine par quelque chose qui marche. L'extension doit rester publiable à tout moment.

### 1. Une base commune (fait)

- Créer `src/plateforme` et y faire passer tous les appels à Chrome.
- Donner un type unique au fil entre page et moteur, à la place de `chrome.runtime.Port`.
- Adapter `build.mjs` aux deux cibles.

**Terminé quand** l'extension fonctionne exactement comme avant : les 114 tests passent, un PDF et un EPUB s'ouvrent dans Chrome.

### 2. Le prototype (à essayer sur de vrais ordinateurs)

- La fenêtre, sa barre de titre sur Mac et sur Windows, le moteur vocal caché.
- Ouvrir un PDF ou un EPUB par le menu ou en le déposant, puis l'écouter avec le surlignage.
- Installer la voix française avec ses trois fichiers, la voix anglaise toute seule.
- Retirer de la page PDF ce qui n'a de sens que dans Chrome (« Lecteur de Chrome », impression).
- Construire les installateurs sur GitHub, à chaque modification.

**Terminé quand** un document s'écoute du début à la fin sur un vrai Mac et sur un vrai Windows. C'est le point de décision : on essaie, puis on choisit de continuer ou non.

Ce que disent les machines de GitHub, le 28 décembre 2026, avec la voix anglaise :

| Système | Secondes de voix produites par seconde |
| --- | --- |
| Mac Apple | 2,5 à 4,2 |
| Linux | 3,9 |
| Windows | 3,4 |
| Mac Intel | 1,1 à 2,1 |

En dessous de 1, la voix ne suit plus. Ces machines sont partagées, d'où les écarts : un vrai ordinateur fait souvent mieux.

Restent à vérifier à la main : le son, la voix française, l'installation et l'avertissement de sécurité.

À savoir pour la suite : sur Mac, un accent dans le nom du programme empêche Electron de démarrer. Le programme s'appelle donc `Menestrel`, et `app/noms-mac` donne au système le nom à afficher.

### 3. La bibliothèque (faite)

- Ranger les PDF avec les livres : `library.ts` accepte les deux, et reprend les livres déjà présents.
- Dessiner la première page d'un PDF comme couverture.
- « Reprendre » : enregistrer avec la position la phrase lue, le chapitre et le temps restant.
- Filtres Tout, Livres et PDF, recherche par titre et auteur.
- Continuer l'écoute en revenant à la bibliothèque, avec la barre d'écoute en bas. Les réglages rejoignent la fenêtre principale.

**Terminé quand** l'application, fermée puis rouverte, propose la bonne phrase et reprend la lecture à cet endroit.

Le document ne reste pas ouvert : c'est le moteur vocal qui continue. Il garde le texte des phrases et les chapitres, et chaque page qui s'affiche se raccroche à lui. Le mini-lecteur fait de même. Revenir à un PDF de 900 pages prend deux à trois secondes, sans couper la voix.

Une seule écoute à la fois : ouvrir un autre document met la précédente en pause.

### 4. À sa place sur l'ordinateur (faite)

- Double-clic sur un fichier, « Ouvrir avec », documents récents, une seule fenêtre à la fois.
- Guide pour choisir l'application par défaut. Ni Windows ni Mac ne laissent Electron le faire à la place de la personne.
- Menus et raccourcis habituels de chaque système, touche lecture du clavier.
- Mini-lecteur toujours au premier plan.
- Mode sombre, taille et position de la fenêtre conservées.

**Terminé quand** un double-clic sur un EPUB ouvre le livre, que l'application soit déjà lancée ou non.

L'installation ne prend la place de personne. Ménestrel s'ajoute à « Ouvrir avec », et la personne la choisit si elle le veut : le guide est dans les réglages. Seule exception, les EPUB sous Windows, si rien d'autre ne les ouvre.

Le mini-lecteur s'ouvre en plus de la fenêtre principale. L'application s'arrête quand les deux sont fermées.

La touche lecture du clavier passe par la « session média » de Chrome, déjà en place dans l'extension. Elle a été essayée sous Linux, où tout suit le même chemin, pas encore sur un vrai clavier de Mac ou de PC.

### 5. La première version publique (faite)

- Écran de premier lancement, qui installe la voix française.
- Guide illustré pour ouvrir l'application malgré l'avertissement de Mac et de Windows.
- Annonce d'une nouvelle version, avec un bouton pour la télécharger. L'installation automatique demande une signature sur Mac.
- Installateurs ajoutés à la même Release que l'extension, avec le même numéro de version.
- README réorganisé : l'application d'un côté, l'extension de l'autre.

**Terminé quand** quelqu'un qui ne connaît pas le projet l'installe et écoute un livre sans aide.

L'accueil télécharge la voix et montre son avancement. Il s'affiche tant que la personne ne l'a pas quitté. Si elle continue sans attendre, la voix s'installe au premier texte en français. Un document ouvert d'un double-clic attend la fin de l'accueil, puis s'ouvre.

Les avertissements du guide ont été relevés sur les machines de GitHub, en ouvrant Ménestrel comme s'il venait d'être téléchargé. Sur Mac, le bouton mis en avant est « Placer dans la corbeille » : le guide insiste sur « Terminé ».

L'annonce compare le numéro de la dernière Release à celui de l'application, une fois par jour au plus. Elle ne paraît que si cette Release contient un installateur pour l'ordinateur, et se désactive dans les réglages.

### 6. Ensuite, selon l'accueil

- Microsoft Store : inscription gratuite pour un particulier, et signature comprise.
- Compte développeur Apple, environ 99 $ par an, si l'application sert vraiment sur Mac.

## Vérifications

- Les tests actuels, communs aux deux cibles.
- Des tests qui lancent la vraie application sur les machines Linux, Mac et Windows de GitHub : ouvrir un PDF, ouvrir un EPUB, avancer d'une phrase, fermer et reprendre.
- Un extrait calculé avec chaque voix, pour mesurer la vitesse sur chaque système.
- À la main, sur de vrais ordinateurs : l'installation, l'avertissement de sécurité, le son, la touche lecture.

## Risques

| Risque | Réponse |
| --- | --- |
| Mac déclare l'application « endommagée » au lieu de proposer de l'ouvrir | Lui donner une signature locale, gratuite, qu'electron-builder sait poser. GitHub la vérifie à chaque construction ; reste à voir ce que dit un Mac après un téléchargement. |
| Gradium change ses conditions | La copie peut être retirée de sa Release. Les réglages permettent toujours d'installer la voix à partir de ses trois fichiers. |
| La voix est trop lente sur un petit ordinateur | C'est parfois limite sur le Mac Intel de GitHub. L'annoncer dans les réglages comme le fait l'extension, essayer le calcul sur la carte graphique. |
| Une faille d'Electron | Mettre Electron à jour à chaque version publiée. |
