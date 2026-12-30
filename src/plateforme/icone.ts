// L'infobulle de l'icône de l'extension suit la langue de l'interface. Le service worker, qui la
// remet au démarrage car Chrome l'oublie en se fermant, ne peut pas lire localStorage : la langue
// est donc recopiée dans chrome.storage.

import { t, useLanguage, type Language } from '../shared/i18n';

export async function nameIcon(): Promise<void> {
  const { langue } = await chrome.storage.local.get('langue');
  useLanguage(langue, navigator.language);
  await chrome.action.setTitle({ title: t('Mes livres et réglages', 'My books and settings') });
}

export async function renameIcon(langue: Language): Promise<void> {
  await chrome.storage.local.set({ langue });
  await nameIcon();
}
