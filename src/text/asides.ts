// Ce qui est entre parenthèses ou crochets : à sauter quand c'est une référence, à lire comme une
// incise sinon.

type Range = [start: number, end: number];

const YEAR = String.raw`(?:1[5-9]|20)\d{2}[a-z]?`;
const NAME = String.raw`(?:(?:de|du|des|la|le|van|von|der)\s+|d['’])*\p{Lu}[\p{L}'’.-]*`;
const SEE = String.raw`(?:(?:voir|cf\.?|see|e\.g\.,?|par ex(?:emple|\.),?|notamment)\s+(?:aussi\s+|also\s+)?)?`;
const PAGES = String.raw`(?:\s*[,:]\s*(?:pp?\.\s*|chap\.\s*|§\s*)?\d+(?:\s*[–-]\s*\d+)?)?`;

/** « Dupont, 2019 », « Dupont et al. 2019, p. 12 », « Martin & Petit, 2020 ». */
const CITATION = new RegExp(
  `^${SEE}${NAME}(?:` +
    // Plusieurs auteurs : la virgule avant l'année est facultative.
    String.raw`(?:(?:\s*,\s*|\s+)${NAME})*(?:\s*,)?\s+(?:et al\.?|(?:et|and|&)\s+(?:al\.?|${NAME}(?:\s+${NAME})*))\s*,?\s*` +
    `|` +
    // Un seul nom : elle est exigée, pour garder « (Paris 2024) ».
    String.raw`(?:\s+${NAME})*\s*,\s*(?:s\.\s?d\.)?` +
    String.raw`)${YEAR}(?:\s*,\s*${YEAR})*${PAGES}$`,
  'u',
);

/** « voir fig. 3 », « section 2.1 », « p. 12 », « tableaux 1 et 2 ». */
const CROSS_REFERENCE = new RegExp(
  String.raw`^(?:(?:voir|cf\.?|see)\s+)?(?:(?:aussi|also)\s+)?(?:(?:la|le|les|the)\s+|l['’])?` +
    String.raw`(?:fig(?:ures?|s?\.)?|tab(?:leaux?|les?|\.)?|sect(?:ions?|\.)|sec\.|§+|[ée]q(?:uations?|s?\.)?|annexes?|appendi(?:x|ces)|` +
    String.raw`chap(?:itres?|ters?|\.)?|pages?|pp?\.|notes?|encadrés?|ch\.|part(?:ies?|s)?)\s*` +
    String.raw`(?:\d+(?:\.\d+)*[a-z]?|[IVX]+|[A-Z])(?:\s*(?:,|et|and|à|to|–|-)\s*(?:\d+(?:\.\d+)*[a-z]?|[IVX]+|[A-Z]))*$`,
  'iu',
);

/** « 1 », « 2.3 », « 12a » : numéro d'équation ou de renvoi. Une année n'en est pas un. */
const NUMBER = /^\d{1,3}(?:\.\d+)*[a-z]?(?:\s*[,;–-]\s*\d{1,3})*$/;
/** « n = 24 », « p < 0,05 » */
const STATISTIC = /[=<>≤≥]/;
const LATIN = /^(?:ibid\.?|op\.? ?cit\.?|loc\.? ?cit\.?|id\.|sic|\.{3}|…)(?:,?\s*p\.\s*\d+)?$/i;

export function isReference(inside: string): boolean {
  const text = inside.replace(/\s+/g, ' ').trim();
  if (!text || LATIN.test(text) || NUMBER.test(text)) return true;
  if (STATISTIC.test(text) && !/\p{L}{4,}/u.test(text)) return true;
  return text.split(/\s*;\s*/).every((part) => CITATION.test(part) || CROSS_REFERENCE.test(part));
}

const CLOSING: Record<string, string> = { '(': ')', '[': ']' };
/** Au-delà, une parenthèse ouvrante est sans doute orpheline : on ne saute pas un paragraphe. */
const MAX_LENGTH = 600;

/**
 * Les passages d'un paragraphe à ne pas lire, parenthèses comprises.
 * @param all saute tout ce qui est entre parenthèses, pas seulement les références.
 */
export function skippedAsides(text: string, all: boolean): Range[] {
  const out: Range[] = [];
  const open: { at: number; close: string }[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (CLOSING[char]) open.push({ at: i, close: CLOSING[char]! });
    else if (char === ')' || char === ']') {
      const last = open.findLastIndex((o) => o.close === char);
      if (last < 0) continue; // « a) », « 1) »
      const { at } = open[last]!;
      open.length = last;
      const inside = text.slice(at + 1, i);
      // « f(x) », « élève(s) » : collé au mot, ce n'est pas une incise. Traité par speakAsides.
      const glued = char === ')' && at > 0 && /\p{L}/u.test(text[at - 1]!) && !/\s/.test(inside.trim());
      const skip = !glued && i - at <= MAX_LENGTH && ((all && char === ')') || isReference(inside));
      if (!skip) continue;
      // Une parenthèse sautée remplace celles qu'elle contient.
      while (out.length && out.at(-1)![0] > at) out.pop();
      out.push([at, i + 1]);
    }
  }
  return out;
}

/** Le texte de `from` à `to`, sans les passages sautés. */
export function withoutRanges(text: string, from: number, to: number, ranges: Range[]): string {
  let out = '';
  let at = from;
  for (const [start, end] of ranges) {
    if (end <= at || start >= to) continue;
    out += text.slice(at, Math.max(at, start));
    at = Math.min(to, end);
  }
  return out + text.slice(at, to);
}

const FUNCTION_OF: Record<string, string> = { fr: 'de', en: 'of' };

/** Donne aux parenthèses qui restent la forme d'une incise : une courte pause de chaque côté. */
export function speakAsides(text: string, lang: string): string {
  return (
    text
      // « élève(s) », « né(e)s » : on lit la forme simple.
      .replace(/(\p{L}{2,})\s?\((?:s|x|e|es|ne|nes|le|les|te|tes|trice|trices|euse|euses|ve|ves)\)s?(?!\p{L})/gu, '$1')
      .replace(/(?<!\p{L})(\p{L}) ?\((\p{L})\)/gu, `$1 ${FUNCTION_OF[lang] ?? 'de'} $2`)
      .replace(/^(\W*(?:\d{1,2}|\p{L}))[)\]]\s+/u, '$1. ')
      // « [la] loi », « (X) » : une insertion ou un symbole, pas une incise.
      .replace(/\[([^[\]]*)\]/g, '$1')
      .replace(/\((\p{L}{1,2})\)/gu, '$1')
      .replace(/\s*[([]\s*/g, ', ')
      .replace(/\s*[)\]]\s*(?=[.,;:!?…])/g, '')
      .replace(/\s*[)\]]\s*$/g, '')
      .replace(/\s*[)\]]\s*/g, ', ')
      .replace(/\s[–—]\s/g, ', ')
      .replace(/^[\s,]+/, '')
      .replace(/,(?:\s*,)+/g, ',')
      .replace(/([.!?…;:]),\s/g, '$1 ')
  );
}
