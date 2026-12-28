// Messages échangés entre une page de lecture (ou les réglages) et le moteur vocal, qui vit
// dans une page invisible commune à toutes les autres : un seul modèle en mémoire.

import type { Moment, Outline } from './timeline';

export type Lang = 'fr' | 'en';

export interface Utterance {
  speech: string;
  pause: number;
}

export interface Load {
  type: 'load';
  doc: string;
  title: string;
  lang: Lang;
  voice: string;
  rate: number;
  index: number;
  sentences: Utterance[];
  /** De quoi montrer et garder la position. Absent pour un extrait de voix. */
  outline?: Outline;
  /** L'écoute continue quand la page se ferme, jusqu'à ce qu'une autre la rejoigne. */
  stays?: boolean;
}

export type ToEngine =
  | Load
  /** Suivre l'écoute en cours, lancée par une autre page. Le moteur répond toujours. */
  | { type: 'join' }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'stop' }
  | { type: 'seek'; index: number }
  | { type: 'rate'; rate: number }
  | { type: 'voice'; voice: string };

export type Status = 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'error' | 'released';
export const isRunning = (status: Status) => status === 'playing' || status === 'buffering' || status === 'loading';

export interface FromEngine {
  /** Vide quand le moteur n'a rien à lire. */
  doc: string;
  status: Status;
  index: number;
  /** Nombre de phrases du document. */
  count: number;
  moment?: Moment;
  /** Détail à montrer : avancement du téléchargement, ou cause de l'erreur. */
  message?: string;
  /** La voix française n'est pas installée. */
  missingVoice?: boolean;
  /** Secondes de voix produites par seconde de calcul. */
  speed?: number;
}

/** Diffusé par le raccourci clavier de l'extension. */
export type Command = { type: 'toggle'; to: 'engine' | 'viewer' };
