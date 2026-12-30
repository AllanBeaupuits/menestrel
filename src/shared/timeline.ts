// Où en est l'écoute d'un document, dit sans lui : la phrase, le chapitre, le temps restant.

import { t } from './i18n';
import type { Lang, Utterance } from './protocol';

/** Débit moyen de la voix à vitesse 1. */
const CHARS_PER_SECOND = 15;

/** Un chapitre ou une page, à partir de la phrase où il commence. */
export interface Place {
  from: number;
  label: string;
}

export interface Outline {
  /** Position de chaque phrase dans le texte du document, et ce qu'on en montre. */
  starts: number[];
  texts: string[];
  places: Place[];
  /** Les endroits sont des chapitres : le temps restant dans chacun a un sens. */
  chapters: boolean;
}

export interface Moment {
  /** Position dans le texte du document. */
  at: number;
  /** Part déjà écoutée, entre 0 et 1. */
  share: number;
  lang: Lang;
  phrase: string;
  /** Les premiers mots de la phrase suivante. */
  next: string;
  place: string;
  /** Secondes d'écoute restantes à vitesse 1, dans le document puis dans le chapitre. */
  left: number;
  chapterLeft?: number;
}

export class Timeline {
  /** Secondes restantes à partir de chaque phrase, et 0 après la dernière. */
  readonly #left: number[];

  constructor(sentences: readonly Utterance[], private readonly outline: Outline, private readonly lang: Lang) {
    this.#left = new Array(sentences.length + 1).fill(0);
    for (let i = sentences.length - 1; i >= 0; i--) this.#left[i] = this.#left[i + 1]! + sentences[i]!.speech.length / CHARS_PER_SECOND;
  }

  at(index: number): Moment {
    const { starts, texts, places, chapters } = this.outline;
    const here = places.findLastIndex(({ from }) => from <= index);
    const left = this.#left[index]!;
    return {
      at: starts[index]!,
      share: index / Math.max(1, starts.length - 1),
      lang: this.lang,
      phrase: texts[index]!,
      next: firstWords(texts[index + 1] ?? ''),
      place: places[here]?.label ?? '',
      left,
      ...(chapters && { chapterLeft: left - this.#left[places[here + 1]?.from ?? starts.length]! }),
    };
  }
}

function firstWords(text: string): string {
  const start = /^.{0,28}\S(?=\s)/.exec(text)?.[0];
  return start ? `${start}…` : text;
}

/** « Chapitre I, encore 21 min » : le temps du chapitre ou, à défaut, du document. */
export function whereIs({ place, left, chapterLeft }: Pick<Moment, 'place' | 'left' | 'chapterLeft'>, rate: number): string {
  const time = duration((chapterLeft ?? left) / rate);
  return t(`${place}, encore ${time}`, `${place}, ${time} left`);
}

/** Le temps restant, seul sur sa ligne. */
export const timeLeft = (seconds: number) => t(`Encore ${duration(seconds)}`, `Time left: ${duration(seconds)}`);

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return t('moins d’une minute', 'less than a minute');
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}
