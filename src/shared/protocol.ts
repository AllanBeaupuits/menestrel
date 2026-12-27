// Messages échangés entre une page de lecture (ou les réglages) et le moteur vocal, qui vit
// dans un document invisible commun à tous les onglets : un seul modèle en mémoire.

export type Lang = 'fr' | 'en';

export interface Utterance {
  speech: string;
  pause: number;
}

export type ToEngine =
  | { type: 'load'; doc: string; title: string; lang: Lang; voice: string; rate: number; index: number; sentences: Utterance[] }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'seek'; index: number }
  | { type: 'rate'; rate: number }
  | { type: 'voice'; voice: string };

export type Status = 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'error' | 'released';

export interface FromEngine {
  doc: string;
  status: Status;
  index: number;
  /** Détail à montrer : avancement du téléchargement, ou cause de l'erreur. */
  message?: string;
  /** La voix française n'est pas installée. */
  missingVoice?: boolean;
  /** Secondes de voix produites par seconde de calcul. */
  speed?: number;
}

export const PORT = 'lecture';
/** Diffusé par le raccourci clavier. */
export type Command = { type: 'toggle'; to: 'engine' | 'viewer' };
