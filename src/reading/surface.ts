import type { Sentence } from '../text/sentences';

/** Un document affiché, PDF ou livre, vu par les commandes de lecture. */
export interface Surface {
  /** Vrai tant que l'affichage doit défiler avec la voix. */
  following: boolean;
  /** Surligne la phrase, ou rien. */
  show(sentence: Sentence | null): void;
  scrollTo(sentence: Sentence, always?: boolean): void;
  isVisible(sentence: Sentence): boolean;
  /** Vrai si les endroits de `placeOf` sont des chapitres. */
  readonly hasChapters: boolean;
  /** « Page 3 », « Chapitre 2 ». */
  placeOf(sentence: Sentence): string;
  /** Position dans le texte du caractère affiché à cet endroit de la fenêtre, ou null. */
  offsetAt(x: number, y: number): number | null;
  offsetOf(node: Node, offset: number): number | null;
  /** Où commencer quand rien n'a encore été écouté : le début du texte affiché. */
  firstVisible(): number;
}
