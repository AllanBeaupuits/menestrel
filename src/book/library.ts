// La bibliothèque : une copie de chaque livre ouvert, gardée dans le navigateur.

import { platform } from '#plateforme';
import { forgetPosition } from '../reading/positions';
import { Epub } from './epub';

export interface Book {
  id: string;
  title: string;
  author: string;
  opened: number;
}

const store = () => caches.open('livres-v1');
const keyOf = (id: string, part: 'livre' | 'couverture') => `https://livres.invalid/${id}/${part}`;
export const positionId = (book: string) => `livre:${book}`;

/** Les livres, du dernier ouvert au plus ancien. */
export async function listBooks(): Promise<Book[]> {
  const books = (await platform.read<Record<string, Book>>('books')) ?? {};
  return Object.values(books).sort((a, b) => b.opened - a.opened);
}

async function change(update: (books: Record<string, Book>) => void): Promise<void> {
  const books = Object.fromEntries((await listBooks()).map((book) => [book.id, book]));
  update(books);
  await platform.write('books', books);
}

/** Ajoute un livre, ou retrouve celui qui y est déjà. Refuse ce qui n'est pas lisible. */
export async function addBook(file: Blob): Promise<Book> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const epub = Epub.open(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = [...digest.subarray(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const book: Book = { id, title: epub.title, author: epub.author, opened: Date.now() };
  const cache = await store();
  await cache.put(keyOf(id, 'livre'), new Response(bytes));
  const cover = epub.cover();
  if (cover) await cache.put(keyOf(id, 'couverture'), new Response(await thumbnail(cover)));
  await change((books) => (books[id] = book));
  return book;
}

export async function openBook(id: string): Promise<Epub | null> {
  const hit = await (await store()).match(keyOf(id, 'livre'));
  if (!hit) return null;
  await change((books) => {
    if (books[id]) books[id].opened = Date.now();
  });
  return Epub.open(new Uint8Array(await hit.arrayBuffer()));
}

export async function coverOf(id: string): Promise<Blob | null> {
  return (await (await store()).match(keyOf(id, 'couverture')))?.blob() ?? null;
}

export async function removeBook(id: string): Promise<void> {
  const cache = await store();
  await Promise.all([cache.delete(keyOf(id, 'livre')), cache.delete(keyOf(id, 'couverture'))]);
  await change((books) => delete books[id]);
  await forgetPosition(positionId(id));
}

/** Une couverture légère : l'originale pèse parfois plusieurs mégaoctets. */
async function thumbnail(cover: Blob): Promise<Blob> {
  try {
    const image = await createImageBitmap(cover);
    const width = Math.min(360, image.width);
    const canvas = new OffscreenCanvas(width, Math.round((image.height * width) / image.width));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
  } catch {
    return cover; // Un SVG, par exemple.
  }
}
