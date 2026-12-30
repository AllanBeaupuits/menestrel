// La langue des menus. Les pages gardent la leur dans localStorage, illisible d'ici : une copie
// attend donc le prochain démarrage dans le dossier de l'application.

import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { language, useLanguage } from '../src/shared/i18n';

const file = () => join(app.getPath('userData'), 'langue');

export function recallLanguage(): void {
  try {
    useLanguage(readFileSync(file(), 'utf8'));
  } catch {
    // Jamais choisie : le français.
  }
}

export function keepLanguage(chosen: unknown): void {
  useLanguage(chosen);
  writeFileSync(file(), language);
}
