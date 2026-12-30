// Ce que les pages demandent à ce qui les entoure : Chrome pour l'extension, Electron pour
// l'application Ménestrel. Aucune autre partie du code n'appelle l'un ou l'autre directement.

import type { Language } from '../shared/i18n';
import type { FromEngine, ToEngine } from '../shared/protocol';

/** Un fil entre deux pages. */
export interface Link<Sent, Received> {
  send(message: Sent): void;
  onMessage(run: (message: Received) => void): void;
  onClose(run: () => void): void;
}
/** Le fil vu par une page de lecture, puis par le moteur vocal. */
export type EngineLink = Link<ToEngine, FromEngine>;
export type PageLink = Link<FromEngine, ToEngine>;

export interface OpenedFile {
  name: string;
  data: ArrayBuffer | Uint8Array<ArrayBuffer>;
}

/** Ce que seule l'application peut faire. */
export interface Desktop {
  showMini(): void;
  /** Montre cette page dans la fenêtre principale. `behind` : sans la mettre devant les autres. */
  showReader(page: string, behind?: boolean): void;
  /** Ajoute ce fichier aux documents récents du système. */
  addRecent(file: File): void;
  /** Ouvre la page de Windows où choisir l'application de chaque type de fichier. */
  chooseDefault(): void;
  /** Sa version, et le nom du fichier qui installe la suivante sur cet ordinateur. */
  about(): Promise<{ version: string; installer: string }>;
}

export interface Platform {
  /** Le nom affiché par le système pendant l'écoute. */
  name: string;

  /** Réglages, positions et liste des livres : de petites valeurs, gardées d'une fois à l'autre. */
  read<T>(key: string): Promise<T | undefined>;
  write(key: string, value: unknown): Promise<void>;
  onWrite(key: string, run: () => void): void;

  /** L'adresse d'un fichier livré avec les pages. */
  asset(path: string): string;
  /** La langue d'un texte, comme « fr ». `sure` : on peut la croire plutôt que le document. */
  detectLanguage(text: string): Promise<{ language: string; sure: boolean } | null>;
  openSettings(): void;
  /** La langue de l'ordinateur, comme « fr-CA » : l'interface la suit tant qu'aucune n'est choisie. */
  readonly language: string;
  /** Change la langue de ce qui n'est pas dans une page : les menus, ou l'infobulle de l'icône. */
  showLanguage(language: Language): void;

  /**
   * Toutes les pages se succèdent dans une même fenêtre : c'est l'application. La bibliothèque y
   * range aussi les PDF, et l'écoute continue d'une page à l'autre. Dans l'extension, chaque
   * document a son onglet, et s'arrête avec lui.
   */
  oneWindow: boolean;
  desktop?: Desktop;

  /**
   * Le PDF que Chrome confie à la page. Dans l'application, le prochain fichier ouvert depuis
   * l'ordinateur, ou null quand il n'y en a plus.
   */
  openedFile(): Promise<OpenedFile | null>;
  /** Le lecteur de PDF que l'extension remplace. */
  chromeViewer?: {
    open(): void;
    isReplaced(): Promise<boolean>;
    replace(yes: boolean): void;
  };

  /** Côté page : démarre le moteur vocal au besoin, et s'y relie. */
  connectEngine(): Promise<EngineLink>;
  /** Dans l'application : s'y relie seulement s'il tourne déjà. */
  joinEngine?(): Promise<EngineLink | null>;
  /** Côté moteur : une page vient de se relier. */
  onPage(run: (link: PageLink) => void): void;
  /** « Écouter ou mettre en pause », demandé hors de la page. Le moteur répond s'il s'en charge. */
  onToggle(to: 'engine' | 'viewer', run: () => boolean | void): void;
}
