// La langue des menus. Les pages gardent la leur dans localStorage, illisible d'ici : une copie
// attend donc le prochain démarrage dans le dossier de l'application. Tant qu'aucune n'est choisie,
// c'est d'ici aussi que les pages apprennent celle de l'ordinateur.

import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { language, useLanguage } from '../src/shared/i18n';

const file = () => join(app.getPath('userData'), 'langue');

export function recallLanguage(): void {
  let chosen: string | undefined;
  try {
    chosen = readFileSync(file(), 'utf8');
  } catch {
    // Jamais choisie.
  }
  useLanguage(chosen, app.getPreferredSystemLanguages()[0] ?? '');
}

export function keepLanguage(chosen: unknown): void {
  useLanguage(chosen);
  writeFileSync(file(), language);
}
