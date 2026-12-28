// Les seules actions que les pages de l'application peuvent demander à l'ordinateur.
// Écrites dans app/pont.ts, elles arrivent aux pages sous le nom `window.pont`.

import type { EngineLink, OpenedFile, PageLink } from './types';

export interface Bridge {
  /** Le contenu du fichier que la personne a choisi, ou null s'il a disparu. */
  openedFile(): Promise<OpenedFile | null>;
  openFile(file: File): void;
  connectEngine(): EngineLink;
  onPage(run: (link: PageLink) => void): void;
  onToggle(run: () => void): void;
}

declare global {
  interface Window {
    pont: Bridge;
  }
}
