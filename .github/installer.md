**Installer Ménestrel**

| Ton ordinateur | Fichier |
| --- | --- |
| Mac avec une puce Apple (M1 ou plus récent) | `Menestrel-Mac-Apple.dmg` |
| Mac Intel | `Menestrel-Mac-Intel.dmg` |
| Windows | `Menestrel-Windows.exe` |

Au premier lancement, ton ordinateur prévient qu'il ne connaît pas Ménestrel. Sur Mac, ne choisis pas « Placer dans la corbeille ». Le [guide illustré](https://github.com/AllanBeaupuits/lecteur-pdf/blob/main/docs/installer.md) montre où cliquer.

**Installer l'extension Chrome**

1. Télécharge `lecteur-pdf.zip` ci-dessous, et non « Source code », qui ne contient que le code source.
2. Décompresse-le dans un dossier que tu garderas. Sous Windows : clic droit, puis « Extraire tout ».
3. Dans `chrome://extensions`, active le mode développeur, puis « Charger l'extension non empaquetée » et choisis ce dossier.
4. La page de réglages s'ouvre : appuie sur « Installer la voix ».

Il faut Chrome 151 ou plus récent. Pour mettre l'extension à jour, remplace le contenu du dossier par celui du nouveau zip, puis clique sur sa flèche de rechargement dans `chrome://extensions`.

La voix française est [Phonon 40M](https://huggingface.co/gradium/phonon-40m-fr), de Gradium, sous licence [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.fr) : elle est réservée à un usage non commercial. Les voix et tes positions de lecture sont conservées d'une version à l'autre.
