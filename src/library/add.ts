// Ajouter à la bibliothèque des fichiers choisis ou déposés, quelle que soit la page.

import { platform } from '#plateforme';
import { BookError } from '../book/epub';
import { addBook, keep, type Item } from './library';

export { pageOf } from './library';

export async function addFiles(files: File[]): Promise<{ added: Item[]; refused: string }> {
  const added: Item[] = [];
  const refused: string[] = [];
  for (const file of files) {
    try {
      added.push(await addFile(file));
      platform.desktop?.addRecent(file);
    } catch (error) {
      if (!(error instanceof BookError)) console.error(error);
      refused.push(`${file.name} : ${error instanceof BookError ? error.message : 'ce fichier n’a pas pu être ouvert.'}`);
    }
  }
  return { added, refused: refused.join('\n') };
}

async function addFile(file: File): Promise<Item> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!platform.oneWindow) return addBook(bytes);
  if (!isPdf(bytes)) {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new BookError('ce n’est ni un PDF ni un EPUB. Les formats Kindle (AZW, MOBI) ne sont pas pris en charge.');
    return addBook(bytes);
  }
  // pdf.js est lourd : il n'est chargé que pour un PDF.
  const { describePdf } = await import('../viewer/describe');
  const { pages, cover } = await describePdf(bytes);
  const title = file.name.replace(/\.pdf$/i, '').replaceAll('_', ' ').normalize();
  return keep(bytes, { kind: 'pdf', title, author: '', pages }, cover);
}

/** Quelques octets peuvent précéder la signature. */
const isPdf = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-');
