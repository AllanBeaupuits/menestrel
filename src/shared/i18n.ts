// La langue de l'interface, dans les pages comme dans les menus de l'application. À ne pas
// confondre avec celle de la voix, qui suit le document.

export type Language = 'fr' | 'en';
export let language: Language = 'fr';

/** Tout ce qui n'est pas « en » donne le français : la valeur vient d'un stockage ou d'une page. */
export function useLanguage(wanted: unknown): void {
  language = wanted === 'en' ? 'en' : 'fr';
}

/**
 * Un texte affiché, écrit côte à côte dans les deux langues. À appeler au moment de l'afficher : la
 * langue peut changer pendant que la page est ouverte.
 */
export const t = (french: string, english: string) => (language === 'en' ? english : french);
