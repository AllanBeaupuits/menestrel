// Les seules actions que les pages de l'application peuvent demander à l'ordinateur.
// Écrites dans app/pont.ts, elles arrivent aux pages sous le nom `window.pont`.

import type { EngineLink, OpenedFile, PageLink } from './types';

export interface Bridge {
  /** Le fichier que la personne vient de choisir par le menu, une seule fois. */
  openedFile(): Promise<OpenedFile | null>;
  engineRuns(): Promise<boolean>;
  /** Démarre le moteur vocal au besoin. */
  connectEngine(): EngineLink;
  onPage(run: (link: PageLink) => void): void;
  onToggle(run: () => void): void;
}

declare global {
  interface Window {
    pont: Bridge;
  }
}
