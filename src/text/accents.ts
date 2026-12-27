const ACCENTS: Record<string, string> = { '´': '\u0301', '`': '\u0300', '¨': '\u0308', ˆ: '\u0302', '˜': '\u0303', '¸': '\u0327' };

/** Les vieux documents LaTeX posent l'accent à côté de sa lettre : « r´esum´e », « na¨ıve ». */
export function joinAccents(text: string): string {
  return text
    .replace(/([´`¨ˆ˜])\s?([aeiouyncAEIOUYNCıȷ])/g, (_, accent: string, letter: string) =>
      ((letter === 'ı' ? 'i' : letter === 'ȷ' ? 'j' : letter) + ACCENTS[accent]).normalize('NFC'))
    .replace(/([cC])\s?¸|¸\s?([cC])/g, (_, a?: string, b?: string) => ((a ?? b) + ACCENTS['¸']!).normalize('NFC'));
}
