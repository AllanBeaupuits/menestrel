import { nameIcon } from './plateforme/icone';
import type { Command } from './shared/protocol';

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.runtime.openOptionsPage();
  void nameIcon();
});
chrome.runtime.onStartup.addListener(nameIcon);

// L'icône ouvre la bibliothèque, ou y revient si elle est déjà ouverte.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('livres.html');
  const [open] = await chrome.runtime.getContexts({ contextTypes: ['TAB'] as chrome.runtime.ContextType[], documentUrls: [url] });
  if (!open) return void chrome.tabs.create({ url });
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
});

chrome.commands.onCommand.addListener(async (name) => {
  if (name !== 'lecture-pause') return;
  // Ce qui est en cours d'écoute répond d'abord, même depuis un autre onglet.
  const send = (command: Command) => chrome.runtime.sendMessage(command).catch(() => false);
  if (!(await chrome.offscreen.hasDocument()) || !(await send({ type: 'toggle', to: 'engine' }))) {
    await send({ type: 'toggle', to: 'viewer' });
  }
});
