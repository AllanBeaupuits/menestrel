import { InvalidPDFException, PasswordException } from 'pdfjs-dist';
import { BookError } from '../book/epub';
import { t } from '../shared/i18n';
import { loadPdf } from './document';

/** Ce que la bibliothèque montre d'un PDF : son nombre de pages, et la première en image. */
export async function describePdf(bytes: Uint8Array): Promise<{ pages: number; cover: Blob | null }> {
  const task = loadPdf(bytes.slice());
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const { width, height } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(360 / width, 540 / height) });
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
    await page.render({ canvas, viewport }).promise;
    return { pages: pdf.numPages, cover: await new Promise((done) => canvas.toBlob(done)) };
  } catch (error) {
    if (error instanceof PasswordException) return { pages: 0, cover: null };
    if (error instanceof InvalidPDFException) {
      throw new BookError(t('Ce fichier est incomplet ou abîmé. Essaie de le télécharger à nouveau.', 'This file is incomplete or damaged. Try downloading it again.'));
    }
    throw error;
  } finally {
    void task.destroy();
  }
}
