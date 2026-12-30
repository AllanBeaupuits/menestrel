# Contribuer

Merci de ton intérêt. Signaler un problème aide déjà beaucoup : [ouvre un signalement](https://github.com/AllanBeaupuits/menestrel/issues/new/choose), avec le système et la version utilisés.

Pour une modification importante, ouvre d'abord un signalement : on en parle avant que tu y passes du temps. Les [choix techniques](docs/technique.md) expliquent comment le code est organisé.

## Mettre en place

Il faut Node 22 ou plus récent.

```bash
npm install
npm test         # reconstruction du texte, phrases, livres, son
npm run check    # types
```

### L'extension

```bash
npm run build    # construit dans dist, le dossier à charger dans Chrome
npm run watch    # reconstruit à chaque modification
npm run zip      # archive de l'extension
```

### L'application

```bash
npm run app       # construit Ménestrel et le lance
npm run test:app  # l'essaie comme une personne, après npm run build:app
```

À chaque modification, l'action « Application » l'essaie sur Mac, Windows et Linux, et garde ses installateurs deux semaines en bas de sa page.

## Conventions

- Les textes affichés, les commentaires et les messages de commit sont en français, le code en anglais.
- Un texte affiché a toujours sa version anglaise : à côté du français avec `t('…', '…')` dans le code, dans `src/shared/english.ts` pour une page HTML. `npm test` signale celles qui manquent dans les pages.
- Un commentaire explique pourquoi, pas ce que le code dit déjà.
- L'extension et l'application doivent marcher toutes les deux après chaque modification.

## Publier une version

L'extension et Ménestrel sortent ensemble, avec le même numéro.

1. Raconte ce qui change dans `.github/nouveautes.md`.
2. Change `version` dans `public/manifest.json`.
3. Pousse sur `main` : GitHub essaie tout, construit les installateurs et l'extension, puis crée la [Release](https://github.com/AllanBeaupuits/menestrel/releases).

Le même travail se lance à la main depuis l'onglet Actions, « Publier », « Run workflow ». Depuis une autre branche, il fait tout sauf publier.
