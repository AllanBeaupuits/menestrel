// Ménestrel, côté ordinateur : la fenêtre, les fichiers et le moteur vocal caché.

import { app, BrowserWindow, dialog, ipcMain, nativeTheme, protocol, session, shell, type WebPreferences } from 'electron';
import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { setMenu } from './menus';
import { PAGES, SCHEME, serve } from './pages';

const mac = process.platform === 'darwin';
/** La hauteur de la barre du haut dans application.css, moins son trait, qui passe sous les boutons. */
const BAR = 53;
/** La page qui montre chaque sorte de fichier. */
const VIEWERS: Record<string, string> = { '.pdf': 'lecteur.html', '.epub': 'livre.html' };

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
let settings: BrowserWindow | null = null;
/** Le fichier montré, ou sur le point de l'être. */
let opened: string | null = null;

// -------------------------------------------------------------- Fenêtres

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
    if (!mac) app.quit();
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

function showSettings(): void {
  if (settings) return settings.focus();
  settings = new BrowserWindow({
    title: 'Réglages',
    width: 740,
    height: 820,
    minWidth: 480,
    minHeight: 400,
    show: false,
    backgroundColor: barColors().color,
    webPreferences,
  });
  if (!mac) settings.removeMenu();
  settings.once('ready-to-show', () => settings?.show());
  settings.on('closed', () => (settings = null));
  void settings.loadURL(`${PAGES}reglages.html`);
}

// -------------------------------------------------------------- Fichiers

function open(path: string): void {
  const viewer = VIEWERS[extname(path).toLowerCase()];
  if (!viewer) {
    void dialog.showMessageBox({ type: 'info', message: `${basename(path)} ne peut pas s’ouvrir ici.`, detail: 'Ménestrel lit les PDF et les livres EPUB.' });
    return;
  }
  opened = path;
  show(viewer);
}

async function choose(): Promise<void> {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'PDF et livres EPUB', extensions: Object.keys(VIEWERS).map((e) => e.slice(1)) }],
  });
  if (filePaths[0]) open(filePaths[0]);
}

ipcMain.on('ouvrir', (_event, path: string) => path && open(path));
ipcMain.handle('fichier', async () => {
  try {
    return opened && { name: basename(opened), data: await readFile(opened) };
  } catch {
    return null;
  }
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

ipcMain.on('moteur', async ({ ports }) => (await startEngine()).webContents.postMessage('page', null, ports));

// -------------------------------------------------------------- Démarrage

// Un PDF ou un EPUB vient souvent d'Internet : une page ne va nulle part ailleurs, et un lien
// s'ouvre dans le navigateur.
app.on('web-contents-created', (_created, contents) => {
  contents.on('will-navigate', (event) => {
    if (!event.url.startsWith(PAGES)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (url === `${PAGES}reglages.html`) showSettings();
    else if (/^(?:https?|mailto):/i.test(url)) void shell.openExternal(url);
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
      showSettings,
      toggle: () => reader?.webContents.send('ecouter'),
    });
    show('livres.html');
  });
}
