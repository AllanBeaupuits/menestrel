// Affiche un livre et en tire le texte à lire. Seules les balises utiles sont recopiées, sans la
// mise en page de l'éditeur : le livre prend celle de l'extension, et rien n'y est exécuté.

import type { Settings } from '../shared/settings';
import type { Para } from '../text/layout';
import { epubType, resolve, type Epub } from './epub';

/** Un bout du texte lu, et le nœud de la page dont il vient, caractère pour caractère. */
export interface TextRun {
  start: number;
  end: number;
  node: Text;
}

export interface BookText {
  text: string;
  paras: Para[];
  runs: TextRun[];
}

type Token =
  /** `aside` : note, numéro de page… sauté quand on va à l'essentiel. */
  | { node: Text; aside: boolean }
  | { space: true }
  | { end: true; heading: boolean };

const BLOCKS = new Set(
  ('address article aside blockquote caption dd details div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p ' +
    'pre section summary table tbody td tfoot th thead tr ul').split(' '),
);
const INLINE = new Set(
  'a abbr b bdi bdo big br cite code del dfn em i img ins kbd mark q rp rt ruby s samp small span strong sub sup time tt u var wbr'.split(' '),
);
const DROPPED = new Set(
  'script style link meta title head iframe object embed form input button select textarea audio video canvas noscript template'.split(' '),
);
const KEPT_ATTRIBUTES = ['lang', 'dir', 'title', 'colspan', 'rowspan', 'start', 'value', 'reversed'];
const ASIDE = /\b(?:noteref|footnotes?|endnotes?|rearnotes?|pagebreak|toc|landmarks|page-list|loi|lot|index|bibliography)\b/;
const NOTE_CALL = /^[\s[(]*(?:\d{1,3}|[*†‡§]+|[a-z])[\s\])]*$/i;

export class BookView {
  readonly #tokens: Token[] = [];
  /** « chemin » ou « chemin#ancre », vers l'élément affiché. */
  readonly #anchors = new Map<string, Element>();
  readonly #urls: string[] = [];

  constructor(private readonly epub: Epub, private readonly root: HTMLElement) {
    const content = document.createDocumentFragment();
    for (const { path, linear } of epub.chapters) {
      const section = document.createElement('section');
      this.#anchors.set(path, section);
      // Certaines bandes dessinées mettent leurs images directement dans le fil de lecture.
      const picture = epub.type(path).startsWith('image/');
      const body = picture ? null : epub.page(path)?.querySelector('body');
      if (picture) this.#image(path, '', section);
      if (body) {
        const lang = body.getAttribute('lang') ?? body.ownerDocument.documentElement.getAttribute('lang');
        if (lang) section.lang = lang;
        this.#anchor(body, section, path);
        this.#children(body, section, path, !linear || ASIDE.test(epubType(body)));
      }
      this.#endBlock(false);
      if (section.childNodes.length) content.append(section);
    }
    root.replaceChildren(content);
    root.addEventListener('click', (event) => this.#follow(event));
  }

  element(target: string): Element | undefined {
    return this.#anchors.get(target) ?? this.#anchors.get(target.split('#')[0]!);
  }

  dispose(): void {
    this.#urls.forEach((url) => URL.revokeObjectURL(url));
  }

  /** Le texte à lire, selon qu'on garde ou non les notes et numéros de page. */
  build({ clean }: Pick<Settings, 'clean'>): BookText {
    const parts: string[] = [];
    const paras: Para[] = [];
    const runs: TextRun[] = [];
    let base = 0;
    let text = '';
    let mark = 0;
    for (const token of this.#tokens) {
      if ('node' in token) {
        if (clean && token.aside) continue;
        // Un retour à la ligne dans le fichier n'est qu'une espace. Même longueur : les positions tiennent.
        const data = token.node.data.replace(/\s/g, ' ');
        runs.push({ start: base + text.length, end: base + text.length + data.length, node: token.node });
        text += data;
      } else if ('space' in token) text += ' ';
      else {
        if (text.trim()) {
          const heading = token.heading || (text.trim().length < 60 && !/[.!?…:;,»"”)]\s*$/.test(text));
          paras.push({ start: base, end: base + text.length, heading });
          parts.push(text);
          base += text.length + 1;
          mark = runs.length;
        } else runs.length = mark;
        text = '';
      }
    }
    return { text: parts.join('\n'), paras, runs };
  }

  #endBlock(heading: boolean): void {
    if (this.#tokens.length && !('end' in this.#tokens.at(-1)!)) this.#tokens.push({ end: true, heading });
  }

  #children(from: Node, to: Node, path: string, aside: boolean): void {
    for (const child of from.childNodes) this.#copy(child, to, path, aside);
  }

  #copy(node: Node, to: Node, path: string, aside: boolean): void {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      const text = document.createTextNode((node as Text).data);
      to.appendChild(text);
      this.#tokens.push({ node: text, aside });
      return;
    }
    if (!(node instanceof Element)) return;
    const name = node.localName.toLowerCase();
    if (DROPPED.has(name) || node.hasAttribute('hidden')) return;
    if (name === 'svg') return this.#svg(node, to, path);
    if (name === 'math') return void to.appendChild(cleanMath(node));
    if (name === 'img') return this.#image(resolve(path, node.getAttribute('src') ?? ''), node.getAttribute('alt') ?? '', to);

    const known = BLOCKS.has(name) || INLINE.has(name);
    const copy = document.createElement(known ? name : 'span');
    for (const attribute of KEPT_ATTRIBUTES) {
      const value = node.getAttribute(attribute) ?? (attribute === 'lang' ? node.getAttribute('xml:lang') : null);
      if (value) copy.setAttribute(attribute, value);
    }
    this.#anchor(node, copy, path);

    const type = epubType(node);
    aside ||= ASIDE.test(type) || name === 'nav' || name === 'rt' || name === 'rp' || node.getAttribute('aria-hidden') === 'true';
    if (name === 'a') {
      const href = node.getAttribute('href');
      if (href) {
        if (/^(?:https?|mailto):/i.test(href)) Object.assign(copy, { href, target: '_blank', rel: 'noreferrer' });
        else if (!/^[a-z][\w+.-]*:/i.test(href)) Object.assign(copy, { href: '#' }).dataset.target = resolve(path, href);
        aside ||= NOTE_CALL.test(node.textContent ?? '');
      }
    } else if (name === 'sup' && node.querySelector('a[href]') && NOTE_CALL.test(node.textContent ?? '')) aside = true;
    if (name === 'pre' || name === 'code') copy.translate = false;

    if (name === 'br') this.#tokens.push({ space: true });
    const block = BLOCKS.has(name);
    if (block) this.#endBlock(false);
    to.appendChild(copy);
    this.#children(node, copy, path, aside);
    if (block) this.#endBlock(/^h[1-6]$/.test(name));
  }

  #anchor(from: Element, to: Element, path: string): void {
    const id = from.getAttribute('id') ?? from.getAttribute('xml:id') ?? (from.localName === 'a' ? from.getAttribute('name') : null);
    if (id) this.#anchors.set(`${path}#${id}`, to);
  }

  #image(path: string, alt: string, to: Node): void {
    const blob = this.epub.blob(path);
    if (blob) to.appendChild(this.#picture(blob, alt));
  }

  #picture(blob: Blob, alt: string): HTMLImageElement {
    const url = URL.createObjectURL(blob);
    this.#urls.push(url);
    return Object.assign(new Image(), { src: url, alt, loading: 'lazy', decoding: 'async' });
  }

  /** Une couverture est souvent une image dans un SVG. Un vrai dessin est affiché comme image, donc inerte. */
  #svg(svg: Element, to: Node, path: string): void {
    const image = svg.getElementsByTagNameNS('*', 'image')[0];
    const href = image?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? image?.getAttribute('href') ?? image?.getAttribute('xlink:href');
    if (href) return this.#image(resolve(path, href), svg.getAttribute('aria-label') ?? '', to);
    const copy = svg.cloneNode(true) as Element;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    to.appendChild(this.#picture(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }), svg.getAttribute('aria-label') ?? ''));
  }

  #follow(event: Event): void {
    const link = (event.target as Element).closest<HTMLElement>('a[data-target]');
    if (!link) return;
    event.preventDefault();
    this.element(link.dataset.target!)?.scrollIntoView({ block: 'start' });
    this.root.dispatchEvent(new CustomEvent('lien'));
  }
}

const MATH = 'http://www.w3.org/1998/Math/MathML';

/** Les formules gardent leur dessin, mais ni liens ni actions. */
function cleanMath(from: Element): Element {
  const copy = document.createElementNS(MATH, from.localName);
  for (const { localName, value } of from.attributes) {
    if (/^(?:display|mathvariant|stretchy|fence|separator|accent|accentunder|linethickness|columnalign|rowspacing|columnspacing|width|height|depth|lspace|rspace|dir)$/.test(localName)) {
      copy.setAttribute(localName, value);
    }
  }
  for (const child of from.childNodes) {
    if (child instanceof Element) {
      if (!/^(?:annotation|annotation-xml|maction|script)$/.test(child.localName)) copy.append(cleanMath(child));
    } else if (child.nodeType === Node.TEXT_NODE) copy.append((child as Text).data);
  }
  return copy;
}
