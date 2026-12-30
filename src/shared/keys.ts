import { t } from './i18n';

export const onMac = /mac/i.test(navigator.platform);

/** Les textes sont écrits avec les touches du Mac : ailleurs, on affiche celles du clavier utilisé. */
export const localKeys = (text: string) =>
  onMac ? text : text.replaceAll('⌥', 'Alt').replaceAll('⌘', 'Ctrl').replaceAll('⇧', t('Maj', 'Shift'));
