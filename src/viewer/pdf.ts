import { platform } from '#plateforme';
import * as pdfjs from 'pdfjs-dist';
import { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs';

const vendor = (path: string) => platform.asset(`vendor/pdfjs/${path}`);
pdfjs.GlobalWorkerOptions.workerSrc = vendor('pdf.worker.min.mjs');

export type AskPassword = (wrong: boolean) => Promise<string>;

/** L'affichage des pages, confié aux composants officiels de pdf.js. */
export class PdfView {
  readonly bus = new EventBus();
  readonly viewer: PDFViewer;
  readonly #links: PDFLinkService;
  pdf!: pdfjs.PDFDocumentProxy;

  constructor(readonly container: HTMLDivElement) {
    this.#links = new PDFLinkService({ eventBus: this.bus, externalLinkTarget: LinkTarget.BLANK });
    this.viewer = new PDFViewer({
      container,
      eventBus: this.bus,
      linkService: this.#links,
      findController: new PDFFindController({ linkService: this.#links, eventBus: this.bus }),
      annotationEditorMode: pdfjs.AnnotationEditorType.DISABLE,
      imageResourcesPath: 'images/',
    });
    this.#links.setViewer(this.viewer);
    this.bus.on('pagesinit', () => (this.viewer.currentScaleValue = 'auto'));
    this.#pinchToZoom();
  }

  async open(data: ArrayBuffer | Uint8Array, askPassword: AskPassword): Promise<void> {
    const task = pdfjs.getDocument({
      data,
      cMapUrl: vendor('cmaps/'),
      cMapPacked: true,
      standardFontDataUrl: vendor('standard_fonts/'),
      wasmUrl: vendor('wasm/'),
      iccUrl: vendor('iccs/'),
    });
    task.onPassword = (submit: (password: string) => void, reason: number) => {
      void askPassword(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then(submit);
    };
    this.pdf = await task.promise;
    this.viewer.setDocument(this.pdf);
    this.#links.setDocument(this.pdf, null);
  }

  /** Le cadre d'une page (à partir de 0) dans le document affiché. */
  pageElement(index: number): HTMLElement | null {
    return (this.viewer.getPageView(index) as { div: HTMLElement } | undefined)?.div ?? null;
  }

  /** Les <span> de texte d'une page, dans l'ordre de `RawPage.items`. Vide si elle n'est pas affichée. */
  textSpans(index: number): HTMLElement[] {
    const view = this.viewer.getPageView(index) as
      | { textLayer?: { highlighter?: { textDivs?: HTMLElement[] | null } } }
      | undefined;
    return view?.textLayer?.highlighter?.textDivs ?? [];
  }

  find(query: string, options: { again?: boolean; back?: boolean } = {}): void {
    this.bus.dispatch('find', {
      source: this,
      type: options.again ? 'again' : '',
      query,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: options.back ?? false,
      matchDiacritics: false,
    });
  }

  endFind(): void {
    this.bus.dispatch('findbarclose', { source: this });
  }

  /** Le fichier d'origine, avec les champs de formulaire remplis s'il y en a. */
  async bytes(): Promise<Uint8Array<ArrayBuffer>> {
    const filled = this.pdf.annotationStorage.size > 0;
    return (await (filled ? this.pdf.saveDocument() : this.pdf.getData())) as Uint8Array<ArrayBuffer>;
  }

  #pinchToZoom(): void {
    this.container.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        this.viewer.updateScale({
          scaleFactor: Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) / 100),
          drawingDelay: 300,
          origin: [event.clientX, event.clientY],
        });
      },
      { passive: false },
    );
  }
}
