// La version de Ménestrel, l'application Mac et Windows.

import { franc } from 'franc-min';
import type {} from './pont';
import type { Platform } from './types';

const { pont } = window;
/** En dessous, un texte est trop court pour y reconnaître une langue parmi toutes les autres. */
const ENOUGH = 300;

export const platform: Platform = {
  name: 'Ménestrel',

  async read<T>(key: string) {
    const kept = localStorage.getItem(key);
    return kept === null ? undefined : (JSON.parse(kept) as T);
  },
  write: async (key, value) => localStorage.setItem(key, JSON.stringify(value)),
  // Prévient des changements faits dans une autre fenêtre.
  onWrite: (key, run) => addEventListener('storage', (event) => void (event.key === key && run())),

  asset: (path) => new URL(`/${path}`, location.href).href,
  async detectLanguage(text) {
    const sure = text.length >= ENOUGH;
    const code = franc(text, sure ? {} : { only: ['fra', 'eng'] });
    return code === 'und' ? null : { language: Intl.getCanonicalLocales(code)[0]!, sure };
  },
  // app/principal.ts reçoit ces demandes : les réglages ont leur fenêtre, un lien va au navigateur.
  openSettings: () => void window.open('reglages.html'),
  openLink: (url) => void window.open(url),

  async openedFile() {
    const file = await pont.openedFile();
    if (!file) throw new Error('Ce fichier n’a pas pu être lu. Il a peut-être été déplacé.');
    return file;
  },
  openFile: (file) => pont.openFile(file),

  connectEngine: async () => pont.connectEngine(),
  onPage: (run) => pont.onPage(run),
  // Une seule fenêtre de lecture : c'est toujours elle qui répond.
  onToggle: (to, run) => {
    if (to === 'viewer') pont.onToggle(() => void run());
  },
};
