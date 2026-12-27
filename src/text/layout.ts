// Transforme les morceaux de texte positionnés d'un PDF en un texte continu et lisible à
// voix haute, tout en gardant la correspondance caractère par caractère avec la page.

import { joinAccents } from './accents';

export interface RawItem {
  str: string;
  /** Position dans la page à l'échelle 1 : x à gauche, y (ligne de base) vers le bas. */
  x: number;
  y: number;
  w: number;
  /** Taille du texte. */
  h: number;
  /** Inclinaison en radians. */
  angle: number;
  font: string;
  eol: boolean;
}

export interface RawPage {
  width: number;
  height: number;
  /** L'indice dans ce tableau est aussi celui du <span> dans la couche de texte de pdf.js. */
  items: RawItem[];
}

/** Un bout de `text` qui vient d'un seul morceau de page. */
export interface Run {
  start: number;
  end: number;
  page: number;
  item: number;
  /** Position du premier caractère dans le morceau. */
  offset: number;
}

export interface Para {
  start: number;
  end: number;
  heading: boolean;
}

export interface DocText {
  text: string;
  runs: Run[];
  paras: Para[];
}

interface Line {
  page: number;
  items: number[];
  text: string;
  x0: number;
  x1: number;
  y: number;
  h: number;
  font: string;
}

const ENDS_SENTENCE = /[.!?…:][»"”’')\]\s]*$/u;
const SYMBOL_BULLET = /^\s*[•◦▪‣●○■□➢✓]/u;
const SOFT_BULLET = /^\s*(?:[–—-]\s|\d{1,2}[.)]\s|[a-zA-Z][)]\s)/u;
const PAGE_NUMBER = /^\W*(?:page\s*)?(?:\d{1,4}|[ivxlc]{1,7})(?:\s*(?:\/|sur|of|de)\s*\d{1,4})?\W*$/iu;
const FOOTNOTE_MARK = /^\s*(?:\[?\d{1,3}\]?|[*†‡§])[\s.)]?/u;

/**
 * @param clean retire ce qui gêne l'écoute : en-têtes, pieds de page, numéros, notes et appels
 * de note.
 */
export function buildDocument(pages: RawPage[], clean = true): DocText {
  const lines = pages.flatMap((page, index) => linesOf(page, index));
  const body = bodySize(lines);
  const kept = clean ? dropContents(dropFootnotes(dropMargins(lines, pages, body), pages, body)) : lines;
  const byPage = Map.groupBy(kept, (l) => l.page);
  const gaps = pages.map((_, i) => medianGap(byPage.get(i) ?? []));
  const words = vocabulary(kept);

  const runs: Run[] = [];
  const paras: (Para & { label: boolean })[] = [];
  const parts: string[] = [];
  // Le paragraphe en cours est construit à part : chercher sa fin dans le texte entier serait
  // bien trop lent sur un livre.
  let base = 0;
  let text = '';
  let paraLines: Line[] = [];

  const closePara = () => {
    if (text) {
      paras.push({ start: base, end: base + text.length, heading: isHeading(paraLines, text, body), label: isLabel(paraLines, text, body) });
      parts.push(text);
      base += text.length + 1;
    }
    text = '';
    paraLines = [];
  };

  for (const line of kept) {
    const prev = paraLines.at(-1);
    if (!prev || startsParagraph(paraLines, line, gaps[line.page] ?? 0)) {
      closePara();
    } else if (/\p{L}[-‐‑\u00AD]$/u.test(text) && /^\s*[´`¨ˆ¸˜]?\p{Ll}/u.test(line.text)) {
      if (!keepsHyphen(text, line.text, words)) {
        text = text.slice(0, -1);
        const last = runs.at(-1);
        if (last && last.end > base + text.length) last.end = base + text.length;
      }
    } else if (!/\s$/.test(text)) {
      // Une lettrine se colle au mot qu'elle commence.
      const dropCap = prev.text.trim().length === 1 && prev.h > 1.6 * line.h;
      if (!dropCap) text += ' ';
    }
    paraLines.push(line);
    text = appendLine(text, base, line, pages[line.page]!, runs, clean);
  }
  closePara();
  const full = parts.join('\n');
  return { text: full, runs, paras: clean ? dropBibliography(dropLabels(paras), full) : paras };
}

function linesOf(page: RawPage, index: number): Line[] {
  const lines: Line[] = [];
  let current: number[] = [];
  const flush = () => {
    if (current.some((i) => page.items[i]!.str.trim())) lines.push(makeLine(page, index, current));
    current = [];
  };
  page.items.forEach((item, i) => {
    const blank = !item.str.trim();
    // Texte vertical ou en biais : tampons, filigranes, axes de graphiques.
    if (!blank && Math.abs(item.angle) > 0.09) return;
    if (!blank && current.length) {
      const last = lastVisible(page, current);
      if (last) {
        const size = Math.max(last.h, item.h);
        const sameLine = Math.abs(item.y - last.y) < 0.6 * size && item.x > last.x + last.w - size;
        if (!sameLine) flush();
      }
    }
    current.push(i);
    if (item.eol) flush();
  });
  flush();
  return lines;
}

function lastVisible(page: RawPage, indices: number[]): RawItem | undefined {
  for (let i = indices.length - 1; i >= 0; i--) {
    const item = page.items[indices[i]!]!;
    if (item.str.trim()) return item;
  }
  return undefined;
}

function makeLine(page: RawPage, index: number, items: number[]): Line {
  const visible = items.map((i) => page.items[i]!).filter((it) => it.str.trim());
  // La taille et la police de la ligne sont celles de la majorité de ses caractères.
  const main = weightedMode(visible.map((it) => [`${it.h.toFixed(1)}|${it.font}`, it.str.length] as const));
  const lead = visible.find((it) => `${it.h.toFixed(1)}|${it.font}` === main) ?? visible[0]!;
  return {
    page: index,
    items,
    text: items.map((i) => page.items[i]!.str).join(''),
    x0: Math.min(...visible.map((it) => it.x)),
    x1: Math.max(...visible.map((it) => it.x + it.w)),
    y: lead.y,
    h: lead.h,
    font: lead.font,
  };
}

function weightedMode(entries: (readonly [string, number])[]): string | undefined {
  const weights = new Map<string, number>();
  for (const [key, n] of entries) weights.set(key, (weights.get(key) ?? 0) + n);
  return [...weights].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function bodySize(lines: Line[]): number {
  return Number(weightedMode(lines.map((l) => [String(Math.round(l.h * 2) / 2), l.text.length] as const)) ?? 10);
}

/** Retire les numéros de page, et les lignes de marge qui se répètent ou restent à l'écart du texte. */
function dropMargins(lines: Line[], pages: RawPage[], body: number): Line[] {
  const height = (l: Line) => l.y / pages[l.page]!.height;
  const inMargin = (l: Line) => height(l) < 0.13 || height(l) > 0.9;
  const key = (l: Line) =>
    `${l.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase()}|${Math.round(l.y / 6)}`;
  const seen = new Map<string, Set<number>>();
  for (const l of lines) {
    if (!inMargin(l)) continue;
    const on = seen.get(key(l)) ?? new Set();
    seen.set(key(l), on.add(l.page));
  }
  const repeated = Math.min(3, Math.max(2, pages.length));
  const byPage = Map.groupBy(lines, (l) => l.page);
  return lines.filter((l) => {
    const others = byPage.get(l.page)!.filter((o) => o !== l && Math.abs(o.y - l.y) > 0.5 * l.h);
    const above = others.every((o) => o.y > l.y);
    const below = others.every((o) => o.y < l.y);
    if ((above || below) && (height(l) < 0.15 || height(l) > 0.82) && PAGE_NUMBER.test(l.text)) return false;
    if (!inMargin(l)) return true;
    if ((seen.get(key(l))?.size ?? 0) >= repeated) return false;
    // Titre courant d'un document trop bref pour qu'il se répète.
    const gap = Math.min(...others.map((o) => o.y - l.y));
    return !(above && l.page > 0 && l.h < 1.05 * body && gap > 2 * l.h && !ENDS_SENTENCE.test(l.text));
  });
}

/** Retire les notes : petites lignes en bas de page qui commencent par un appel de note. */
function dropFootnotes(lines: Line[], pages: RawPage[], body: number): Line[] {
  const dropped = new Set<Line>();
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i]!;
    const low = first.y > 0.6 * pages[first.page]!.height;
    const small = (l: Line) => l.h < 0.9 * body;
    if (!low || !small(first) || !FOOTNOTE_MARK.test(first.text)) continue;
    for (let j = i; j < lines.length; j++) {
      const l = lines[j]!;
      if (l.page !== first.page || !small(l) || (j > i && l.y < lines[j - 1]!.y - l.h)) break;
      dropped.add(l);
    }
  }
  return lines.filter((l) => !dropped.has(l));
}

function medianGap(lines: Line[]): number {
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const dy = lines[i]!.y - lines[i - 1]!.y;
    if (dy > 0.3 * lines[i]!.h && dy < 3 * lines[i]!.h) gaps.push(dy);
  }
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] ?? 0;
}

function startsParagraph(para: Line[], line: Line, gap: number): boolean {
  const prev = para.at(-1)!;
  if (prev.text.trim().length === 1 && prev.h > 1.6 * line.h) return false;
  const ratio = line.h / prev.h;
  if (ratio > 1.12 || ratio < 0.89) return true;

  const ended = ENDS_SENTENCE.test(prev.text);
  if (SYMBOL_BULLET.test(line.text)) return true;
  const inList = SYMBOL_BULLET.test(para[0]!.text) || SOFT_BULLET.test(para[0]!.text);
  if (SOFT_BULLET.test(line.text) && (ended || inList || /;\s*$/.test(prev.text))) return true;

  const dy = line.y - prev.y;
  const newColumn = line.page !== prev.page || dy < -0.5 * line.h;
  // Une phrase coupée par un changement de page ou de colonne continue.
  if (newColumn) return ended && /^\W*[\p{Lu}\d]/u.test(line.text);

  // L'interligne du corps du texte est trop serré pour juger un titre sur plusieurs lignes.
  const usual = Math.max(gap, 1.25 * line.h);
  if (dy > 1.45 * usual) return true;
  const right = Math.max(line.x1, ...para.slice(-6).map((l) => l.x1));
  const short = prev.x1 < right - 0.12 * (right - Math.min(prev.x0, line.x0));
  if (ended && (short || line.x0 - prev.x0 > 0.9 * line.h)) return true;
  return line.font !== prev.font && short && (dy > 1.1 * usual || prev.font !== para[0]!.font || para.length === 1);
}

function isHeading(lines: Line[], text: string, body: number): boolean {
  if (SYMBOL_BULLET.test(text) || SOFT_BULLET.test(text) && !/^\s*\d/.test(text)) return false;
  if (ENDS_SENTENCE.test(text) || /[;,]\s*$/.test(text) || text.length > 200) return false;
  return lines.every((l) => l.h > 1.1 * body) || (lines.length <= 2 && text.length < 90);
}

/** Un petit texte sans ponctuation, comme les légendes à l'intérieur d'un schéma. */
function isLabel(lines: Line[], text: string, body: number): boolean {
  return text.length < 40 && !ENDS_SENTENCE.test(text) && lines.every((l) => l.h < 0.95 * body);
}

/** Retire l'intérieur des schémas : au moins trois petits textes sans ponctuation à la suite. */
function dropLabels<T extends { label: boolean }>(paras: T[]): T[] {
  const dropped = new Set<T>();
  for (let i = 0; i < paras.length; i++) {
    let end = i;
    while (end < paras.length && paras[end]!.label) end++;
    if (end - i >= 3) paras.slice(i, end).forEach((p) => dropped.add(p));
    i = end;
  }
  return paras.filter((p) => !dropped.has(p));
}

const CONTENTS = /^\s*(?:table des mati[èe]res|sommaire|(?:table of )?contents|liste? des (?:figures|tableaux)|list of (?:figures|tables))\s*$/iu;
const LEADERS = /(?:[.·…]\s?){4,}\s*(?:\d+|[ivxlc]+)\s*$/iu;

/** Retire les sommaires : l'écoute n'en a que faire. */
function dropContents(lines: Line[]): Line[] {
  const dropped = new Set(lines.filter((l) => LEADERS.test(l.text)));
  lines.forEach((line, at) => {
    if (!CONTENTS.test(joinAccents(line.text))) return;
    // « Chapitre 1 », en grand juste après le sommaire, n'en est pas une ligne.
    const size = 1.25 * (lines[at + 1]?.h ?? 0);
    const entry = (l: Line | undefined) => l !== undefined && l.h < size && (LEADERS.test(l.text) || /\s\d{1,4}\s*$/.test(l.text));
    let last = at;
    // Un titre trop long passe à la ligne : on tolère deux lignes sans numéro.
    for (let i = at + 1; i <= last + 3; i++) if (entry(lines[i])) last = i;
    if (last - at >= 2) for (let i = at; i <= last; i++) dropped.add(lines[i]!);
  });
  return lines.filter((l) => !dropped.has(l));
}

const BIBLIOGRAPHY = /^\W*(?:[\dIVX]+[.)]?\s*)?(?:r[ée]f[ée]rences?(?: bibliographiques)?|bibliographie|bibliography|works cited|ouvrages cités|webographie|sitographie)\s*:?\s*$/iu;

/** Retire la bibliographie, à condition que ce qui suit le titre ressemble bien à des références. */
function dropBibliography<T extends Para>(paras: T[], text: string): T[] {
  const say = (p: T) => joinAccents(text.slice(p.start, p.end));
  const isEntry = (p: T) => /^\s*\[[\w+]+\]|\b(?:1[89]|20)\d{2}\b|https?:|doi/iu.test(say(p));
  const dropped = new Set<T>();
  paras.forEach((para, at) => {
    if (!BIBLIOGRAPHY.test(say(para))) return;
    let end = at + 1;
    while (end < paras.length && !(paras[end]!.heading && !isEntry(paras[end]!) && say(paras[end]!).length > 3)) end++;
    const entries = paras.slice(at + 1, end);
    if (entries.length && entries.filter(isEntry).length >= entries.length / 2) paras.slice(at, end).forEach((p) => dropped.add(p));
  });
  return paras.filter((p) => !dropped.has(p));
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const isRaised = (item: RawItem, line: Line) => item.h < 0.8 * line.h && item.y < line.y - 0.15 * line.h;

function appendLine(text: string, base: number, line: Line, page: RawPage, runs: Run[], clean: boolean): string {
  let last: RawItem | undefined;
  for (const index of line.items) {
    const item = page.items[index]!;
    if (!item.str) continue;
    if (clean && isNoteCall(item, line, text)) continue;
    let from = 0;
    if (/^\s/.test(item.str) && (/\s$/.test(text) || !text)) from = item.str.length - item.str.trimStart().length;
    if (from >= item.str.length) continue;
    // pdf.js signale les espaces, sauf quand deux mots sont simplement posés à distance.
    if (last && item.str.trim() && item.x - (last.x + last.w) > 0.25 * line.h && !/\s$/.test(text) && !/^\s/.test(item.str)) {
      text += ' ';
    }
    // « m2 » avec un 2 surélevé devient « m² », que la voix sait lire.
    const str = isRaised(item, line) && /^\d+$/.test(item.str) ? item.str.replace(/\d/g, (d) => SUPERSCRIPT[Number(d)]!) : item.str;
    runs.push({ start: base + text.length, end: base + text.length + item.str.length - from, page: line.page, item: index, offset: from });
    text += str.slice(from);
    if (item.str.trim()) last = item;
  }
  return text;
}

/** Un petit chiffre surélevé après un mot est un appel de note ; après « m » ou « 10 », un exposant. */
function isNoteCall(item: RawItem, line: Line, before: string): boolean {
  if (!isRaised(item, line)) return false;
  if (!/^[\d,\s*†‡§]+$/.test(item.str) || !item.str.trim()) return false;
  return /(?:\p{L}{3,}|[.,;:!?»)\]”"])\s*$/u.test(before);
}

function vocabulary(lines: Line[]): Set<string> {
  const words = new Set<string>();
  for (const line of lines) {
    for (const [word] of line.text.toLowerCase().matchAll(/\p{L}+(?:-\p{L}+)*(?!-?$)/gu)) words.add(word);
  }
  return words;
}

const AFTER_HYPHEN = /^(?:ci|là|il|ils|elle|elles|on|je|tu|nous|vous|moi|toi|lui|leur|même|mêmes|ce|être|dire|vis|t|le|la|les|en|y)$/;
const BEFORE_HYPHEN = /(?:^|-)(?:peut|est|sont|c'est|vis|rendez|demi|semi|non|sous|mi|ex|quasi|celui|celle|ceux|celles|lui|eux|nous|vous|self|well|t|à)$/;

/** Vrai si le trait d'union en fin de ligne appartient au mot (« peut-/être »), pas à la coupure. */
function keepsHyphen(before: string, after: string, words: Set<string>): boolean {
  const left = /[\p{L}'’-]+(?=[-‐‑\u00AD]$)/u.exec(before)?.[0].toLowerCase().replace('’', "'") ?? '';
  const right = /^\s*(\p{L}+)/u.exec(after)?.[1]?.toLowerCase() ?? '';
  if (words.has(`${left}-${right}`)) return true;
  if (words.has(left + right)) return false;
  return AFTER_HYPHEN.test(right) || BEFORE_HYPHEN.test(left);
}
