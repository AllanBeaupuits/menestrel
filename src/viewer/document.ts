import { platform } from '#plateforme';
import * as pdfjs from 'pdfjs-dist';

const vendor = (path: string) => platform.asset(`vendor/pdfjs/${path}`);
pdfjs.GlobalWorkerOptions.workerSrc = vendor('pdf.worker.min.mjs');

/** `data` passe au worker de pdf.js : la page ne peut plus s'en servir. */
export function loadPdf(data: ArrayBuffer | Uint8Array): pdfjs.PDFDocumentLoadingTask {
  return pdfjs.getDocument({
    data,
    cMapUrl: vendor('cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: vendor('standard_fonts/'),
    wasmUrl: vendor('wasm/'),
    iccUrl: vendor('iccs/'),
  });
}
