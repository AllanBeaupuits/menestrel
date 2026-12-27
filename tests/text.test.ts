import { describe, expect, it } from 'vitest';
import { buildDocument, type RawItem, type RawPage } from '../src/text/layout';
import { isReference } from '../src/text/asides';
import { sentenceAt, splitSentences, toSpeech, type ReadingOptions } from '../src/text/sentences';

/** Une page à partir de lignes [texte, x, y, taille]. */
function page(lines: [string, number, number, number?][], font = 'f1'): RawPage {
  const items: RawItem[] = lines.map(([str, x, y, h = 10]) => ({
    str, x, y, h, w: str.length * h * 0.5, angle: 0, font, eol: true,
  }));
  return { width: 600, height: 800, items };
}
const read = (pages: RawPage[], lang = 'fr', options: ReadingOptions = {}) =>
  splitSentences(buildDocument(pages), lang, options).map((s) => s.speech);
const say = (text: string, options: ReadingOptions = {}, lang = 'fr') => read([page([[text, 50, 200]])], lang, options).join(' ');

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
    expect(read([p])).toEqual(['Une surface de 12 m² Suite.']);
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
      'Selon M. Dupont, voir figure 3 et page 12.', 'Fin.',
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
    expect(toSpeech('Les résultats sont sur https://www.exemple.fr/a/b?c=1')).toBe('Les résultats sont sur exemple.fr.');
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

describe('parenthèses', () => {
  it.each([
    'Dupont, 2019', 'Dupont et al., 2019', 'Dupont et al. 2019', 'Dupont et Martin, 2019, p. 12', 'Smith & Jones, 2020a',
    'voir Dupont, 2019 ; Le Roux, 2021', 'Sorrell, 2007; Smith and Jones, 2015', 'de Vries, 1998', 'INSEE, 2021', 'Dupont, Martin et Petit, 2019',
    'voir fig. 3', 'Figure 2', 'cf. section 2.1', 'voir la section 3', 'tableaux 1 et 2', 'p. 12', 'pp. 12–14', 'Annexe B', 'éq. 4', 'see Table 2',
    '1', '2.3', '12a', 'n = 24', 'p < 0,05', 'ibid.', '...', 'sic', 'voir fig. 2 ; Dupont, 2019',
  ])('saute la référence (%s)', (inside) => expect(isReference(inside)).toBe(true));

  it.each([
    'lente', 'soit 484 pieds carrés', '1945', '1914-1918', 'Paris 2024', 'Exposition universelle de 1900', 'Napoléon, mort en 1821',
    'voir plus bas', 'environ 12 kg', 'Organisation mondiale de la santé', 'OMS', 'très fort !', 'figure imposée', 'note de service', 'page suivante',
    'la température = 60 degrés',
  ])('garde la précision (%s)', (inside) => expect(isReference(inside)).toBe(false));

  it('saute les références sans laisser de trace', () => {
    expect(say('Ce point est débattu (Dupont, 2019), comme le reste [12, 14–16].')).toBe('Ce point est débattu, comme le reste.');
    expect(say('Le gain est net (voir fig. 3). Il dure (n = 24) longtemps.')).toBe('Le gain est net. Il dure longtemps.');
    expect(say('L’effet [Sorrell, 2007] est connu.')).toBe('L’effet est connu.');
  });

  it('lit les précisions comme des incises', () => {
    expect(say('La cuisson (lente) change la texture (parfois beaucoup).')).toBe('La cuisson, lente, change la texture, parfois beaucoup.');
    expect(say('(Enfin) il part.')).toBe('Enfin, il part.');
    expect(say('Il a gagné (très largement !) la course.')).toBe('Il a gagné, très largement ! la course.');
    expect(say('Ce plan – ambitieux – échoue.')).toBe('Ce plan, ambitieux, échoue.');
  });

  it('peut tout sauter, même sur plusieurs phrases', () => {
    const text = 'La cuisson (lente) change (voir plus bas. Ou plus haut) la texture.';
    expect(say(text, { skipParens: true })).toBe('La cuisson change la texture.');
    expect(say('On lit f(x) et les élève(s).', { skipParens: true })).toBe('On lit f de x et les élève.');
  });

  it('comprend les parenthèses collées et les listes', () => {
    expect(say('Chaque dégustateur(s) est né(e) ici.')).toBe('Chaque dégustateur est né ici.');
    expect(say('Soit f(x) la fonction.')).toBe('Soit f de x la fonction.');
    expect(say('Let f(x) be the function.', {}, 'en')).toBe('Let f of x be the function.');
    expect(say('a) le premier point')).toBe('a. le premier point.');
  });

  it('ne saute rien si une parenthèse est orpheline', () => {
    expect(say('Une parenthèse ouverte (sans fin ici.')).toBe('Une parenthèse ouverte, sans fin ici.');
    expect(say('Une fermée) sans début.')).toBe('Une fermée, sans début.');
  });

  it('garde tout quand le nettoyage est coupé, sauf les signes', () => {
    expect(say('Débattu (Dupont, 2019) ici.', { clean: false })).toBe('Débattu, Dupont, 2019, ici.');
  });
});

describe('prononciation', () => {
  it.each([
    ['Cuire 2 h 30 à 85 °C avec 250 g de beurre et 1/2 citron.', 'Cuire 2 heures 30 à 85 °C avec 250 grammes de beurre et un demi citron.'],
    ['Ouvert 8h-12h et 14h-18h.', 'Ouvert 8 heures à 12 heures et 14 heures à 18 heures.'],
    ['Les étudiant·e·s et chaque client·e.', 'Les étudiants et chaque client.'],
    ['Voir p. ex. le chap. 3, c.-à-d. la suite.', 'Voir par exemple le chapitre 3, c’est-à-dire la suite.'],
    ['Il fait −5 °C, à 90 km/h.', 'Il fait moins 5 °C, à 90 kilomètres-heure.'],
    ['Au 3e étage, 2ème porte, la 1ère fois, le 1er janvier.', 'Au troisième étage, deuxième porte, la première fois, le 1er janvier.'],
    ['La figure 3 s’explique, la 3 l’emporte.', 'La figure 3 s’explique, la 3 l’emporte.'],
    ['Un échange de 5 min, 12 cl, 3 Go.', 'Un échange de 5 minutes, 12 centilitres, 3 gigaoctets.'],
    ['Pour x > 0 et n ∈ N.', 'Pour x supérieur à 0 et n appartient à N.'],
    ['Le 12/03/2024, en 2019-2020, la version 1.2.3.', 'Le 12/03/2024, en 2019-2020, la version 1.2.3.'],
    ['Un titre T I T R E ici.', 'Un titre TITRE ici.'],
    ['Overview\u0002of\u0002this.', 'Overview of this.'],
    ['Dupont∗†, Martin∗ {a,b}@labo.fr', 'Dupont, Martin.'],
    ['Chapitre XIV', 'Chapitre 14.'],
    ['IV. Le départ', '4. Le départ.'],
    ['IX', '9.'],
    ['Acte III, scène II', 'Acte 3, scène 2.'],
    ['Il a lu le livre avec moi. I am.', 'Il a lu le livre avec moi. I am.'],
    ['CIVIL et MIX', 'CIVIL et MIX.'],
    ['Le langage C++ et la note A+.', 'Le langage C++ et la note A+.'],
  ])('%s', (input, expected) => expect(say(input)).toBe(expected));

  it('en anglais', () => {
    expect(say('Some tools, e.g. a hammer, i.e., this one, see fig. 2.', {}, 'en')).toBe(
      'Some tools, for example, a hammer, that is, this one, see figure 2.');
  });
});

describe('parties à sauter', () => {
  const lines = (...rows: ([string, number?] | string)[]) =>
    page(rows.map((row, i) => (typeof row === 'string' ? [row, 50, 150 + i * 13] : [row[0], 50, 150 + i * 13, row[1]])));

  it('le sommaire, mais pas le chapitre qui suit', () => {
    expect(read([lines(['Sommaire', 14], 'Introduction . . . . . . . 3', 'Méthode . . . . . . . 7', 'Annexes 12', ['Chapitre 1', 20], 'Le texte.')])).toEqual([
      'Chapitre 1.', 'Le texte.',
    ]);
  });

  it('la bibliographie, mais pas l’annexe ni un titre trompeur', () => {
    expect(read([lines('Voici la fin.', ['Références', 14], '[1] A. Dupont, Un titre, 2019.', '[2] B. Martin, Un autre, 2020.', ['Annexe', 14], 'Le détail.')])).toEqual([
      'Voici la fin.', 'Annexe.', 'Le détail.',
    ]);
    expect(read([lines(['Références', 14], 'Les prix de référence sont fixés par le chef.')])).toEqual([
      'Références.', 'Les prix de référence sont fixés par le chef.',
    ]);
  });

  it('l’intérieur des schémas, mais pas une liste d’ingrédients', () => {
    const body = 'Un vrai paragraphe assez long pour donner la taille du texte courant.';
    const figure = page([[body, 50, 150], ['Entrée', 50, 200, 7], ['Noeud caché', 150, 240, 7], ['Sortie', 250, 280, 7], [body, 50, 330]]);
    expect(read([figure])).toEqual([body, body]);
    expect(read([lines(body, '• Sel', '• Poivre', '• Thym')])).toEqual([body, 'Sel.', 'Poivre.', 'Thym.']);
  });
});

describe('signes', () => {
  it.each([
    ['Le mot - isolé - ici.', 'Le mot, isolé, ici.'],
    ['Paris ‑ Lyon, puis A −.', 'Paris, Lyon, puis A.'],
    ['Un aller-retour, c’est-à-dire peut‑être.', 'Un aller-retour, c’est-à-dire peut‑être.'],
    ['Les sous- et sur-chauffes.', 'Les sous et sur-chauffes.'],
    ['Il part—enfin—demain.', 'Il part, enfin, demain.'],
    ['De 10 - 15 personnes en 2024 - 2025.', 'De 10 à 15 personnes en 2024 à 2025.'],
    ['On a 5 - 3 = 2.', 'On a 5 moins 3 = 2.'],
    ['Taper --aide -- ou rien.', 'Taper aide, ou rien.'],
    ['Voir https://mon-site.fr/une-page ici.', 'Voir mon site.fr ici.'],
    ['Noté 14/20 le 12/03, en 2024/2025.', 'Noté 14 sur 20 le 12/03, en 2024 2025.'],
    ['Prix HT / TTC | total_brut ~ 30 § 4.', 'Prix HT, TTC, total brut environ 30 paragraphe 4.'],
    ['Le C# et la R&D, ▶ © 2024 {x}.', 'Le C# et la R et D, 2024 x.'],
    ['Le r´esum´e na¨ıf du gar¸con `a cˆot´e.', 'Le résumé naïf du garçon à côté.'],
  ])('%s', (input, expected) => expect(say(input)).toBe(expected));

  it('ne laisse aucun tiret isolé, dans les deux langues', () => {
    const text = '- a - b -- c --- d – e — f − g ‐ h ‑ i ―j k- -l (m - n) « - » 3 - x -.';
    for (const lang of ['fr', 'en']) expect(say(text, {}, lang)).not.toMatch(/(?:^|[\s«])[-‐‑‒–—―−]|[-‐‑‒–—―−](?:[\s»,.]|$)/);
  });
});
