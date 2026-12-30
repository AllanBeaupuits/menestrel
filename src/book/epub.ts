// Ouvre un EPUB : une archive zip qui contient des pages web, un ordre de lecture et un sommaire.

import { unzipSync } from 'fflate';
import { t } from '../shared/i18n';

export interface Chapter {
  /** Chemin dans l'archive, pour résoudre ses liens et ses images. */
  path: string;
  /** Faux pour les pages annexes que le livre met hors du fil de lecture. */
  linear: boolean;
}

export interface TocEntry {
  label: string;
  /** Chemin du fichier, suivi éventuellement de « #ancre ». */
  target: string;
  level: number;
}

/** Un fichier qu'on ne peut pas lire, avec une explication destinée à la personne. */
export class BookError extends Error {}

type Files = Record<string, Uint8Array>;

export class Epub {
  readonly title: string;
  readonly author: string;
  /** Code de langue déclaré, comme « fr » ou « en ». */
  readonly language: string;
  readonly chapters: Chapter[];
  readonly toc: TocEntry[];
  readonly #types = new Map<string, string>();
  readonly #coverPath: string | null;

  static open(bytes: Uint8Array): Epub {
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      throw new BookError(t('Ce fichier n’est pas un EPUB. Les formats Kindle (AZW, MOBI) ne sont pas pris en charge.', 'This file is not an EPUB. Kindle formats (AZW, MOBI) are not supported.'));
    }
    let files: Files;
    try {
      files = unzipSync(bytes);
    } catch {
      throw new BookError(t('Ce fichier est incomplet ou abîmé. Essaie de le télécharger à nouveau.', 'This file is incomplete or damaged. Try downloading it again.'));
    }
    return new Epub(files);
  }

  private constructor(private readonly files: Files) {
    this.#checkProtection();
    const container = this.xml('META-INF/container.xml');
    const root = container && first(container, 'rootfile')?.getAttribute('full-path');
    const opf = root ? this.xml(root) : null;
    if (!root || !opf) throw new BookError(t('Ce fichier est une archive, mais pas un livre EPUB.', 'This file is an archive, but not an EPUB book.'));

    const text = (name: string) => first(opf, name)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    this.title = text('title') || t('Livre sans titre', 'Untitled book');
    this.author = all(opf, 'creator').map((c) => c.textContent?.trim()).filter(Boolean).join(', ');
    this.language = text('language').slice(0, 2).toLowerCase();

    const items = new Map(all(opf, 'item').map((item) => [item.getAttribute('id') ?? '', item]));
    const pathOf = (item: Element | undefined) => (item ? resolve(root, item.getAttribute('href') ?? '') : '');
    for (const item of items.values()) this.#types.set(pathOf(item), item.getAttribute('media-type') ?? '');

    this.chapters = all(opf, 'itemref')
      .map((ref) => ({ path: pathOf(items.get(ref.getAttribute('idref') ?? '')), linear: ref.getAttribute('linear') !== 'no' }))
      .filter(({ path }) => this.has(path));
    if (!this.chapters.length) throw new BookError(t('Ce livre ne contient aucun chapitre lisible.', 'This book has no readable chapter.'));

    const properties = (name: string) =>
      [...items.values()].find((item) => item.getAttribute('properties')?.split(/\s+/).includes(name));
    const coverId = all(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content');
    const cover = pathOf(properties('cover-image') ?? items.get(coverId ?? ''));
    this.#coverPath = this.type(cover).startsWith('image/') ? cover : null;

    const nav = pathOf(properties('nav'));
    const ncx = pathOf(items.get(first(opf, 'spine')?.getAttribute('toc') ?? '') ??
      [...items.values()].find((item) => item.getAttribute('media-type') === 'application/x-dtbncx+xml'));
    this.toc = this.#readNav(nav) ?? this.#readNcx(ncx) ?? [];
  }

  has(path: string): boolean {
    return this.#find(path) !== undefined;
  }

  type(path: string): string {
    return this.#types.get(path) ?? guessType(path);
  }

  blob(path: string): Blob | null {
    const bytes = this.#find(path);
    return bytes ? new Blob([bytes as Uint8Array<ArrayBuffer>], { type: this.type(path) }) : null;
  }

  cover(): Blob | null {
    return this.#coverPath ? this.blob(this.#coverPath) : null;
  }

  /** Une page du livre. Les livres mal formés sont relus avec la tolérance d'un navigateur. */
  page(path: string): Document | null {
    const text = this.#text(path);
    if (text === null) return null;
    const strict = new DOMParser().parseFromString(text, 'application/xhtml+xml');
    if (!strict.querySelector('parsererror') && strict.querySelector('body')) return strict;
    // En HTML, « <a id="x"/> » resterait ouvert et avalerait la suite.
    const closed = text.replace(/<(a|b|i|em|strong|span|div|p|title|script|h[1-6])\b([^<>]*)\/>/gi, '<$1$2></$1>');
    return new DOMParser().parseFromString(closed, 'text/html');
  }

  private xml(path: string): Document | null {
    const text = this.#text(path);
    if (text === null) return null;
    const document = new DOMParser().parseFromString(text, 'application/xml');
    return document.querySelector('parsererror') ? null : document;
  }

  #text(path: string): string | null {
    const bytes = this.#find(path);
    if (!bytes) return null;
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null;
    const declared = /^<\?xml[^>]*encoding=["']([\w-]+)["']/.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 200)))?.[1];
    try {
      return new TextDecoder(utf16 ?? declared ?? 'utf-8').decode(bytes);
    } catch {
      return new TextDecoder().decode(bytes);
    }
  }

  #find(path: string): Uint8Array | undefined {
    if (Object.hasOwn(this.files, path)) return this.files[path];
    // Des livres fabriqués sous Windows confondent majuscules et minuscules.
    const lower = path.toLowerCase();
    const name = path && Object.keys(this.files).find((f) => f.toLowerCase() === lower);
    return name ? this.files[name] : undefined;
  }

  /** Un verrou numérique chiffre les pages. Le brouillage des seules polices n'en est pas un. */
  #checkProtection(): void {
    const encryption = this.xml('META-INF/encryption.xml');
    const locked =
      this.has('META-INF/license.lcpl') ||
      (encryption &&
        all(encryption, 'EncryptedData').some((data) => {
          const algorithm = first(data, 'EncryptionMethod')?.getAttribute('Algorithm') ?? '';
          return !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(algorithm);
        }));
    if (locked) {
      throw new BookError(t('Ce livre est protégé par un verrou numérique (DRM) : il ne peut pas s’ouvrir ici.', 'This book is protected by DRM and cannot be opened here.'));
    }
  }

  /** Le sommaire des EPUB 3. */
  #readNav(path: string): TocEntry[] | null {
    const page = path ? this.page(path) : null;
    if (!page) return null;
    const navs = all(page, 'nav');
    const nav = navs.find((n) => epubType(n).includes('toc')) ?? navs[0];
    if (!nav) return null;
    const entries: TocEntry[] = [];
    for (const link of all(nav, 'a')) {
      let level = -1;
      for (let el = link.parentElement; el && el !== nav; el = el.parentElement) if (el.localName === 'ol' || el.localName === 'ul') level++;
      const label = link.textContent?.replace(/\s+/g, ' ').trim();
      const href = link.getAttribute('href');
      if (label && href) entries.push({ label, target: resolve(path, href), level: Math.max(0, level) });
    }
    return entries.length ? entries : null;
  }

  /** Le sommaire des EPUB 2. */
  #readNcx(path: string): TocEntry[] | null {
    const ncx = path ? this.xml(path) : null;
    if (!ncx) return null;
    const entries = all(ncx, 'navPoint').flatMap((point) => {
      let level = 0;
      for (let el = point.parentElement; el; el = el.parentElement) if (el.localName === 'navPoint') level++;
      const label = first(point, 'text')?.textContent?.replace(/\s+/g, ' ').trim();
      const src = first(point, 'content')?.getAttribute('src');
      return label && src ? [{ label, target: resolve(path, src), level }] : [];
    });
    return entries.length ? entries : null;
  }
}

const all = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];
const first = (root: Document | Element, name: string) => root.getElementsByTagNameNS('*', name)[0];

/** Le rôle d'un élément selon le livre : « footnote », « noteref », « pagebreak »… */
export function epubType(element: Element): string {
  const type = element.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? element.getAttribute('epub:type') ?? '';
  return `${type} ${(element.getAttribute('role') ?? '').replace('doc-', '')}`.trim();
}

/** Le chemin d'un lien écrit dans le fichier `from`. Garde l'ancre, écarte les paramètres. */
export function resolve(from: string, href: string): string {
  try {
    const url = new URL(href, `https://livre.invalid/${from.split('/').map(encodeURIComponent).join('/')}`);
    return decodeURIComponent(url.pathname.slice(1)) + decodeURIComponent(url.hash);
  } catch {
    return href;
  }
}

function guessType(path: string): string {
  const extension = path.split('.').at(-1)?.toLowerCase() ?? '';
  const types: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' };
  return types[extension] ?? '';
}
