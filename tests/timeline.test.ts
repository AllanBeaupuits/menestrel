import { describe, expect, it } from 'vitest';
import { duration, Timeline, whereIs, type Outline } from '../src/shared/timeline';

/** Quatre phrases de 900 caractères, soit une minute chacune à vitesse 1. */
const sentences = Array.from({ length: 4 }, () => ({ speech: 'a'.repeat(900), pause: 0 }));
const outline: Outline = {
  starts: [0, 10, 20, 30],
  texts: ['Un.', 'Deux.', 'Les faits relatifs à cette apparition étaient connus.', 'Fin.'],
  places: [{ from: 0, label: 'Chapitre I' }, { from: 3, label: 'Chapitre II' }],
  chapters: true,
};

describe('où en est l’écoute', () => {
  const timeline = new Timeline(sentences, outline, 'fr');

  it('compte le temps du document et celui du chapitre', () => {
    expect(timeline.at(1)).toMatchObject({ at: 10, phrase: 'Deux.', place: 'Chapitre I', left: 180, chapterLeft: 120 });
    expect(timeline.at(3)).toMatchObject({ share: 1, place: 'Chapitre II', left: 60, chapterLeft: 60, next: '' });
  });

  it('annonce la phrase suivante par ses premiers mots', () => {
    expect(timeline.at(1).next).toBe('Les faits relatifs à cette…');
    expect(timeline.at(2).next).toBe('Fin.');
  });

  it('ne donne pas de temps par page dans un PDF', () => {
    const pages = new Timeline(sentences, { ...outline, places: [{ from: 0, label: 'Page 1' }], chapters: false }, 'fr');
    expect(pages.at(0).chapterLeft).toBeUndefined();
    expect(whereIs(pages.at(0), 2)).toBe('Page 1, encore 2 min');
  });

  it('écrit les durées', () => {
    expect([20, 60, 3540, 3600, 3900].map(duration)).toEqual(['moins d’une minute', '1 min', '59 min', '1 h 00', '1 h 05']);
  });
});
