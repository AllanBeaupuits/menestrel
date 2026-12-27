// Écrit en toutes lettres ce que le moteur vocal reçoit tel quel : unités, abréviations,
// fractions, écriture inclusive, signes de maths. Il s'occupe déjà des grands nombres, des
// pourcentages, des monnaies, des dates et des siècles.

type Rule = [pattern: RegExp, by: string | ((...groups: string[]) => string)];

const NUM = String.raw`(\d+(?:[.,]\d+)?|demi|quarts?|tiers)`;
const unit = (symbol: string, word: string): Rule => [
  new RegExp(String.raw`(?<![\p{L}\d])${NUM}[ \u00A0\u202F]?${symbol}(?![\p{L}\d²³/'’])`, 'gu'),
  `$1 ${word}`,
];
const per = (symbol: string, word: string): Rule => [
  new RegExp(String.raw`(?<=\d[ \u00A0\u202F]?)${symbol}(?![\p{L}\d])`, 'gu'),
  ` ${word}`,
];

const FRENCH: Rule[] = [
  // Écriture inclusive : « étudiant·e·s » se lit « étudiants ».
  [/(\p{L}{2,})[·•‧∙](?:\p{Ll}{1,5})[·•‧∙]?s\b/gu, '$1s'],
  [/(\p{L}{2,})[·•‧∙]\p{Ll}{1,5}\b/gu, '$1'],
  [/(\p{L}{3,})\.e\.s\b/gu, '$1s'],

  [/\bp\. ?ex\./gi, 'par exemple'],
  [/\bc(?:\.-à-|’est-à-|'est-à-)d\./gi, 'c’est-à-dire'],
  [/\bcf\.(?= )/gi, 'voir'],
  [/\bchap\. ?(?=[\dIVX])/gi, 'chapitre '],
  [/\bart\. ?(?=[\dLRD])/gi, 'article '],
  [/\bfigs?\. ?(?=\d)/gi, 'figure '],
  [/\btabl?\. ?(?=\d)/gi, 'tableau '],
  [/\bvol\. ?(?=\d)/gi, 'volume '],
  [/\bpp?\. ?(?=\d)/g, 'page '],
  [/\bs(?:ec|ect)\. ?(?=\d)/gi, 'section '],
  [/(?<!\p{L})[ée]q\. ?(?=\d)/giu, 'équation '],
  [/\benv\.(?= \d)/gi, 'environ'],
  [/\bvs\.?(?= )/g, 'contre'],
  [/ & /g, ' et '],

  // Heures et durées : « 8h-12h », « 14h30 », « 2 h 30 ».
  [/(\d)\s?h\s?[-–]\s?(?=\d{1,2}\s?h)/g, '$1 h à '],
  [/(?<![\d\p{L}])(\d{1,3})\s?h\s?(\d{2})(?![\d\p{L}])/gu, '$1 heures $2'],
  unit('h', 'heures'),
  [/(\d) ?°(?=[\s,.;)]|$)/g, '$1 degrés'],

  per('km/h', 'kilomètres-heure'), per('m/s[²2]', 'mètres par seconde carrée'), per('m/s', 'mètres par seconde'),
  per('g/L', 'grammes par litre'), per('mg/L', 'milligrammes par litre'), per('g/mol', 'grammes par mole'),
  per('€/kg', 'euros le kilo'), per('€/h', 'euros de l’heure'), per('€/mois', 'euros par mois'), per('€/an', 'euros par an'),
  unit('kg', 'kilos'), unit('mg', 'milligrammes'), unit('[µμ]g', 'microgrammes'), unit('g', 'grammes'),
  unit('(?:ml|mL)', 'millilitres'), unit('(?:cl|cL)', 'centilitres'), unit('(?:dl|dL)', 'décilitres'), unit('(?:hl|hL)', 'hectolitres'),
  unit('[lL]', 'litres'), unit('km', 'kilomètres'), unit('cm', 'centimètres'), unit('mm', 'millimètres'),
  unit('[µμ]m', 'micromètres'), unit('nm', 'nanomètres'), unit('m', 'mètres'), unit('ha', 'hectares'),
  unit('min', 'minutes'), unit('ms', 'millisecondes'), unit('s', 'secondes'),
  unit('kWh', 'kilowattheures'), unit('MWh', 'mégawattheures'), unit('kW', 'kilowatts'), unit('MW', 'mégawatts'), unit('W', 'watts'),
  unit('Hz', 'hertz'), unit('kHz', 'kilohertz'), unit('MHz', 'mégahertz'), unit('GHz', 'gigahertz'),
  unit('[kK]o', 'kilooctets'), unit('Mo', 'mégaoctets'), unit('Go', 'gigaoctets'), unit('To', 'téraoctets'),

  [/(?<![\d/.,])1\/2(?![\d/])/g, 'un demi'],
  [/(?<![\d/.,])1\/3(?![\d/])/g, 'un tiers'],
  [/(?<![\d/.,])2\/3(?![\d/])/g, 'deux tiers'],
  [/(?<![\d/.,])1\/4(?![\d/])/g, 'un quart'],
  [/(?<![\d/.,])3\/4(?![\d/])/g, 'trois quarts'],
  [/\b1ers\b/g, 'premiers'],
  [/\b1(?:re|ère)s?\b/g, 'première'],
  [/\b1er\b(?! (?:janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc))/g, 'premier'],
  [
    /\b(\d{1,2})(?:ième|ème|eme|è|e)(s?)(?!\p{L})/gu,
    (all, n, s) => (ORDINALS[Number(n)] ? ORDINALS[Number(n)] + s : all),
  ],

  // « − » (signe moins typographique) devant un nombre.
  [/(?<=^|[\s(,;])−\s?(?=\d)/g, 'moins '],
  [/ ?∈ ?/g, ' appartient à '],
  [/ ?∉ ?/g, ' n’appartient pas à '],
  [/∀ ?/g, 'pour tout '],
  [/∃ ?/g, 'il existe '],
  [/∞/g, 'l’infini'],
  [/(?<=[\p{L}\d)|]) ?> ?(?=[\p{L}\d−-])/gu, ' supérieur à '],
  [/(?<=[\p{L}\d)|]) ?< ?(?=[\p{L}\d−-])/gu, ' inférieur à '],
  [/(?<=[\p{L}\d)]) − (?=[\p{L}\d(])/gu, ' moins '],
  [/ ?(?:→|⟶|⇒|➔) ?/g, ', '],
];

const ORDINALS: Record<number, string> = Object.fromEntries(
  ('deuxième troisième quatrième cinquième sixième septième huitième neuvième dixième onzième douzième treizième ' +
    'quatorzième quinzième seizième dix-septième dix-huitième dix-neuvième vingtième').split(' ').map((word, i) => [i + 2, word]),
);

const ENGLISH: Rule[] = [
  [/\be\. ?g\.,?\s*/gi, 'for example, '],
  [/\bi\. ?e\.,?\s*/gi, 'that is, '],
  [/\bcf\.(?= )/gi, 'see'],
  [/\bfigs?\. ?(?=\d)/gi, 'figure '],
  [/\bsec\. ?(?=\d)/gi, 'section '],
  [/\beq\. ?(?=\d)/gi, 'equation '],
  [/\bpp?\. ?(?=\d)/g, 'page '],
  [/\bvs\.?(?= )/g, 'versus'],
  [/\bet al\./g, 'and others'],
  [/ & /g, ' and '],
  [/(?<=^|[\s(,;])−\s?(?=\d)/g, 'minus '],
  [/ ?(?:→|⟶|⇒|➔) ?/g, ', '],
];

const WORDS: Record<string, Record<'to' | 'minus' | 'over' | 'about' | 'number' | 'section' | 'and' | 'power', string>> = {
  fr: { to: 'à', minus: 'moins', over: 'sur', about: 'environ', number: 'numéro', section: 'paragraphe', and: 'et', power: 'puissance' },
  en: { to: 'to', minus: 'minus', over: 'over', about: 'about', number: 'number', section: 'section', and: 'and', power: 'to the power of' },
};
const DASH = '[-‐‑‒–—―−]';

/**
 * Aucun signe ne doit arriver nu à la voix : elle dirait « dash », « slash » ou « underscore ».
 * Un tiret isolé devient une pause ; les traits d'union à l'intérieur des mots restent.
 */
function speakSymbols(text: string, lang: string): string {
  const w = WORDS[lang] ?? WORDS.fr!;
  const re = (pattern: string) => new RegExp(pattern, 'gu');
  return (
    text
      .replace(re(`(\\d)\\s*${DASH}\\s*(?=\\d[\\d.,]*\\s*=)`), `$1 ${w.minus} `)
      .replace(re(`(?<=\\d) ${DASH} (?=\\d)`), ` ${w.to} `)
      .replace(re(`(?<=^|\\s)${DASH}+(?=\\s|$|[,.;:!?])`), ',')
      .replace(/(?<=\p{L})[–‒](?=\p{L})/gu, '-')
      .replace(/\s*[—―]\s*/g, ', ')
      // « -mot », « sous- et sur- », « --option »
      .replace(re(`(?<=^|\\s)${DASH}+(?=\\p{L})`), '')
      .replace(re(`(?<=[\\p{L}\\d])${DASH}+(?=\\s|$|[,.;:!?])`), '')
      .replace(/-{2,}/g, ', ')

      .replace(/(?<![\d/])((?:1[89]|20)\d{2})\/((?:1[89]|20)\d{2})(?![\d/])/g, '$1 $2')
      // « 14/20 » est une note, mais « le 12/03 » une date. En anglais, le moteur s'en sort seul.
      .replace(/(?<![\d/.,]|\b(?:le|du|au|dès|avant|après) )(\d{1,3})\/(\d{1,3})(?![\d/])/g, (all, a, b) => (lang === 'en' ? all : `${a} ${w.over} ${b}`))
      .replace(/(?<=\p{L})\/(?=\p{L})/gu, ' ')
      .replace(/\s\/+\s/g, ', ')

      .replace(/(\w)\s?\^\s?(?=[\w-])/g, `$1 ${w.power} `)
      .replace(/~\s?(?=\d)/g, `${w.about} `)
      .replace(/#\s?(?=\d)/g, `${w.number} `)
      .replace(/§+\s?(?=\d)/g, `${w.section} `)
      .replace(/(?<=\p{L})&(?=\p{L})/gu, ` ${w.and} `)
      .replace(/\s[|¦‖]+\s/g, ', ')
      // « C# » se dit ; partout ailleurs, ces signes ne sont que de la mise en forme.
      .replace(/(?<![A-Z])#/g, ' ')
      .replace(/[_|¦‖\\^~`<>{}§¶†‡¤¨¯¸´ˆ˜]/g, ' ')
      .replace(/(?!°)[\p{So}\p{Co}\p{Cn}\p{Sk}]/gu, ' ')
      // Filet de sécurité : hors d'un mot ou d'un nombre négatif, plus aucun tiret ne passe.
      .replace(re(`(?<![\\p{L}\\p{N}])${DASH}+(?!\\p{N})|${DASH}+(?![\\p{L}\\p{N}])`), ', ')
      .replace(/\s+([,.;:!?])/g, (all, mark) => (mark === ',' || mark === '.' ? mark : all))
      .replace(/([,;:])(?:\s*,)+/g, '$1')
      .replace(/,\s*(?=[.;:!?])/g, '')
      .replace(/^[\s,]+/, '')
  );
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
const fromRoman = (text: string) =>
  [...text.toUpperCase()].reduce((sum, c, i, all) => sum + (ROMAN[c]! < (ROMAN[all[i + 1]!] ?? 0) ? -ROMAN[c]! : ROMAN[c]!), 0);
const VALID_ROMAN = 'C{0,3}(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})';

/** « Chapitre IV », ou « IV » seul en titre, se lisent « Chapitre 4 » et « 4 ». */
function readRoman(text: string): string {
  const named = new RegExp(
    `(?<!\\p{L})(chapitre|chapter|partie|part|livre|book|acte|act|scène|scene|tome|volume|section|titre|annexe)(\\s+)(${VALID_ROMAN})(?![\\p{L}’'])`,
    'giu',
  );
  const alone = new RegExp(`^(${VALID_ROMAN})(?=[.:]?$|[.:]\\s)`, 'u');
  return text
    .replace(named, (all, word: string, space: string, number: string) => (number ? word + space + fromRoman(number) : all))
    .replace(alone, (all, number: string) => (number ? String(fromRoman(number)) : all));
}

export function pronounce(text: string, lang: string): string {
  text = readRoman(text);
  for (const [pattern, by] of lang === 'en' ? ENGLISH : FRENCH) {
    text = typeof by === 'string' ? text.replace(pattern, by) : text.replace(pattern, (...groups) => by(...(groups as string[])));
  }
  return speakSymbols(text, lang).replace(/ {2,}/g, ' ');
}
