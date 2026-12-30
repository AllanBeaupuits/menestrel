// L'anglais des textes écrits dans les pages HTML, retrouvé par le texte français. Un lien ou un
// mot en gras coupe une phrase en plusieurs morceaux : chacun a sa ligne.
// Un essai vérifie qu'il ne manque rien, et que rien ici n'est devenu inutile.

export const ENGLISH: Record<string, string> = {
  // Communs à plusieurs pages
  Actions: 'Actions',
  Bibliothèque: 'Library',
  Chapitres: 'Chapters',
  Écouter: 'Listen',
  'Écouter ou mettre en pause': 'Play or pause',
  Fermer: 'Close',
  'Mini-lecteur': 'Mini player',
  'Mini-lecteur (⇧ ⌘ M)': 'Mini player (⇧ ⌘ M)',
  'Mes livres': 'My books',
  'Phrase précédente': 'Previous sentence',
  'Phrase précédente (←)': 'Previous sentence (←)',
  'Phrase suivante': 'Next sentence',
  'Phrase suivante (→)': 'Next sentence (→)',
  Rechercher: 'Search',
  Réglages: 'Settings',
  'Retirer de la bibliothèque': 'Remove from library',
  'Revenir à la phrase lue': 'Back to the current sentence',
  Télécharger: 'Download',
  Voix: 'Voice',

  // La barre de lecture
  Anglais: 'English',
  Français: 'French',
  Langue: 'Language',
  'Lecture à voix haute': 'Read aloud',
  'Position dans le document': 'Position in the document',
  Vitesse: 'Speed',

  // La page d'un PDF
  Agrandir: 'Zoom in',
  'Agrandir (⌘ +)': 'Zoom in (⌘ +)',
  'Ajuster à la largeur (⌘ 0)': 'Fit to width (⌘ 0)',
  'Ce mot de passe ne convient pas.': 'That password is not correct.',
  'Ce PDF est protégé par un mot de passe.': 'This PDF is protected by a password.',
  'Enregistrer une copie': 'Save a copy',
  'Fermer la recherche': 'Close search',
  'Lecteur de Chrome': 'Chrome viewer',
  'Ouvrir le PDF': 'Open the PDF',
  'Page affichée': 'Current page',
  'Rechercher (⌘ F)': 'Search (⌘ F)',
  'Rechercher dans le PDF': 'Search in the PDF',
  Réduire: 'Zoom out',
  'Réduire (⌘ −)': 'Zoom out (⌘ −)',
  'Résultat précédent': 'Previous result',
  'Résultat suivant': 'Next result',
  'Rouvrir ce PDF dans le lecteur de Chrome, par exemple pour l’imprimer': 'Reopen this PDF in Chrome’s own viewer, for example to print it',
  sur: 'of',

  // La page d'un livre
  Livre: 'Book',
  'Texte plus grand': 'Larger text',
  'Texte plus petit': 'Smaller text',

  // La bibliothèque
  Afficher: 'Show',
  Ajouter: 'Add',
  'Ajouter un livre': 'Add a book',
  Annuler: 'Cancel',
  'Choisir un fichier': 'Choose a file',
  'Choisis un EPUB, ou glisse-le n’importe où sur cette page.': 'Choose an EPUB, or drop it anywhere on this page.',
  'Dépose un PDF ou un livre ici': 'Drop a PDF or a book here',
  'En cours d’écoute': 'Now playing',
  'Le fichier d’origine reste sur ton ordinateur.': 'The original file stays on your computer.',
  Livres: 'Books',
  'Ma bibliothèque': 'My library',
  'Ménestrel en garde une copie et retient où tu t’arrêtes. Le fichier d’origine ne bouge pas.':
    'Ménestrel keeps a copy and remembers where you stop. The original file stays where it is.',
  'PDF et EPUB. Les livres protégés par un verrou numérique (DRM) ne s’ouvrent pas.': 'PDF and EPUB. Books protected by DRM cannot be opened.',
  'Plus tard': 'Later',
  'Rechercher dans ma bibliothèque': 'Search my library',
  Reprendre: 'Resume',
  'Reprendre l’écoute': 'Resume listening',
  Retirer: 'Remove',
  // Le titre du document vient entre les deux.
  'Retirer «': 'Remove',
  '» de ta bibliothèque ?': 'from your library?',
  Tout: 'All',
  'Tous les documents': 'All documents',

  // L'accueil du premier lancement
  'Bienvenue dans Ménestrel': 'Welcome to Ménestrel',
  'C’est à faire une seule fois.': 'This only happens once.',
  'Continuer sans attendre': 'Continue without waiting',
  'Elle s’installera alors au premier texte en français.': 'It will install with your first French text.',
  'La voix est calculée sur ton ordinateur. Tes documents n’en sortent pas, et tout marche sans connexion une fois la voix installée.':
    'The voice is generated on your computer. Your documents never leave it, and everything works offline once the voice is installed.',
  'La voix française s’installe': 'Installing the French voice',
  'lus à voix haute': 'read aloud',
  'Ouvrir ma bibliothèque': 'Open my library',
  Réessayer: 'Try again',
  'Tes PDF et tes livres,': 'Your PDFs and books,',

  // Les réglages : la langue et les voix
  'Réglages du lecteur PDF': 'Lecteur PDF settings',
  'Ouvre un PDF dans Chrome ou un livre depuis': 'Open a PDF in Chrome or a book from',
  'ta bibliothèque': 'your library',
  ', appuie sur Écouter, et suis la phrase surlignée. Tout est calculé sur ton ordinateur : tes documents n’en sortent pas.':
    ', press Listen, and follow the highlighted sentence. Everything runs on your computer: your documents never leave it.',
  'Langue de l’interface': 'Interface language',
  'La voix, elle, suit la langue de chaque document.': 'The voice does not change: it follows the language of each document.',
  'Voix française': 'French voice',
  'Voix anglaise': 'English voice',
  'Elle pèse 75 Mo et reste ensuite disponible hors ligne. Sans rien faire, elle s’installera au premier texte en français.':
    'It takes up 75 MB and then stays available offline. If you do nothing, it will be installed with your first French text.',
  'Elle pèse 65 Mo et reste ensuite disponible hors ligne. Sans rien faire, elle s’installera au premier texte en anglais.':
    'It takes up 65 MB and then stays available offline. If you do nothing, it will be installed with your first English text.',
  'Installer la voix': 'Install the voice',
  'Installer à partir de fichiers téléchargés à la main': 'Install from files you downloaded yourself',
  'Si le téléchargement ne marche pas, connecte-toi à Hugging Face sur': 'If the download does not work, sign in to Hugging Face on',
  'la page de la voix': 'the voice’s page',
  'et clique sur « Agree and access repository ». Télécharge ensuite ces trois fichiers, puis dépose-les ici.':
    'and click “Agree and access repository”. Then download these three files and drop them here.',
  Reçu: 'Received',
  '75 Mo': '75 MB',
  'Choisir les fichiers': 'Choose the files',
  'Écouter un extrait': 'Play a sample',
  Supprimer: 'Delete',
  'Le premier extrait prend quelques secondes, le temps de charger la voix.': 'The first sample takes a few seconds while the voice loads.',
  'Cette voix,': 'This voice,',
  ', est l’œuvre de Gradium. Elle est réservée à un usage non commercial, sous licence': ', is the work of Gradium. It is for non-commercial use only, licensed under',
  'https://creativecommons.org/licenses/by-nc/4.0/deed.fr': 'https://creativecommons.org/licenses/by-nc/4.0/deed.en',

  // Les réglages : la lecture
  Lecture: 'Reading',
  'Aller à l’essentiel': 'Keep to the essentials',
  'Saute les en-têtes, les numéros de page, les notes, le sommaire, la bibliographie, l’intérieur des schémas et les références comme [12], (Dupont, 2019) ou (voir fig. 3).':
    'Skips headers, page numbers, notes, the table of contents, the bibliography, text inside diagrams and references such as [12], (Smith, 2019) or (see fig. 3).',
  'Sauter toutes les parenthèses': 'Skip all parentheses',
  'Passe aussi les précisions entre parenthèses, comme (soit 484 pieds carrés).': 'Also skips details in parentheses, such as (about 484 square feet).',
  'Ouvrir tous les PDF avec cette extension': 'Open all PDFs with this extension',
  'Décoche pour retrouver le lecteur de Chrome sans désinstaller.': 'Uncheck to get Chrome’s viewer back without uninstalling.',

  // Les réglages : l'application
  'Ménestrel lit une copie de tes documents. Tout est calculé sur ton ordinateur : ils n’en sortent pas.':
    'Ménestrel reads a copy of your documents. Everything runs on your computer: they never leave it.',
  'Double-clic': 'Double-click',
  'Ouvrir d’un double-clic': 'Open with a double-click',
  'D’un clic droit sur un PDF ou un EPUB, « Ouvrir avec » propose déjà Ménestrel. Pour qu’il s’ouvre à chaque double-clic, c’est à toi de le choisir :':
    'When you right-click a PDF or an EPUB, “Open with” already offers Ménestrel. To have it open on every double-click, you need to choose it yourself:',
  'Dans le Finder, sélectionne un EPUB ou un PDF, puis choisis « Lire les informations » dans le menu Fichier.':
    'In the Finder, select an EPUB or a PDF, then choose “Get Info” from the File menu.',
  'Sous « Ouvrir avec », choisis Ménestrel.': 'Under “Open with”, choose Ménestrel.',
  'Clique sur « Tout modifier ». Tous les fichiers du même type s’ouvriront dans Ménestrel.': 'Click “Change All”. Every file of that type will open in Ménestrel.',
  'Dans les réglages de Windows, choisis Ménestrel à côté de .epub, et de .pdf si tu veux aussi y lire tes PDF.':
    'In Windows settings, choose Ménestrel next to .epub, and next to .pdf if you want to read your PDFs there too.',
  'Ouvrir les réglages de Windows': 'Open Windows settings',
  'Nouvelles versions': 'New versions',
  'Me prévenir quand une nouvelle version sort': 'Tell me when a new version is released',
  'Ménestrel demande à GitHub le numéro de la dernière, une fois par jour au plus. Rien sur toi ni sur tes documents n’est envoyé.':
    'Ménestrel asks GitHub for the latest version number, once a day at most. Nothing about you or your documents is sent.',

  // Les réglages : les raccourcis
  Raccourcis: 'Shortcuts',
  'Écouter ou mettre en pause, même depuis un autre onglet': 'Play or pause, even from another tab',
  'Ajouter un document': 'Add a document',
  'Mini-lecteur, toujours au premier plan': 'Mini player, always on top',
  '+ clic': '+ click',
  'Lire à partir de la phrase cliquée': 'Read from the sentence you click',
  Espace: 'Space',
  'Pause et reprise, une fois l’écoute commencée': 'Pause and resume, once listening has started',
  'Phrase précédente ou suivante, une fois l’écoute commencée': 'Previous or next sentence, once listening has started',
};
