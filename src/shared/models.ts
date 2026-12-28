// Les fichiers des voix : installation, stockage dans le navigateur, catalogue des timbres.
// Rien de tout cela n'est dans le dépôt : la voix française est sous licence CC BY-NC.

import type { Lang } from './protocol';

const HUB = 'https://huggingface.co/gradium';
export const FRENCH_PAGE = `${HUB}/phonon-40m-fr`;
const VOICES = `${HUB}/phonon-voices/resolve/main`;

const MODELS: Record<Lang, { url: string; needsAccount: boolean }> = {
  fr: { url: `${FRENCH_PAGE}/resolve/main`, needsAccount: true },
  // La version que phonon-tts utilise par défaut.
  en: { url: `${HUB}/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f`, needsAccount: false },
};

type Part = 'config' | 'tokenizer' | 'weights';
const FILES: Record<Part, string> = { config: 'config.json', tokenizer: 'tokenizer.json', weights: 'model.q8.gguf' };
const PARTS = Object.keys(FILES) as Part[];

const store = () => caches.open('voix-v1');
const keyOf = (lang: Lang, part: Part) => `https://voix.invalid/${lang}/${part}`;

export async function isInstalled(lang: Lang): Promise<boolean> {
  const cache = await store();
  return (await Promise.all(PARTS.map((p) => cache.match(keyOf(lang, p))))).every(Boolean);
}

export async function remove(lang: Lang): Promise<void> {
  const cache = await store();
  await Promise.all(PARTS.map((p) => cache.delete(keyOf(lang, p))));
}

/** Les fichiers installés, sous la forme attendue par phonon-tts. */
export async function open(lang: Lang) {
  const cache = await store();
  const urls: string[] = [];
  const read = async (part: Part) => {
    const hit = await cache.match(keyOf(lang, part));
    if (!hit) throw new MissingVoiceError();
    const url = URL.createObjectURL(await hit.blob());
    urls.push(url);
    return url;
  };
  const [config, tokenizer, q8] = await Promise.all([read('config'), read('tokenizer'), read('weights')]);
  return { spec: { config: config!, tokenizer: tokenizer!, weights: { q8: q8! } }, release: () => urls.forEach((u) => URL.revokeObjectURL(u)) };
}

export class MissingVoiceError extends Error {
  constructor() {
    super('La voix française n’est pas encore installée.');
  }
}

/** Hugging Face refuse le téléchargement : compte non connecté, ou conditions non acceptées. */
export class AccessError extends Error {}

/**
 * Télécharge une voix. Pour le français, c'est avec la session Hugging Face déjà ouverte dans
 * Chrome, donc avec les droits de la personne qui a accepté les conditions de Gradium.
 */
export async function install(lang: Lang, onProgress: (loaded: number, total: number) => void): Promise<void> {
  const { url, needsAccount } = MODELS[lang];
  const found = {} as Record<Part, Blob>;
  for (const part of PARTS) {
    const file = `${url}/${FILES[part]}`;
    // La version 0.1.0 laissait phonon-tts ranger la voix anglaise dans son propre cache.
    const response = (await caches.match(file)) ?? (await fetch(file, { credentials: needsAccount ? 'include' : 'omit' }).catch(() => null));
    if (!response) throw new Error('Impossible de joindre Hugging Face. Vérifie ta connexion.');
    if (response.status === 401 || response.status === 403) throw new AccessError();
    if (!response.ok || !response.body) throw new Error(`Hugging Face a répondu par une erreur ${response.status}.`);
    const total = Number(response.headers.get('content-length')) || 0;
    const chunks: BlobPart[] = [];
    let loaded = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array<ArrayBuffer>>) {
      chunks.push(chunk);
      loaded += chunk.length;
      if (part === 'weights') onProgress(loaded, total);
    }
    found[part] = new Blob(chunks);
  }
  await save(lang, found);
  if (lang === 'en') await caches.delete('phonon-tts-v1');
}

export type VoiceFiles = Partial<Record<Part, Blob>>;

/**
 * Ajoute à `found` les fichiers choisis à la main, reconnus par leur contenu et non par leur nom.
 * Installe la voix quand les trois y sont, et rend ceux qui manquent.
 */
export async function importFiles(lang: Lang, files: Iterable<File>, found: VoiceFiles): Promise<Part[]> {
  for (const file of files) {
    if (/\.(?:crdownload|part|download)$/i.test(file.name)) throw new Error('Un fichier est encore en cours de téléchargement. Attends qu’il soit complet.');
    const part = await identify(file);
    if (part) found[part] = file;
  }
  const missing = PARTS.filter((p) => !found[p]);
  if (!missing.length) await save(lang, found as Record<Part, Blob>);
  return missing;
}

export const fileName = (part: Part) => FILES[part];

async function identify(file: Blob): Promise<Part | null> {
  if ((await file.slice(0, 4).text()) === 'GGUF') return 'weights';
  if (file.size > 20e6) return null;
  try {
    const json = JSON.parse(await file.text());
    if (json?.flow_lm) return 'config';
    if (json?.model?.vocab) return 'tokenizer';
  } catch {
    // Pas du JSON : ce n'est pas un fichier de la voix.
  }
  return null;
}

async function save(lang: Lang, found: Record<Part, Blob>): Promise<void> {
  for (const part of PARTS) {
    if ((await identify(found[part])) !== part) throw new Error(`Le fichier ${FILES[part]} est incomplet ou illisible.`);
  }
  const cache = await store();
  for (const part of PARTS) await cache.put(keyOf(lang, part), new Response(found[part]));
}

export interface Voice {
  name: string;
  file: string;
  language: string;
  locale: string;
  gender: string;
}

const GENDER: Record<string, string> = { female: 'femme', male: 'homme' };
const ACCENT: Record<string, string> = { 'en-us': 'États-Unis', 'en-gb': 'Royaume-Uni', 'fr-ca': 'Québec' };

/** « Augustin, homme », « Freya, femme, Royaume-Uni ». */
export const voiceLabel = (v: Voice) => [v.name, GENDER[v.gender], ACCENT[v.locale]].filter(Boolean).join(', ');

const WEEK = 7 * 24 * 3600 * 1000;

/** Les timbres disponibles pour une langue. Gardés une semaine, puis réutilisés hors ligne. */
export async function listVoices(lang: Lang): Promise<Voice[]> {
  const cache = await store();
  const url = `${VOICES}/voices.jsonl`;
  let kept = await cache.match(url);
  if (!kept || Date.now() - Number(kept.headers.get('x-date')) > WEEK) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const fresh = new Response(await response.text(), { headers: { 'x-date': String(Date.now()) } });
      await cache.put(url, fresh.clone());
      kept = fresh;
    } catch {
      if (!kept) throw new Error('Impossible de charger la liste des voix. Vérifie ta connexion.');
    }
  }
  return parseVoices(await kept.text()).filter((v) => v.language === lang);
}

export function parseVoices(jsonl: string): Voice[] {
  return jsonl.split('\n').flatMap((line) => {
    if (!line.trim()) return [];
    try {
      const v = JSON.parse(line);
      const language = String(v.language ?? v.locale ?? '').slice(0, 2).toLowerCase();
      if (!v.name || !v.filename) return [];
      // Pirates, dragons et fées : amusants, mais pas pour lire un rapport.
      if (v.locale === 'characters') return [];
      return [{ name: v.name, file: v.filename, language, locale: String(v.locale ?? '').toLowerCase(), gender: String(v.gender ?? '').toLowerCase() }];
    } catch {
      return [];
    }
  });
}

/** Les octets d'un timbre, téléchargés une seule fois. */
export async function voiceBytes(voice: Voice): Promise<ArrayBuffer> {
  const cache = await store();
  const url = `${VOICES}/${voice.file.split('/').map(encodeURIComponent).join('/')}`;
  const kept = await cache.match(url);
  if (kept) return kept.arrayBuffer();
  const response = await fetch(url).catch(() => null);
  if (!response?.ok) throw new Error(`Impossible de télécharger la voix ${voice.name}. Vérifie ta connexion.`);
  const bytes = await response.arrayBuffer();
  await cache.put(url, new Response(bytes.slice(0)));
  return bytes;
}
