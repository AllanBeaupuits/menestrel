import { joinAccents } from './accents';
import { skippedAsides, speakAsides, withoutRanges } from './asides';
import type { DocText } from './layout';
import { pronounce } from './pronounce';

export interface Sentence {
  start: number;
  end: number;
  /** Ce qui est envoyé à la voix. */
  speech: string;
  /** Silence après la phrase, en millisecondes. */
  pause: number;
}

const MAX_LENGTH = 300;
const PAUSE = { heading: 600, paragraph: 420, sentence: 170, clause: 40 };

// Ces points ne terminent pas une phrase.
const ABBREVIATION =
  /(?:^|[\s(«"'’])(?:MM?|Mmes?|Mlles?|Mrs?|Ms|Dr|Pr|Prof|Me|Ste?|pp?|figs?|cf|art|al|vol|nos?|n°|[eé]ds?|ex|env|chap|sect?|[eé]q|r[eé]f|tab|t[eé]l|av|apr|vs|e\.g|i\.e|c\.-à-d|\p{Lu})\.\s*$/iu;
const LIST_NUMBER = /^\W*(?:\d+(?:\.\d+)*|\p{L}|[IVX]+)[.)]\s*$/u;

/** Un texte continu et ses paragraphes : ce qu'il faut pour le découper en phrases. */
export type ReadableText = Pick<DocText, 'text' | 'paras'>;

export interface ReadingOptions {
  /** Saute références, notes et adresses. */
  clean?: boolean;
  /** Saute tout ce qui est entre parenthèses. */
  skipParens?: boolean;
}

export function splitSentences(doc: ReadableText, lang: string, options: ReadingOptions = {}): Sentence[] {
  const { clean = true, skipParens = false } = options;
  const segmenter = new Intl.Segmenter(lang, { granularity: 'sentence' });
  const out: Sentence[] = [];
  for (const para of doc.paras) {
    const text = doc.text.slice(para.start, para.end);
    const skipped = clean || skipParens ? skippedAsides(text, skipParens) : [];
    const pieces: [number, number][] = [];
    for (const { index, segment } of segmenter.segment(text)) {
      const prev = pieces.at(-1);
      const before = prev && text.slice(...prev);
      // Un point dans une parenthèse sautée ne termine pas la phrase qui l'entoure.
      const inSkipped = skipped.some(([start, end]) => start < index && index < end);
      if (prev && (inSkipped || ABBREVIATION.test(before!) || LIST_NUMBER.test(before!) || /^[´`¨ˆ¸˜]?\p{Ll}/u.test(segment))) {
        prev[1] = index + segment.length;
      } else pieces.push([index, index + segment.length]);
    }
    const first = out.length;
    for (const [from, to] of pieces) {
      const clauses = splitLong(text, from, to);
      clauses.forEach(([a, b], i) => {
        const speech = toSpeech(withoutRanges(text, a, b, skipped), lang, clean, i === clauses.length - 1);
        if (!speech) return;
        const lead = text.slice(a, b).length - text.slice(a, b).trimStart().length;
        out.push({
          start: para.start + a + lead,
          end: para.start + a + text.slice(a, b).trimEnd().length,
          speech,
          pause: i < clauses.length - 1 ? PAUSE.clause : PAUSE.sentence,
        });
      });
    }
    if (out.length > first) out.at(-1)!.pause = para.heading ? PAUSE.heading : PAUSE.paragraph;
  }
  return out;
}

/** Coupe une très longue phrase à une ponctuation, au plus près du milieu. */
function splitLong(text: string, from: number, to: number): [number, number][] {
  if (to - from <= MAX_LENGTH) return [[from, to]];
  const middle = (from + to) / 2;
  const nearest = (pattern: RegExp) => {
    let best = -1;
    for (const m of text.slice(from, to).matchAll(pattern)) {
      const at = from + m.index + m[0].length;
      if (at - from < 40 || to - at < 40) continue;
      if (best < 0 || Math.abs(at - middle) < Math.abs(best - middle)) best = at;
    }
    return best;
  };
  let cut = nearest(/[;:]\s+/g);
  if (cut < 0) cut = nearest(/,\s+/g);
  if (cut < 0) cut = nearest(/\s+/g);
  if (cut < 0) return [[from, to]];
  return [...splitLong(text, from, cut), ...splitLong(text, cut, to)];
}

/** Prépare une phrase pour la voix. Vide s'il n'y a rien à dire. */
export function toSpeech(raw: string, lang = 'fr', clean = true, last = true): string {
  let t = joinAccents(raw)
    // Certaines polices codent leurs espaces, ou des lettres inconnues, par des caractères de contrôle.
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\uE000-\uF8FF\uFFFD-\uFFFF]/g, ' ')
    // Titres aux lettres écartées : « T I T R E ».
    .replace(/(?<!\S)\p{L}(?: \p{L}){3,}(?!\S)/gu, (word) => word.replaceAll(' ', ''))
    .replace(/[\uFB00-\uFB06]/g, (c) => c.normalize('NFKC'))
    .normalize('NFC')
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/\.{4,}|(?:\s\.){3,}|…{2,}|_{3,}/g, ', ')
    .replace(/^\s*[•◦▪‣●○■□➢✓–—-]\s*/u, '');
  if (clean) {
    // Adresses groupées et marques d'affiliation des articles : « {a,b}@labo.fr », « Dupont∗† ».
    t = t.replace(/\{[^{}]{1,300}\}\s?@\S+/g, '').replace(/(?<=\p{L}{3})[∗*†‡§¶#$+]+(?=[\s,;.]|$)/gu, '');
    // Une adresse coupée en fin de ligne reprend après l'espace : « /page? v=2 ».
    t = t.replace(/https?:\/\/(?:www\.)?([^\s/)]+)[^\s)]*(?:(?<=[/?&=_-])\s[^\s)]*[/?&=][^\s)]*)*/g, (_, site: string) => site.replaceAll('-', ' '));
  }
  t = speakAsides(t.replace(/\s+/g, ' '), lang).replace(/\s+([,.])/g, '$1').replace(/^[\s,;:.]+/, '').trim();
  const hadLetters = /\p{L}/u.test(t);
  t = pronounce(t, lang).trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return '';
  // Nombres isolés d'un graphique, morceaux de formule : rien qui se comprenne à l'oreille.
  if (clean && (!hadLetters || (/^[\p{L}\s]$|[=+<>≤≥λ∑∫]/u.test(t) && !/\p{L}{4,}/u.test(t)))) return '';
  // Un titre tout en capitales serait lu comme un sigle.
  const letters = t.replace(/[^\p{L}]/gu, '');
  if (letters.length > 6 && letters === letters.toLocaleUpperCase()) {
    t = t.toLocaleLowerCase().replace(/\p{L}/u, (c) => c.toLocaleUpperCase());
  }
  if (last && !/[.!?…:;,][»"”’')\]\s]*$/u.test(t)) t += '.';
  return t;
}

/** Indice de la phrase qui contient `offset`, ou de la suivante. */
export function sentenceAt(sentences: Sentence[], offset: number): number {
  let lo = 0;
  let hi = sentences.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sentences[mid]!.end <= offset) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo);
}
