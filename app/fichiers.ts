// Les fichiers venus de l'ordinateur : double-clic, « Ouvrir avec », documents récents, menu.
// Ils attendent ici que la bibliothèque vienne les chercher, un par un.

import { app, dialog } from 'electron';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { t } from '../src/shared/i18n';

const waiting: string[] = [];
/** La bibliothèque est en train de les ranger : la recharger lui ferait perdre celui en cours. */
let taking = false;
let soon: NodeJS.Timeout | undefined;

/** Les documents donnés au lancement. Sur Mac, ils arrivent plutôt par « open-file ». */
export const inCommand = (words: string[], folder = process.cwd()) =>
  words.filter((word) => /\.(?:pdf|epub)$/i.test(word)).map((path) => resolve(folder, path));

/** Garde ces fichiers, puis appelle la bibliothèque. Plusieurs peuvent arriver coup sur coup. */
export function receive(paths: string[], callLibrary: () => void): void {
  waiting.push(...paths);
  clearTimeout(soon);
  soon = setTimeout(() => waiting.length && !taking && callLibrary(), 50);
}

export async function choose(): Promise<string[]> {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: t('PDF et livres EPUB', 'PDFs and EPUB books'), extensions: ['pdf', 'epub'] }],
  });
  return filePaths;
}

/** Le prochain fichier, ou null quand il n'y en a plus. */
export async function next() {
  const path = waiting.shift();
  taking = path !== undefined;
  if (path === undefined) return null;
  const data = await readFile(path);
  app.addRecentDocument(path);
  return { name: basename(path), data };
}

/** La page qui les rangeait n'est plus là. */
export const pageLeft = () => (taking = false);
