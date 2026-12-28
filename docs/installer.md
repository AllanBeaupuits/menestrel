# Installer Ménestrel

Ménestrel est gratuit et n'est pas signé : Apple et Microsoft font payer cette signature. La première fois, ton ordinateur prévient donc qu'il ne le connaît pas. Voici comment l'ouvrir quand même. C'est à faire une seule fois par version.

Télécharge-le seulement depuis [la page des versions](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest) de ce dépôt.

- [Sur Mac](#sur-mac)
- [Sur Windows](#sur-windows)
- [Les voix](#les-voix)
- [Passer à une nouvelle version](#passer-à-une-nouvelle-version)
- [Désinstaller](#désinstaller)

## Sur Mac

**1. Télécharge la version de ton Mac.** Pour savoir laquelle, ouvre le menu Pomme > « À propos de ce Mac ».

- La ligne « Puce » dit Apple M1, M2 ou plus : [Menestrel-Mac-Apple.dmg](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Mac-Apple.dmg)
- La ligne « Processeur » dit Intel : [Menestrel-Mac-Intel.dmg](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Mac-Intel.dmg)

**2. Ouvre le fichier téléchargé, puis glisse Ménestrel dans Applications.**

<img src="installer/mac-1-applications.png" width="570" alt="L'icône de Ménestrel à glisser sur le dossier Applications">

**3. Ouvre Ménestrel depuis tes applications.** Ton Mac refuse. Clique sur « Terminé », et surtout pas sur « Placer dans la corbeille ».

<img src="installer/mac-2-termine.png" width="570" alt="L'avertissement du Mac, avec le bouton Terminé entouré">

**4. Ouvre Réglages Système > « Confidentialité et sécurité ».** Descends jusqu'à « Sécurité » et clique sur « Ouvrir quand même ». Ce bouton disparaît au bout d'un moment : s'il n'est plus là, recommence l'étape 3.

<img src="installer/mac-3-ouvrir-quand-meme.png" width="570" alt="Les réglages du Mac, avec le bouton Ouvrir quand même entouré">

**5. Confirme** avec « Ouvrir quand même », puis avec ton mot de passe ou ton empreinte si ton Mac les demande. Ménestrel s'ouvre, et s'ouvrira ensuite normalement.

## Sur Windows

**1. Télécharge** [Menestrel-Windows.exe](https://github.com/AllanBeaupuits/lecteur-pdf/releases/latest/download/Menestrel-Windows.exe). Si ton navigateur hésite, choisis de conserver le fichier.

**2. Ouvre le fichier téléchargé.** Windows t'arrête. Clique sur « Informations complémentaires ».

<img src="installer/windows-1-informations.png" width="570" alt="L'avertissement de Windows, avec le lien Informations complémentaires entouré">

**3. Clique sur « Exécuter quand même ».** Ménestrel s'installe et s'ouvre tout seul.

<img src="installer/windows-2-executer.png" width="570" alt="Le même avertissement, avec le bouton Exécuter quand même entouré">

Sur un ordinateur géré par une école ou une entreprise, ce bouton peut manquer : seul l'administrateur peut alors autoriser l'installation.

## Les voix

Au premier lancement, la voix française s'installe toute seule (75 Mo). Tu peux continuer sans attendre : elle s'installera alors au premier texte en français. La voix anglaise fait de même au premier texte en anglais.

La voix française est l'œuvre de Gradium, qui la réserve à un usage non commercial.

Si le téléchargement ne marche pas, les réglages permettent de l'installer à partir de fichiers téléchargés à la main.

## Passer à une nouvelle version

Ménestrel te prévient quand une nouvelle version sort. Télécharge-la, quitte Ménestrel, puis installe-la comme la première fois. Sur Mac, accepte de remplacer l'ancienne. Ta bibliothèque, tes positions de lecture et tes voix restent en place.

## Désinstaller

- **Mac** : glisse Ménestrel d'Applications vers la corbeille. Pour effacer aussi ta bibliothèque et les voix, supprime le dossier `~/Library/Application Support/Ménestrel`.
- **Windows** : Paramètres > Applications > Applications installées > Ménestrel > Désinstaller. Pour effacer aussi ta bibliothèque et les voix, supprime le dossier `%APPDATA%\Ménestrel`.
