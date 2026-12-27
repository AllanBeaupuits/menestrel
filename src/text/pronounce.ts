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

export function pronounce(text: string, lang: string): string {
  for (const [pattern, by] of lang === 'en' ? ENGLISH : FRENCH) {
    text = typeof by === 'string' ? text.replace(pattern, by) : text.replace(pattern, (...groups) => by(...(groups as string[])));
  }
  return text.replace(/ {2,}/g, ' ');
}
