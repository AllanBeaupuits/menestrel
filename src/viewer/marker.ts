import type { Surface } from '../reading/surface';
import type { DocText, RawPage, Run } from '../text/layout';
import type { Sentence } from '../text/sentences';
import type { PdfView } from './pdf';

/** Le surligneur : marque la phrase lue sur la page, suit la lecture, et retrouve une phrase cliquée. */
export class Marker implements Surface {
  #current: Sentence | null = null;
  /** Vrai tant que la page doit défiler avec la voix. */
  following = true;
  readonly hasChapters = false;

  constructor(
    private readonly view: PdfView,
    private readonly pages: RawPage[],
    private doc: DocText,
  ) {
    // Une page redessinée (zoom, défilement) perd son surlignage.
    view.bus.on('textlayerrendered', ({ pageNumber }: { pageNumber: number }) => {
      if (this.#current && this.#runs(this.#current).some((r) => r.page === pageNumber - 1)) this.#draw();
    });
  }

  setDocument(doc: DocText): void {
    this.doc = doc;
  }

  show(sentence: Sentence | null): void {
    this.#current = sentence;
    this.#draw();
    if (sentence && this.following) this.scrollTo(sentence);
  }

  #runs(sentence: Sentence): Run[] {
    const { runs } = this.doc;
    let lo = 0;
    let hi = runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (runs[mid]!.end <= sentence.start) lo = mid + 1;
      else hi = mid;
    }
    const out: Run[] = [];
    for (let i = lo; i < runs.length && runs[i]!.start < sentence.end; i++) out.push(runs[i]!);
    return out;
  }

  #draw(): void {
    for (const old of this.view.container.querySelectorAll('.surlignage')) old.remove();
    const sentence = this.#current;
    if (!sentence) return;
    const byPage = Map.groupBy(this.#runs(sentence), (r) => r.page);
    for (const [page, runs] of byPage) {
      const element = this.view.pageElement(page);
      const spans = this.view.textSpans(page);
      if (!element || !spans.length) continue;
      const frame = element.querySelector('.canvasWrapper')?.getBoundingClientRect();
      if (!frame?.width) continue;
      const rects = runs.flatMap((run) => {
        const from = Math.max(0, sentence.start - run.start) + run.offset;
        const to = Math.min(run.end, sentence.end) - run.start + run.offset;
        const span = spans[run.item];
        return span ? rectsOf(span, from, to) : [];
      });
      const layer = document.createElement('div');
      layer.className = 'surlignage';
      for (const r of mergeLines(rects)) {
        const stroke = document.createElement('i');
        const pad = (r.bottom - r.top) * 0.08;
        stroke.style.cssText =
          `left:${((r.left - frame.left - pad * 2) / frame.width) * 100}%;top:${((r.top - frame.top - pad) / frame.height) * 100}%;` +
          `width:${((r.right - r.left + pad * 4) / frame.width) * 100}%;height:${((r.bottom - r.top + pad * 2) / frame.height) * 100}%`;
        layer.append(stroke);
      }
      // Entre l'image de la page et la couche de texte, pour ne pas gêner la sélection.
      element.querySelector('.canvasWrapper')!.after(layer);
    }
  }

  /** Amène la phrase dans le tiers haut de la fenêtre, si elle n'est pas déjà bien visible. */
  scrollTo(sentence: Sentence, always = false): void {
    const run = this.#runs(sentence)[0];
    const element = run && this.view.pageElement(run.page);
    if (!run || !element) return;
    const page = this.pages[run.page]!;
    const { container } = this.view;
    const y = element.offsetTop + (page.items[run.item]!.y / page.height) * element.clientHeight;
    const seen = (y - container.scrollTop) / container.clientHeight;
    if (!always && seen > 0.1 && seen < 0.68) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const far = Math.abs(seen) > 3;
    container.scrollTo({ top: y - container.clientHeight * 0.3, behavior: calm || far ? 'instant' : 'smooth' });
  }

  placeOf(sentence: Sentence): string {
    return `Page ${(this.#runs(sentence)[0]?.page ?? 0) + 1}`;
  }

  firstVisible(): number {
    const page = this.view.viewer.currentPageNumber - 1;
    return page > 0 ? (this.doc.runs.find((r) => r.page >= page)?.start ?? 0) : 0;
  }

  isVisible(sentence: Sentence): boolean {
    const run = this.#runs(sentence)[0];
    const element = run && this.view.pageElement(run.page);
    if (!run || !element) return false;
    const page = this.pages[run.page]!;
    const y = element.offsetTop + (page.items[run.item]!.y / page.height) * element.clientHeight - this.view.container.scrollTop;
    return y > 0 && y < this.view.container.clientHeight;
  }

  /** Position dans le texte du caractère affiché à cet endroit de la fenêtre, ou null. */
  offsetAt(x: number, y: number): number | null {
    const caret = document.caretPositionFromPoint(x, y);
    return caret ? this.offsetOf(caret.offsetNode, caret.offset) : null;
  }

  /** Position dans le texte d'un point de la page affichée (début de sélection, curseur). */
  offsetOf(node: Node, offset: number): number | null {
    const element = node instanceof Element ? node : node.parentElement;
    const pageElement = element?.closest<HTMLElement>('.page');
    if (!element?.closest('.textLayer') || !pageElement) return null;
    const page = Number(pageElement.dataset.pageNumber) - 1;
    const item = this.view.textSpans(page).findIndex((span) => span.contains(element));
    if (item < 0) return null;
    const span = this.view.textSpans(page)[item]!;
    const before = document.createRange();
    before.selectNodeContents(span);
    before.setEnd(node, offset);
    const at = before.toString().length;
    const { runs } = this.doc;
    const run =
      runs.find((r) => r.page === page && r.item === item && at < r.offset + r.end - r.start) ??
      // Texte ignoré à la lecture (en-tête, note) : on part de ce qui suit.
      runs.find((r) => r.page > page || (r.page === page && r.item > item));
    if (!run) return null;
    return run.page === page && run.item === item ? run.start + Math.max(0, at - run.offset) : run.start;
  }
}

function rectsOf(span: HTMLElement, from: number, to: number): DOMRect[] {
  const range = document.createRange();
  // La recherche découpe un <span> en plusieurs nœuds : on parcourt le texte, pas la structure.
  const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  let at = 0;
  let started = false;
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    const next = at + node.length;
    if (!started && from <= next) {
      range.setStart(node, from - at);
      started = true;
    }
    if (started) range.setEnd(node, Math.min(node.length, Math.max(0, to - at)));
    if (to <= next) break;
    at = next;
  }
  return started ? [...range.getClientRects()].filter((r) => r.width > 0.5) : [];
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Un seul trait de surligneur par ligne, au lieu d'un par morceau de texte. */
function mergeLines(rects: DOMRect[]): Box[] {
  const lines: Box[] = [];
  for (const { left, right, top, bottom } of rects) {
    const last = lines.at(-1);
    const height = bottom - top;
    const sameLine =
      last &&
      Math.min(last.bottom, bottom) - Math.max(last.top, top) > 0.5 * Math.min(height, last.bottom - last.top) &&
      left - last.right < 3 * height && left > last.left - height;
    if (sameLine) {
      last.left = Math.min(last.left, left);
      last.right = Math.max(last.right, right);
      last.top = Math.min(last.top, top);
      last.bottom = Math.max(last.bottom, bottom);
    } else lines.push({ left, right, top, bottom });
  }
  return lines;
}
