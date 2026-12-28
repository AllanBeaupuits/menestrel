// La bibliothèque : une copie de chaque livre ouvert, gardée dans le navigateur. Dans
// l'application, les PDF y sont aussi.

import { platform } from '#plateforme';
import { Epub } from '../book/epub';
import { forgetPosition, type Position } from '../reading/positions';

export type Kind = 'livre' | 'pdf';

export interface Item {
  id: string;
  kind: Kind;
  title: string;
  author: string;
  /** Pages d'un PDF, ou 0 s'il est protégé par un mot de passe. */
  pages?: number;
  size?: number;
  opened: number;
}

const store = () => caches.open('livres-v1');
const keyOf = (id: string, part: 'livre' | 'couverture') => `https://livres.invalid/${id}/${part}`;
export const positionId = ({ kind, id }: Item) => `${kind}:${id}`;
export const pageOf = ({ kind, id }: Item) => `${kind === 'pdf' ? 'lecteur' : 'livre'}.html?id=${id}`;

/** Le dernier document écouté, s'il n'est pas terminé. */
export function lastListened(items: Item[], positions: Record<string, Position>): Item | undefined {
  return items
    .filter((item) => positions[positionId(item)]?.phrase)
    .sort((a, b) => positions[positionId(b)]!.when - positions[positionId(a)]!.when)[0];
}

/** Les documents, du dernier ouvert au plus ancien. */
export async function listItems(): Promise<Item[]> {
  // Les livres d'avant la version 0.3 ne disent pas qu'ils en sont.
  const items = (await platform.read<Record<string, Omit<Item, 'kind'> & { kind?: Kind }>>('books')) ?? {};
  return Object.values(items)
    .map((item) => ({ ...item, kind: item.kind ?? ('livre' as const) }))
    .sort((a, b) => b.opened - a.opened);
}

async function change(update: (items: Record<string, Item>) => void): Promise<void> {
  const items = Object.fromEntries((await listItems()).map((item) => [item.id, item]));
  update(items);
  await platform.write('books', items);
}

/** Ajoute un livre, ou retrouve celui qui y est déjà. Refuse ce qui n'est pas lisible. */
export async function addBook(bytes: Uint8Array<ArrayBuffer>): Promise<Item> {
  const epub = Epub.open(bytes);
  return keep(bytes, { kind: 'livre', title: epub.title, author: epub.author }, epub.cover());
}

export async function keep(
  bytes: Uint8Array<ArrayBuffer>,
  about: Pick<Item, 'kind' | 'title' | 'author' | 'pages'>,
  cover: Blob | null,
): Promise<Item> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = [...digest.subarray(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const item: Item = { id, ...about, size: bytes.length, opened: Date.now() };
  const cache = await store();
  await cache.put(keyOf(id, 'livre'), new Response(bytes));
  if (cover) await cache.put(keyOf(id, 'couverture'), new Response(await thumbnail(cover)));
  await change((items) => (items[id] = item));
  return item;
}

/** Le contenu d'un document que la personne ouvre, ou null s'il n'est plus là. */
export async function openItem(id: string): Promise<{ item: Item; bytes: Uint8Array<ArrayBuffer> } | null> {
  const hit = await (await store()).match(keyOf(id, 'livre'));
  const item = (await listItems()).find((known) => known.id === id);
  if (!hit || !item) return null;
  await change((items) => (items[id] = { ...item, opened: Date.now() }));
  return { item, bytes: new Uint8Array(await hit.arrayBuffer()) };
}

export async function coverOf(id: string): Promise<Blob | null> {
  return (await (await store()).match(keyOf(id, 'couverture')))?.blob() ?? null;
}

export async function removeItem(item: Item): Promise<void> {
  const cache = await store();
  await Promise.all([cache.delete(keyOf(item.id, 'livre')), cache.delete(keyOf(item.id, 'couverture'))]);
  await change((items) => delete items[item.id]);
  await forgetPosition(positionId(item));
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
