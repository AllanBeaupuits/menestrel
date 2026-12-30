// Les seules actions que les pages de l'application peuvent demander à l'ordinateur.
// Écrites dans app/pont.ts, elles arrivent aux pages sous le nom `window.pont`.

import type { Language } from '../shared/i18n';
import type { Desktop, EngineLink, OpenedFile, PageLink } from './types';

export interface Bridge extends Desktop {
  /** Le prochain fichier ouvert depuis l'ordinateur, ou null. */
  openedFile(): Promise<OpenedFile | null>;
  engineRuns(): Promise<boolean>;
  /** Démarre le moteur vocal au besoin. */
  connectEngine(): EngineLink;
  onPage(run: (link: PageLink) => void): void;
  onToggle(run: () => void): void;
  /** Celle des menus à l'ouverture de la fenêtre : la langue choisie, sinon celle de l'ordinateur. */
  language: string;
  /** Change la langue des menus, et la garde pour le prochain démarrage. */
  showLanguage(language: Language): void;
}

declare global {
  interface Window {
    pont: Bridge;
  }
}
