import { describe, expect, it } from 'vitest';
import { buildDocument, type RawItem, type RawPage } from '../src/text/layout';
import { sentenceAt, splitSentences, toSpeech } from '../src/text/sentences';

/** Une page à partir de lignes [texte, x, y, taille]. */
function page(lines: [string, number, number, number?][], font = 'f1'): RawPage {
  const items: RawItem[] = lines.map(([str, x, y, h = 10]) => ({
    str, x, y, h, w: str.length * h * 0.5, angle: 0, font, eol: true,
  }));
  return { width: 600, height: 800, items };
}
const read = (pages: RawPage[], lang = 'fr') => splitSentences(buildDocument(pages), lang).map((s) => s.speech);

describe('mise en page', () => {
  it('recolle les lignes et les mots coupés', () => {
    expect(read([page([['Le modèle est entraî-', 50, 200], ['né sur des données pu-', 50, 212], ['bliques. Il marche.', 50, 224]])])).toEqual([
      'Le modèle est entraîné sur des données publiques.', 'Il marche.',
    ]);
  });

  it('garde les vrais traits d’union', () => {
    expect(read([page([['On pourrait peut-', 50, 200], ['être le voir, dit-', 50, 212], ['il aussitôt.', 50, 224]])])).toEqual([
      'On pourrait peut-être le voir, dit-il aussitôt.',
    ]);
  });

  it('retire en-têtes répétés et numéros de page', () => {
    const pages = [1, 2, 3].map((n) =>
      page([[`Revue de cuisine, no ${n}`, 50, 30], [`Texte de la page ${'abc'[n - 1]}.`, 50, 300], [`${n}`, 300, 780]]));
    expect(read(pages)).toEqual(['Texte de la page a.', 'Texte de la page b.', 'Texte de la page c.']);
  });

  it('continue une phrase d’une page à l’autre', () => {
    expect(read([page([['Cette phrase commence ici et', 50, 700]]), page([['se termine là.', 50, 100]])])).toEqual([
      'Cette phrase commence ici et se termine là.',
    ]);
  });

  it('sépare un titre du paragraphe qui suit', () => {
    expect(read([page([['Introduction', 50, 100, 16], ['Le texte débute.', 50, 130]])])).toEqual(['Introduction.', 'Le texte débute.']);
  });

  it('saute les notes de bas de page et leurs appels, pas les exposants', () => {
    const p = page([['Une surface', 50, 200], ['Suite.', 50, 212], ['1 Voir le rapport.', 50, 700, 7]]);
    p.items[0]!.eol = false;
    p.items.splice(1, 0,
      { str: '1', x: 105, y: 196, h: 6, w: 3, angle: 0, font: 'f1', eol: false },
      { str: ' de 12 m', x: 108, y: 200, h: 10, w: 40, angle: 0, font: 'f1', eol: false },
      { str: '2', x: 148, y: 196, h: 6, w: 3, angle: 0, font: 'f1', eol: true });
    expect(read([p])).toEqual(['Une surface de 12 m2 Suite.']);
  });

  it('relie chaque caractère à son morceau de page', () => {
    const pages = [page([['Bonjour le monde. Une', 50, 200], ['autre phrase.', 50, 212]])];
    const doc = buildDocument(pages);
    for (const r of doc.runs) {
      expect(doc.text.slice(r.start, r.end)).toBe(pages[r.page]!.items[r.item]!.str.slice(r.offset, r.offset + r.end - r.start));
    }
  });
});

it('reste rapide sur un livre de mille pages', () => {
  const book = Array.from({ length: 1000 }, (_, p) =>
    page(Array.from({ length: 45 }, (_, i) => [`Ligne ${i} de la page ${p}, avec un peu de texte.`, 50, 100 + i * 12] as [string, number, number])));
  const started = performance.now();
  expect(read(book).length).toBeGreaterThan(1000);
  expect(performance.now() - started).toBeLessThan(4000);
});

describe('phrases', () => {
  it('ne coupe pas après une abréviation', () => {
    expect(read([page([['Selon M. Dupont, voir fig. 3 et p. 12. Fin.', 50, 200]])])).toEqual([
      'Selon M. Dupont, voir fig. 3 et p. 12.', 'Fin.',
    ]);
  });

  it('garde le numéro avec son titre', () => {
    expect(read([page([['1. Introduction', 50, 200]])])).toEqual(['1. Introduction.']);
  });

  it('coupe les phrases interminables', () => {
    const long = `${'un morceau de phrase assez long, '.repeat(20)}et la fin.`;
    const parts = read([page([[long, 50, 200]])]);
    expect(parts.length).toBeGreaterThan(1);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(300);
    expect(parts.join(' ')).toBe(long);
  });

  it('nettoie ce qui ne se lit pas', () => {
    expect(toSpeech('Les résultats [12, 14–16] sont sur https://www.exemple.fr/a/b?c=1')).toBe('Les résultats sont sur exemple.fr.');
    expect(toSpeech('Voir https://www.exemple.fr/a/b? c=1 et la suite')).toBe('Voir exemple.fr et la suite.');
    expect(toSpeech('CONCLUSION GÉNÉRALE')).toBe('Conclusion générale.');
    expect(toSpeech('L’ef\uFB01cacité')).toBe('L’efficacité.');
    expect(toSpeech('12,5  34')).toBe('');
    expect(toSpeech('***')).toBe('');
  });

  it('retrouve la phrase d’une position', () => {
    const s = splitSentences(buildDocument([page([['Un. Deux. Trois.', 50, 200]])]), 'fr');
    expect([0, 3, 5, 99].map((o) => sentenceAt(s, o))).toEqual([0, 1, 1, 2]);
  });
});
