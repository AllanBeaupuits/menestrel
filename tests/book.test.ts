// @vitest-environment jsdom
import { strToU8, zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { Epub, resolve } from '../src/book/epub';
import { BookView } from '../src/book/render';

beforeAll(() => {
  URL.createObjectURL = () => 'blob:image';
});

const CONTAINER = '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/livre.opf"/></rootfiles></container>';
const NAV = `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
  <nav epub:type="landmarks"><ol><li><a href="un.xhtml">Repères</a></li></ol></nav>
  <nav epub:type="toc"><ol><li><a href="un.xhtml">Chapitre I</a><ol><li><a href="un.xhtml#recette">La recette</a></li></ol></li><li><a href="deux%20.xhtml">Chapitre II</a></li></ol></nav></body></html>`;
const NCX = `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text>Chapitre I</text></navLabel><content src="un.xhtml"/>
  <navPoint><navLabel><text>La recette</text></navLabel><content src="un.xhtml#recette"/></navPoint></navPoint></navMap></ncx>`;
const ONE = `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Un</title><style>p { color: red }</style></head><body>
  <h1>Chapitre I</h1>
  <p onclick="alert(1)">Le boulanger se levait
    tôt.<a epub:type="noteref" href="#n1">1</a> Il pé<b>tris</b>sait.</p><script>alert(2)</script>
  <span epub:type="pagebreak" id="p12">12</span>
  <h2 id="recette">La recette</h2><ul><li>Farine</li><li>Sel</li></ul>
  <aside epub:type="footnote" id="n1"><p>Ce levain datait de 1912.</p></aside></body></html>`;
const TWO = '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Au matin,<br/>la file s’étirait.</p></body></html>';

function opf({ nav = true } = {}): string {
  return `<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Le Four de minuit</dc:title><dc:creator>Claire Vasseur</dc:creator><dc:language>fr-FR</dc:language></metadata>
    <manifest>${nav ? '<item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>' : ''}
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="c1" href="un.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="deux%20.xhtml" media-type="application/xhtml+xml"/><item id="perdu" href="absent.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine toc="ncx"><itemref idref="c1"/><itemref idref="perdu"/><itemref idref="c2"/></spine></package>`;
}

function epub(changes: Record<string, string> = {}): Epub {
  const files = {
    'META-INF/container.xml': CONTAINER, 'OPS/livre.opf': opf(), 'OPS/nav.xhtml': NAV, 'OPS/toc.ncx': NCX, 'OPS/un.xhtml': ONE, 'OPS/deux .xhtml': TWO, ...changes,
  };
  return Epub.open(zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
}

describe('ouverture d’un EPUB', () => {
  it('lit le titre, l’auteur, la langue et l’ordre des pages présentes', () => {
    const book = epub();
    expect([book.title, book.author, book.language]).toEqual(['Le Four de minuit', 'Claire Vasseur', 'fr']);
    expect(book.chapters.map((c) => c.path)).toEqual(['OPS/un.xhtml', 'OPS/deux .xhtml']);
  });

  it('lit le sommaire des EPUB 3 comme celui des EPUB 2', () => {
    expect(epub().toc).toEqual([
      { label: 'Chapitre I', target: 'OPS/un.xhtml', level: 0 },
      { label: 'La recette', target: 'OPS/un.xhtml#recette', level: 1 },
      { label: 'Chapitre II', target: 'OPS/deux .xhtml', level: 0 },
    ]);
    expect(epub({ 'OPS/livre.opf': opf({ nav: false }) }).toc.map((e) => [e.label, e.level])).toEqual([['Chapitre I', 0], ['La recette', 1]]);
  });

  it('explique ce qui empêche d’ouvrir un fichier', () => {
    expect(() => Epub.open(strToU8('MOBI'))).toThrow('pas un EPUB');
    expect(() => Epub.open(strToU8('PK, puis plus rien'))).toThrow('incomplet');
    expect(() => Epub.open(zipSync({ 'a.txt': strToU8('a') }))).toThrow('pas un livre');
    const locked = (algorithm: string) =>
      epub({ 'META-INF/encryption.xml': `<encryption xmlns:e="http://www.w3.org/2001/04/xmlenc#"><e:EncryptedData><e:EncryptionMethod Algorithm="${algorithm}"/></e:EncryptedData></encryption>` });
    expect(() => locked('http://www.w3.org/2001/04/xmlenc#aes256-cbc')).toThrow('DRM');
    // Des polices brouillées n'empêchent pas de lire.
    expect(locked('http://www.idpf.org/2008/embedding').title).toBe('Le Four de minuit');
  });

  it('retrouve la cible d’un lien', () => {
    expect(resolve('OPS/texte/un.xhtml', '../images/a%20b.png')).toBe('OPS/images/a b.png');
    expect(resolve('OPS/un.xhtml', '#n1')).toBe('OPS/un.xhtml#n1');
  });
});

describe('texte d’un livre', () => {
  const show = (changes = {}) => {
    const root = document.createElement('article');
    return { root, view: new BookView(epub(changes), root) };
  };

  it('saute appels de note, notes et numéros de page, sauf si on veut tout', () => {
    const { view } = show();
    const lines = (clean: boolean) => view.build({ clean }).text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
    expect(lines(true)).toEqual(['Chapitre I', 'Le boulanger se levait tôt. Il pétrissait.', 'La recette', 'Farine', 'Sel', 'Au matin, la file s’étirait.']);
    expect(lines(false)).toContain('Ce levain datait de 1912.');
    expect(lines(false)).toContain('12');
  });

  it('relie chaque caractère lu au texte affiché', () => {
    const { root, view } = show();
    const { text, runs } = view.build({ clean: true });
    for (const run of runs) {
      expect(root.contains(run.node)).toBe(true);
      expect(text.slice(run.start, run.end)).toBe(run.node.data.replace(/\s/g, ' '));
    }
  });

  it('n’affiche ni script, ni style, ni action du livre', () => {
    const { root } = show();
    expect(root.querySelector('script, style, [onclick], [style]')).toBeNull();
    expect(root.textContent).not.toMatch(/alert|color/);
  });

  it('lit quand même une page mal formée', () => {
    const { view } = show({ 'OPS/deux .xhtml': '<html><body><a id="x"/><p>Il pleut & il vente.<p>Rien n’est fermé.</body></html>' });
    expect(view.build({ clean: true }).text).toContain('Il pleut & il vente.\nRien n’est fermé.');
  });
});
