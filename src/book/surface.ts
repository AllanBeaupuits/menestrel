import type { Surface } from '../reading/surface';
import { t } from '../shared/i18n';
import type { Sentence } from '../text/sentences';
import type { TocEntry } from './epub';
import type { BookText, BookView, TextRun } from './render';

interface Place {
  entry: TocEntry;
  /** Position dans le texte lu. */
  start: number;
}

/** Le livre affiché, tel que les commandes de lecture le manipulent. */
export class BookSurface implements Surface {
  following = true;
  /** Prévenu quand la phrase lue change. */
  onShow: (sentence: Sentence | null) => void = () => {};
  #runs: TextRun[] = [];
  #byNode = new Map<Node, TextRun>();
  #places: Place[] = [];
  #length = 1;

  constructor(
    private readonly container: HTMLElement,
    private readonly view: BookView,
    private readonly toc: TocEntry[],
  ) {}

  setText({ runs, text }: BookText): void {
    this.#runs = runs;
    this.#length = Math.max(1, text.length);
    this.#byNode = new Map(runs.map((run) => [run.node, run]));
    this.#places = this.toc
      .flatMap((entry) => {
        const element = this.view.element(entry.target);
        return element ? [{ entry, start: this.#startOf(element) }] : [];
      })
      .sort((a, b) => a.start - b.start);
  }

  get places(): readonly Place[] {
    return this.#places;
  }

  /** Début du premier texte lu dans cet élément, ou après lui. */
  #startOf(element: Element): number {
    let lo = 0;
    let hi = this.#runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const relation = element.compareDocumentPosition(this.#runs[mid]!.node);
      if (relation & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY)) hi = mid;
      else lo = mid + 1;
    }
    return this.#runs[lo]?.start ?? this.#length;
  }

  get hasChapters(): boolean {
    return this.#places.length > 0;
  }

  placeAt(offset: number): Place | undefined {
    return this.#places.findLast((place) => place.start <= offset);
  }

  placeOf({ start }: Sentence): string {
    const place = this.placeAt(start);
    if (place) return place.entry.label;
    const percent = Math.round((start / this.#length) * 100);
    return this.#places.length ? t('Début', 'Beginning') : t(`${percent} %`, `${percent}%`);
  }

  #ranges(sentence: Sentence): Range[] {
    let lo = 0;
    let hi = this.#runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.#runs[mid]!.end <= sentence.start) lo = mid + 1;
      else hi = mid;
    }
    const ranges: Range[] = [];
    for (let i = lo; i < this.#runs.length && this.#runs[i]!.start < sentence.end; i++) {
      const { node, start, end } = this.#runs[i]!;
      const range = document.createRange();
      range.setStart(node, Math.max(0, sentence.start - start));
      range.setEnd(node, Math.min(end, sentence.end) - start);
      ranges.push(range);
    }
    return ranges;
  }

  show(sentence: Sentence | null): void {
    CSS.highlights.delete('phrase');
    this.onShow(sentence);
    if (!sentence) return;
    CSS.highlights.set('phrase', new Highlight(...this.#ranges(sentence)));
    if (this.following) this.scrollTo(sentence);
  }

  #box(sentence: Sentence): { top: number; bottom: number } | null {
    const rects = this.#ranges(sentence).flatMap((range) => [...range.getClientRects()]).filter((r) => r.height > 0);
    if (!rects.length) return null;
    const { top } = this.container.getBoundingClientRect();
    return { top: Math.min(...rects.map((r) => r.top)) - top, bottom: Math.max(...rects.map((r) => r.bottom)) - top };
  }

  scrollTo(sentence: Sentence, always = false): void {
    const box = this.#box(sentence);
    if (!box) return;
    const height = this.container.clientHeight;
    if (!always && box.top > 0.08 * height && box.bottom < 0.8 * height) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const far = Math.abs(box.top) > 3 * height;
    this.container.scrollBy({ top: box.top - 0.28 * height, behavior: calm || far ? 'instant' : 'smooth' });
  }

  isVisible(sentence: Sentence): boolean {
    const box = this.#box(sentence);
    return box !== null && box.bottom > 0 && box.top < this.container.clientHeight;
  }

  offsetAt(x: number, y: number): number | null {
    const caret = document.caretPositionFromPoint(x, y);
    return caret ? this.offsetOf(caret.offsetNode, caret.offset) : null;
  }

  offsetOf(node: Node, offset: number): number | null {
    const run = this.#byNode.get(node);
    if (run) return run.start + Math.min(offset, run.end - run.start);
    const element = node instanceof Element ? (node.childNodes[offset] ?? node) : node;
    if (!this.container.contains(element)) return null;
    // Une note ou un numéro de page, que la voix saute : on part de ce qui suit.
    return this.#startOf(element instanceof Element ? element : (element.parentElement ?? this.container));
  }

  firstVisible(): number {
    return this.container.scrollTop < 40 ? 0 : (this.visibleFrom(0) ?? 0);
  }

  /** Position du premier texte affiché sous cette hauteur de la fenêtre, de 0 à 1. */
  visibleFrom(height: number): number | null {
    const box = this.container.getBoundingClientRect();
    for (let y = box.top + 24 + height * box.height; y < box.bottom; y += 16) {
      const caret = document.caretPositionFromPoint(box.left + box.width / 2, y);
      const run = caret && this.#byNode.get(caret.offsetNode);
      if (run) return run.start + Math.min(caret.offset, run.end - run.start);
    }
    return null;
  }

  /** Fait un changement de mise en page en gardant sous les yeux le même passage. */
  keepPlace(change: () => void): void {
    const at = this.visibleFrom(0);
    const top = (offset: number) => {
      const run = this.#runs[this.#runs.findLastIndex((r) => r.start <= offset)];
      if (!run) return 0;
      const range = document.createRange();
      range.setStart(run.node, Math.min(offset - run.start, run.node.length));
      return range.getBoundingClientRect().top;
    };
    const before = at === null ? 0 : top(at);
    change();
    if (at !== null) this.container.scrollBy({ top: top(at) - before, behavior: 'instant' });
  }
}
