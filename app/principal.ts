// Ménestrel, côté ordinateur : la fenêtre, les fichiers et le moteur vocal caché.

import { app, BrowserWindow, dialog, ipcMain, nativeTheme, protocol, session, shell, type WebPreferences } from 'electron';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setMenu } from './menus';
import { PAGES, SCHEME, serve } from './pages';

const mac = process.platform === 'darwin';
/** La hauteur de la barre du haut dans application.css, moins son trait, qui passe sous les boutons. */
const BAR = 53;

const webPreferences: WebPreferences = {
  preload: join(__dirname, 'pont.cjs'),
  sandbox: true,
  spellcheck: false,
};

app.setName('Ménestrel');
// Pour les textes que Chrome écrit lui-même, comme « Choisir les fichiers ».
app.commandLine.appendSwitch('lang', 'fr');
protocol.registerSchemesAsPrivileged([SCHEME]);

let reader: BrowserWindow | null = null;

// -------------------------------------------------------------- La fenêtre

const barColors = () =>
  nativeTheme.shouldUseDarkColors
    ? { color: '#232a39', symbolColor: '#e8ebf2', height: BAR }
    : { color: '#f5f7fa', symbolColor: '#1d2a44', height: BAR };

function readerWindow(): BrowserWindow {
  if (reader) return reader;
  reader = new BrowserWindow({
    title: 'Ménestrel',
    width: 1180,
    height: 820,
    minWidth: 640,
    minHeight: 480,
    show: false,
    backgroundColor: barColors().color,
    titleBarStyle: 'hidden',
    titleBarOverlay: mac ? { height: BAR } : barColors(),
    trafficLightPosition: { x: 18, y: 21 },
    webPreferences,
  });
  reader.once('ready-to-show', () => reader?.show());
  reader.on('closed', () => {
    reader = null;
    // Le moteur caché compte comme une fenêtre : sans cela, l'application ne se fermerait jamais.
    if (!mac) return app.quit();
    // L'écoute s'arrête avec la fenêtre.
    void engine?.then((window) => window.destroy());
  });
  return reader;
}
nativeTheme.on('updated', () => {
  if (!mac) reader?.setTitleBarOverlay(barColors());
});

function show(page: string): void {
  const window = readerWindow();
  void window.loadURL(PAGES + page);
  if (window.isMinimized()) window.restore();
  window.focus();
}

// -------------------------------------------------------------- Fichiers

/** Le fichier choisi par le menu, que la bibliothèque n'a pas encore reçu. */
let chosen: string | null = null;

async function choose(): Promise<void> {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'PDF et livres EPUB', extensions: ['pdf', 'epub'] }],
  });
  if (!filePaths[0]) return;
  chosen = filePaths[0];
  // La bibliothèque le range, puis l'ouvre.
  show('livres.html');
}

ipcMain.handle('fichier', async () => {
  const path = chosen;
  chosen = null;
  return path && { name: basename(path), data: await readFile(path) };
});

// -------------------------------------------------------------- Moteur vocal

let engine: Promise<BrowserWindow> | null = null;

/** Une page cachée, commune aux autres. Elle se ferme d'elle-même quand plus rien ne se lit. */
function startEngine(): Promise<BrowserWindow> {
  engine ??= (async () => {
    const window = new BrowserWindow({ show: false, webPreferences: { ...webPreferences, backgroundThrottling: false } });
    window.on('closed', () => (engine = null));
    window.webContents.on('render-process-gone', () => window.destroy());
    await window.loadURL(`${PAGES}moteur.html`);
    return window;
  })();
  return engine;
}

ipcMain.handle('moteur tourne', () => engine !== null);
ipcMain.on('moteur', async ({ ports }) => (await startEngine()).webContents.postMessage('page', null, ports));

// -------------------------------------------------------------- Démarrage

// Un PDF ou un EPUB vient souvent d'Internet : une page ne va nulle part ailleurs, et un lien
// s'ouvre dans le navigateur.
app.on('web-contents-created', (_created, contents) => {
  contents.on('will-navigate', (event) => {
    if (!event.url.startsWith(PAGES)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (/^(?:https?|mailto):/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (reader?.isMinimized()) reader.restore();
    reader?.focus();
  });
  app.on('activate', () => reader ?? show('livres.html'));
  // Sur Mac, l'application reste ouverte sans fenêtre.
  app.on('window-all-closed', () => mac || app.quit());

  void app.whenReady().then(() => {
    serve();
    const { defaultSession } = session;
    defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    // Sinon, il télécharge ses dictionnaires chez Google au premier lancement.
    defaultSession.setSpellCheckerEnabled(false);
    if (!mac) defaultSession.setSpellCheckerLanguages([]);
    setMenu({
      choose,
      showLibrary: () => show('livres.html'),
      showSettings: () => show('reglages.html'),
      toggle: () => reader?.webContents.send('ecouter'),
    });
    show('livres.html');
  });
}
