// Met une page dans la langue de l'interface : ce qui est écrit dans son HTML, en français, est
// remplacé par sa traduction. Ce que le code écrit lui-même passe par t(), dans i18n.ts.

import { platform } from '#plateforme';
import { ENGLISH } from './english';
import { language, useLanguage, type Language } from './i18n';
import { localKeys } from './keys';

// À part des autres réglages, car localStorage se lit sans attendre : la page n'apparaît pas
// d'abord en français. Et le moteur vocal de l'extension n'a pas accès à chrome.storage.
const KEY = 'langue';
const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'href'];

/** À appeler avant d'écrire dans la page. `refresh` refait, quand la langue change, ce qu'elle a écrit. */
export function translatePage(refresh = () => {}): void {
  const written = [...textsOf(document.documentElement)];
  const show = () => {
    useLanguage(localStorage.getItem(KEY), platform.language);
    document.documentElement.lang = language;
    for (const { text, write } of written) write(localKeys((language === 'en' && ENGLISH[text]) || text));
  };
  show();
  addEventListener('storage', ({ key }) => {
    if (key !== KEY) return;
    show();
    refresh();
  });
}

export function chooseLanguage(chosen: Language): void {
  localStorage.setItem(KEY, chosen);
  // Le navigateur prévient les autres pages, mais pas celle-ci.
  dispatchEvent(new StorageEvent('storage', { key: KEY }));
}

/** Les textes écrits dans une page. `translate="no"` met à l'abri ceux qui ne changent pas de langue. */
export function* textsOf(root: Node): Generator<{ text: string; attribute?: string; write(text: string): void }> {
  if (root.nodeType === Node.TEXT_NODE) {
    const node = root as Text;
    const [, before, text, after] = /^(\s*)([^]*?)(\s*)$/.exec(node.data)!;
    if (text) yield { text: text.replace(/\s+/g, ' '), write: (shown) => (node.data = before + shown + after) };
    return;
  }
  if (root.nodeType === Node.ELEMENT_NODE) {
    const element = root as Element;
    if (element.getAttribute('translate') === 'no') return;
    for (const attribute of ATTRIBUTES) {
      const text = element.getAttribute(attribute);
      if (text) yield { text, attribute, write: (shown) => element.setAttribute(attribute, shown) };
    }
    if (element.localName === 'template') yield* textsOf((element as HTMLTemplateElement).content);
  }
  for (const child of root.childNodes) yield* textsOf(child);
}
