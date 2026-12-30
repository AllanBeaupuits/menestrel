<div align="center">

<img src="docs/logo/logo.svg" width="96" alt="">

# Ménestrel

**Écoute tes PDF et tes livres, avec une voix naturelle calculée sur ton ordinateur.**

[![Essais](https://github.com/AllanBeaupuits/menestrel/actions/workflows/application.yml/badge.svg?branch=main)](https://github.com/AllanBeaupuits/menestrel/actions/workflows/application.yml)
[![Version](https://img.shields.io/github/v/release/AllanBeaupuits/menestrel?label=version&color=1d2a44)](https://github.com/AllanBeaupuits/menestrel/releases/latest)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-1d2a44)](LICENSE)

[Télécharger](#télécharger) · [Extension Chrome](#lextension-chrome) · [Choix techniques](docs/technique.md) · [Contribuer](CONTRIBUTING.md)

</div>

![Ménestrel lit un livre, la phrase en cours est surlignée et le mini-lecteur la montre aussi](docs/menestrel.png)

> **In English.** Ménestrel reads PDFs and EPUB books aloud with a natural neural voice that runs entirely on your computer. Free app for Mac and Windows, with a Chrome extension. It reads French and English. The interface starts in French: to switch it to English, open the settings (**Réglages**, the sliders icon) and pick **English** at the top.

- **Une voix agréable**, en français et en anglais. La langue est reconnue toute seule.
- **Rien ne quitte ton ordinateur.** Ni compte, ni abonnement, ni mesure d'usage.
- **La phrase lue est surlignée** et la page défile. Un clic sur une phrase y amène la voix.
- **Une lecture sans bruit** : les en-têtes, numéros de page, notes, bibliographies et références comme `[12]` ou `(Dupont, 2019)` sont sautés.
- **La reprise au bon endroit** : chaque document retient la phrase où tu t'es arrêté.
- **Un mini-lecteur** reste au premier plan pendant que tu fais autre chose.

![La bibliothèque : reprendre l'écoute, puis les livres et les PDF avec leur avancement](docs/bibliotheque.png)

## Télécharger

| Ton ordinateur | Fichier |
| --- | --- |
| Windows | [Menestrel-Windows.exe](https://github.com/AllanBeaupuits/menestrel/releases/latest/download/Menestrel-Windows.exe) |
| Mac avec une puce Apple (M1 ou plus récent) | [Menestrel-Mac-Apple.dmg](https://github.com/AllanBeaupuits/menestrel/releases/latest/download/Menestrel-Mac-Apple.dmg) |
| Mac Intel | [Menestrel-Mac-Intel.dmg](https://github.com/AllanBeaupuits/menestrel/releases/latest/download/Menestrel-Mac-Intel.dmg) |

La première fois, ton ordinateur prévient qu'il ne connaît pas Ménestrel. Le **[guide illustré](docs/installer.md)** montre où cliquer. La voix française s'installe ensuite toute seule (75 Mo).

## L'extension Chrome

La même lecture existe dans Chrome, sous le nom de **Lecteur PDF**. L'extension s'ouvre à la place du lecteur habituel, pour les PDF en ligne comme pour tes fichiers, et garde tes livres EPUB dans une petite bibliothèque.

![Un PDF lu dans Chrome, avec la phrase en cours surlignée](docs/apercu.png)

Elle s'installe à la main, en trois étapes : [installer et utiliser l'extension](docs/extension.md).

## Raccourcis

| Touche | Effet |
| --- | --- |
| `Alt P` (`⌥ P` sur Mac) | Écouter ou mettre en pause. Dans Chrome, même depuis un autre onglet |
| `Alt` + clic (`⌥` + clic) | Lire à partir de la phrase cliquée |
| `Espace` | Pause et reprise, une fois l'écoute commencée |
| `←` `→` | Phrase précédente ou suivante, une fois l'écoute commencée |
| `Ctrl O` (`⌘ O`) | Ménestrel : ajouter un document |
| `Ctrl Maj M` (`⇧ ⌘ M`) | Ménestrel : ouvrir le mini-lecteur |

## Limites connues

- Les PDF scannés n'ont pas de texte : il faudrait ajouter une reconnaissance de caractères.
- Les livres protégés par un verrou numérique (DRM) et les formats Kindle (AZW, MOBI) ne s'ouvrent pas.
- Les formules et les tableaux sont lus tels quels, donc mal.
- Sur un Mac Intel un peu ancien, la voix peut être hachée. Les réglages mesurent sa vitesse.

Un problème ou une idée ? [Dis-le ici](https://github.com/AllanBeaupuits/menestrel/issues/new/choose).

## Confidentialité

Aucun document ne quitte l'ordinateur. Les voix sont téléchargées depuis GitHub et Hugging Face, puis gardées sur l'ordinateur. La liste des timbres est relue une fois par semaine au plus. Ménestrel demande aussi à GitHub, une fois par jour au plus, s'il existe une nouvelle version : cela se désactive dans les réglages.

## Licences

Le code est sous [licence MIT](LICENSE) : tu peux le réutiliser et le modifier en gardant la mention d'auteur. Les voix et les bibliothèques ont chacune la leur.

| Élément | Licence |
| --- | --- |
| Voix française, [Phonon 40M](https://huggingface.co/gradium/phonon-40m-fr) de Gradium | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.fr), **usage non commercial**. Copie sans modification dans la Release [voix-francaise](https://github.com/AllanBeaupuits/menestrel/releases/tag/voix-francaise) |
| Voix anglaise, [Phonon 31M](https://huggingface.co/gradium/phonon-31m-en) de Gradium | Apache 2.0 |
| [phonon-tts](https://www.npmjs.com/package/phonon-tts) | MIT ou Apache 2.0 |
| [pdf.js](https://github.com/mozilla/pdf.js) | Apache 2.0 |
| [Electron](https://github.com/electron/electron), [fflate](https://github.com/101arrowz/fflate), [franc](https://github.com/wooorm/franc) | MIT |
