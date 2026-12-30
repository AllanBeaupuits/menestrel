// @vitest-environment jsdom
/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENGLISH } from '../src/shared/english';
import { useLanguage } from '../src/shared/i18n';
import { parseVoices, voiceLabel } from '../src/shared/models';
import { chooseLanguage, textsOf, translatePage } from '../src/shared/page';
import { duration, timeLeft, whereIs } from '../src/shared/timeline';

/** Ce qui s'écrit pareil dans les deux langues : noms, touches, chiffres. */
const SAME = /^(?:Ménestrel|Lecteur PDF|PDF|A|[OPM⌥⌘⇧←→.\d]|100 %|config\.json|tokenizer\.json|model\.q8\.gguf|Phonon 40M|CC BY-NC 4\.0)$/;

const computer = vi.hoisted(() => ({ language: 'fr-FR' }));
vi.mock('#plateforme', () => ({ platform: computer }));

afterEach(() => {
  localStorage.clear();
  computer.language = 'fr-FR';
  useLanguage('fr');
});

describe('l’anglais des pages', () => {
  // Sauf la page du moteur, qui ne s'affiche jamais.
  const pages = import.meta.glob<string>(['../{public,app,src/partials}/*.html', '!**/moteur.html'], { query: '?raw', import: 'default', eager: true });
  const written = Object.values(pages).flatMap((html) => [...textsOf(new DOMParser().parseFromString(html, 'text/html'))]);

  it('ne laisse aucun texte en français', () => {
    const missing = written.filter(({ text, attribute }) => attribute !== 'href' && !SAME.test(text) && !ENGLISH[text]);
    expect(missing.map(({ text }) => text)).toEqual([]);
  });

  it('ne garde pas de traduction devenue inutile', () => {
    const texts = new Set(written.map(({ text }) => text));
    expect(Object.keys(ENGLISH).filter((text) => !texts.has(text))).toEqual([]);
  });
});

describe('la langue de l’interface', () => {
  it('change sur place, dans les deux sens', () => {
    document.body.innerHTML = `<h1>Réglages</h1><p>Voix <button title="Phrase précédente (←)" aria-label="Phrase précédente"></button></p>
      <select translate="no"><option>Français</option></select><template><b>Écouter</b></template>`;
    const before = document.body.innerHTML;
    const refresh = vi.fn();
    translatePage(refresh);
    expect(document.body.innerHTML).toBe(before);
    expect(refresh).not.toHaveBeenCalled();

    chooseLanguage('en');
    expect(document.documentElement.lang).toBe('en');
    expect(document.querySelector('h1')!.textContent).toBe('Settings');
    expect(document.querySelector('p')!.textContent).toBe('Voice ');
    expect(document.querySelector('button')!.title).toBe('Previous sentence (←)');
    expect(document.querySelector('button')!.getAttribute('aria-label')).toBe('Previous sentence');
    expect(document.querySelector('option')!.textContent).toBe('Français');
    expect(document.querySelector('template')!.content.textContent).toBe('Listen');
    expect(refresh).toHaveBeenCalledOnce();

    chooseLanguage('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(document.body.innerHTML).toBe(before);
  });

  it('est déjà la bonne à l’ouverture d’une page', () => {
    localStorage.setItem('langue', 'en');
    document.body.innerHTML = '<h1>Réglages</h1>';
    translatePage();
    expect(document.querySelector('h1')!.textContent).toBe('Settings');
  });

  /** Le titre d'une page qui s'ouvre sur un ordinateur dans cette langue. */
  function titleOn(system: string): string {
    computer.language = system;
    document.body.innerHTML = '<h1>Réglages</h1>';
    translatePage();
    return document.querySelector('h1')!.textContent;
  }

  it('suit l’ordinateur tant qu’aucune n’est choisie', () => {
    for (const french of ['fr', 'fr-FR', 'fr-CA', 'fr_FR.UTF-8']) expect(titleOn(french), french).toBe('Réglages');
    // « frr » est le frison du Nord.
    for (const other of ['en-US', 'de', 'pt-BR', 'frr', 'C', '']) expect(titleOn(other), other).toBe('Settings');
  });

  it('garde celle qui est choisie, quel que soit l’ordinateur', () => {
    localStorage.setItem('langue', 'fr');
    expect(titleOn('en-US')).toBe('Réglages');
    localStorage.setItem('langue', 'en');
    expect(titleOn('fr-FR')).toBe('Settings');
  });

  it('suit aussi l’ordinateur si ce qui est gardé n’a pas de sens', () => {
    localStorage.setItem('langue', 'klingon');
    expect(titleOn('fr-FR')).toBe('Réglages');
    expect(titleOn('en-US')).toBe('Settings');
  });

  it('vaut aussi pour les durées et les voix', () => {
    useLanguage('en');
    expect([20, 3540, 3900].map(duration)).toEqual(['less than a minute', '59 min', '1 h 05']);
    expect(timeLeft(120)).toBe('Time left: 2 min');
    expect(whereIs({ place: 'Page 1', left: 240 }, 2)).toBe('Page 1, 2 min left');
    const [voice] = parseVoices('{"filename":"b","name":"Freya","language":"en","locale":"en-gb","gender":"female"}');
    expect(voiceLabel(voice!)).toBe('Freya, female, United Kingdom');
  });
});
