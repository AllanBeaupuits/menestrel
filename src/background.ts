import type { Command } from './shared/protocol';

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.runtime.openOptionsPage();
});

chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());

chrome.commands.onCommand.addListener(async (name) => {
  if (name !== 'lecture-pause') return;
  // Ce qui est en cours d'écoute répond d'abord, même depuis un autre onglet.
  const send = (command: Command) => chrome.runtime.sendMessage(command).catch(() => false);
  if (!(await chrome.offscreen.hasDocument()) || !(await send({ type: 'toggle', to: 'engine' }))) {
    await send({ type: 'toggle', to: 'viewer' });
  }
});
