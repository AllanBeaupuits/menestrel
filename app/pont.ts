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
  openFile: (file) => ipcRenderer.send('ouvrir', webUtils.getPathForFile(file)),
  connectEngine() {
    const { port1, port2 } = new MessageChannel();
    ipcRenderer.postMessage('moteur', null, [port2]);
    return linkOf(port1);
  },
  onPage: (run) => ipcRenderer.on('page', ({ ports }) => run(linkOf(ports[0]!))),
  onToggle: (run) => ipcRenderer.on('ecouter', () => run()),
};
contextBridge.exposeInMainWorld('pont', bridge);
