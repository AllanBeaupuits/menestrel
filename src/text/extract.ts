import { Util, type PDFDocumentProxy } from 'pdfjs-dist';
import type { RawPage } from './layout';

/** Lit le texte positionné de toutes les pages. */
export async function extractPages(pdf: PDFDocumentProxy, onPage?: (done: number) => void): Promise<RawPage[]> {
  const pages: RawPage[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: 1 });
    // Mêmes options que la couche de texte de pdf.js, pour que les indices correspondent.
    const content = await page.getTextContent({ includeMarkedContent: true, disableNormalization: true });
    const items: RawPage['items'] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const m = Util.transform(viewport.transform, item.transform) as number[];
      items.push({
        str: item.str,
        x: m[4]!,
        y: m[5]!,
        w: item.width,
        h: Math.hypot(m[2]!, m[3]!) || item.height,
        angle: item.str.trim() ? Math.atan2(m[1]!, m[0]!) : 0,
        font: item.fontName,
        eol: item.hasEOL,
      });
    }
    pages.push({ width: viewport.width, height: viewport.height, items });
    onPage?.(n);
  }
  return pages;
}
