// Le seul passage entre les pages, qui n'ont accès à rien, et l'ordinateur.

import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Bridge } from '../src/plateforme/pont';
import type { Link } from '../src/plateforme/types';

const linkOf = <Sent, Received>(port: MessagePort): Link<Sent, Received> => ({
  send: (message) => port.postMessage(message),
  onMessage: (run) => {
    port.onmessage = ({ data }) => run(data);
  },
  onClose: (run) => port.addEventListener('close', () => run()),
});

const bridge: Bridge = {
  openedFile: () => ipcRenderer.invoke('fichier'),
  engineRuns: () => ipcRenderer.invoke('moteur tourne'),
  connectEngine() {
    const { port1, port2 } = new MessageChannel();
    ipcRenderer.postMessage('moteur', null, [port2]);
    return linkOf(port1);
  },
  onPage: (run) => ipcRenderer.on('page', ({ ports }) => run(linkOf(ports[0]!))),
  onToggle: (run) => ipcRenderer.on('ecouter', () => run()),
  language: process.argv.find((one) => one.startsWith('--langue='))?.slice('--langue='.length) ?? '',
  showLanguage: (language) => ipcRenderer.send('langue', language),
  showMini: () => ipcRenderer.send('mini'),
  showReader: (page, behind = false) => ipcRenderer.send('montrer', page, behind),
  addRecent(file) {
    // Vide pour un fichier reçu de l'ordinateur, qui l'a déjà retenu.
    const path = webUtils.getPathForFile(file);
    if (path) ipcRenderer.send('recent', path);
  },
  chooseDefault: () => ipcRenderer.send('par defaut'),
  about: () => ipcRenderer.invoke('version'),
};
contextBridge.exposeInMainWorld('pont', bridge);
