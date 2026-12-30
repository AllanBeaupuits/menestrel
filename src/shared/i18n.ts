// La langue de l'interface, dans les pages comme dans les menus de l'application. À ne pas
// confondre avec celle de la voix, qui suit le document.

export type Language = 'fr' | 'en';
export let language: Language = 'fr';

/**
 * La langue choisie dans les réglages. Sans choix, ou s'il n'a pas de sens, l'ordinateur décide : le
 * français s'il est en français, comme « fr-CA » ou « fr_FR.UTF-8 », et l'anglais sinon.
 */
export function useLanguage(chosen: unknown, computer: string = language): void {
  language = chosen === 'fr' || chosen === 'en' ? chosen : /^fr(?![a-z])/i.test(computer) ? 'fr' : 'en';
}

/**
 * Un texte affiché, écrit côte à côte dans les deux langues. À appeler au moment de l'afficher : la
 * langue peut changer pendant que la page est ouverte.
 */
export const t = (french: string, english: string) => (language === 'en' ? english : french);
