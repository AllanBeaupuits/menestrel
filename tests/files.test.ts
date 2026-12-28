import { describe, expect, it, vi } from 'vitest';
import { toWav, trimSilence } from '../src/engine/audio';
import { parseVoices, voiceLabel } from '../src/shared/models';

vi.stubGlobal('chrome', {});
const { nameOf } = await import('../src/plateforme/mime');
const { isNewer } = await import('../src/shared/news');

describe('nom du document', () => {
  const name = (originalUrl: string, disposition?: string) =>
    nameOf({ originalUrl, responseHeaders: disposition ? { 'Content-Disposition': disposition } : {} });

  it('vient de l’en-tête, sinon de l’adresse', () => {
    expect(name('https://a.fr/x?id=3', "attachment; filename*=UTF-8''Th%C3%A8se.pdf")).toBe('Thèse.pdf');
    expect(name('https://a.fr/x', 'inline; filename="cours 1.pdf"')).toBe('cours 1.pdf');
    expect(name('file:///Users/a/M%C3%A9moire.pdf')).toBe('Mémoire.pdf');
    expect(name('https://a.fr/article?id=3')).toBe('article.pdf');
    expect(name('https://a.fr/100%.pdf')).toBe('100%.pdf');
  });
});

describe('nouvelle version', () => {
  it('compare les numéros, pas les textes', () => {
    expect(isNewer('0.10.0', '0.9.1')).toBe(true);
    expect(isNewer('1.0', '0.9.1')).toBe(true);
    expect(isNewer('0.3.1', '0.3')).toBe(true);
    for (const old of ['0.3.0', '0.2.9', '0.3']) expect(isNewer(old, '0.3.0')).toBe(false);
    expect(isNewer('', '0.3.0')).toBe(false);
  });
});

describe('catalogue des voix', () => {
  it('lit une voix par ligne et ignore le reste', () => {
    const jsonl = '{"filename":"voices/a.safetensors","name":"Noémie","language":"fr","gender":"female"}\n\npas du json\n{"name":"sans fichier"}\n{"filename":"voices/b.safetensors","name":"Freya","language":"en","locale":"en-gb","gender":"female"}\n{"filename":"voices/c.safetensors","name":"Azgorath","language":"en","locale":"characters","gender":null}';
    expect(parseVoices(jsonl).map((v) => [v.language, voiceLabel(v)])).toEqual([
      ['fr', 'Noémie, femme'],
      ['en', 'Freya, femme, Royaume-Uni'],
    ]);
  });
});

describe('son', () => {
  it('retire le silence autour de la phrase et ajoute la pause', async () => {
    const pcm = new Float32Array(24000).fill(0.5, 8000, 16000);
    const trimmed = trimSilence(pcm, 24000);
    expect(trimmed.length).toBeGreaterThan(8000);
    expect(trimmed.length).toBeLessThan(11000);
    expect(toWav(trimmed, 24000, 500).size).toBe(44 + 2 * (trimmed.length + 12000));
  });

  it('supporte une phrase muette', () => {
    expect(toWav(trimSilence(new Float32Array(0), 24000), 24000, 100).size).toBe(44 + 2 * 2400);
    expect(trimSilence(new Float32Array(2400), 24000).length).toBeLessThanOrEqual(2400);
  });
});
