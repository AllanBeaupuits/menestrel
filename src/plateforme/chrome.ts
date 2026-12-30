// La version de l'extension.

import type { Command } from '../shared/protocol';
import { renameIcon } from './icone';
import { mimeHandler, openPdf } from './mime';
import type { Link, Platform } from './types';

const PORT = 'lecture';

export const platform: Platform = {
  name: 'Lecteur PDF',

  read: async <T>(key: string) => (await chrome.storage.local.get(key))[key] as T | undefined,
  write: (key, value) => chrome.storage.local.set({ [key]: value }),
  onWrite: (key, run) => chrome.storage.onChanged.addListener((changes) => void (changes[key] && run())),

  asset: (path) => chrome.runtime.getURL(path),
  async detectLanguage(text) {
    const { languages, isReliable } = await chrome.i18n.detectLanguage(text);
    const main = languages[0];
    return main ? { language: main.language.slice(0, 2), sure: isReliable && main.percentage > 70 } : null;
  },
  openSettings: () => void chrome.runtime.openOptionsPage(),
  // Celle de Chrome, qui suit d'habitude l'ordinateur.
  get language() {
    return navigator.language;
  },
  showLanguage: (language) => void renameIcon(language),

  oneWindow: false,
  openedFile: openPdf,
  ...(mimeHandler && {
    chromeViewer: {
      open: () => void mimeHandler!.abortAndFallbackToNativeHandler(),
      isReplaced: async () => (await mimeHandler!.getMimeHandlerOptions('application/pdf')).enabled !== false,
      replace: (enabled) => void mimeHandler!.setMimeHandlerOptions('application/pdf', { enabled }),
    },
  }),

  async connectEngine() {
    await ensureEngine();
    return linkOf(chrome.runtime.connect({ name: PORT }));
  },
  onPage: (run) =>
    chrome.runtime.onConnect.addListener((port) => {
      if (port.name === PORT) run(linkOf(port));
    }),
  onToggle: (to, run) =>
    chrome.runtime.onMessage.addListener((command: Command, _sender, reply) => {
      if (command.type === 'toggle' && command.to === to) reply(run());
    }),
};

const linkOf = <Sent, Received>(port: chrome.runtime.Port): Link<Sent, Received> => ({
  send: (message) => port.postMessage(message),
  onMessage: (run) => port.onMessage.addListener(run),
  onClose: (run) => port.onDisconnect.addListener(run),
});

let creating: Promise<void> | null = null;

/** Le moteur vit dans un document invisible, commun à tous les onglets. */
async function ensureEngine(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: 'moteur.html',
      reasons: ['AUDIO_PLAYBACK', 'WORKERS'] as chrome.offscreen.Reason[],
      justification: 'Calcule et joue la voix qui lit le PDF.',
    })
    // Un autre onglet a pu le créer au même instant.
    .catch(async (error) => {
      if (!(await chrome.offscreen.hasDocument())) throw error;
    })
    .finally(() => (creating = null));
  return creating;
}
