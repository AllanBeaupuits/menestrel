// Ménestrel, côté ordinateur : le démarrage, le moteur vocal caché et ce que demandent les pages.

import { app, BrowserWindow, ipcMain, protocol, session, shell } from 'electron';
import { front, isReader, isShown, onLastClosed, show, showMini, toggle, webPreferences } from './fenetres';
import { choose, inCommand, next, pageLeft, receive } from './fichiers';
import { keepLanguage, recallLanguage } from './langue';
import { setMenu } from './menus';
import { PAGES, SCHEME, serve } from './pages';
import { language } from '../src/shared/i18n';

const mac = process.platform === 'darwin';
/** Les noms donnés dans installateurs.mjs. Un Mac Apple peut faire tourner la version Intel. */
const installer = mac ? `Menestrel-Mac-${process.arch === 'arm64' || app.runningUnderARM64Translation ? 'Apple' : 'Intel'}.dmg` : 'Menestrel-Windows.exe';

app.setName('Ménestrel');
// Le même que dans installateurs.mjs : Windows y rattache les documents récents et le nom affiché
// pendant l'écoute.
app.setAppUserModelId('io.github.allanbeaupuits.menestrel');
recallLanguage();
// Pour les textes que Chrome écrit lui-même, comme « Choisir les fichiers ». Il ne la relit qu'au
// démarrage.
app.commandLine.appendSwitch('lang', language);
protocol.registerSchemesAsPrivileged([SCHEME]);

// -------------------------------------------------------------- Moteur vocal

let engine: Promise<BrowserWindow> | null = null;

/** Une page cachée, commune aux autres. Elle se ferme d'elle-même quand plus rien ne se lit. */
function startEngine(): Promise<BrowserWindow> {
  engine ??= (async () => {
    const window = new BrowserWindow({ show: false, webPreferences: { ...webPreferences(), backgroundThrottling: false } });
    window.on('closed', () => (engine = null));
    window.webContents.on('render-process-gone', () => window.destroy());
    await window.loadURL(`${PAGES}moteur.html`);
    return window;
  })();
  return engine;
}

onLastClosed(() => {
  // Le moteur caché compte comme une fenêtre : sans cela, l'application ne se fermerait jamais.
  if (!mac) return app.quit();
  // Sur Mac, elle reste ouverte sans fenêtre, mais l'écoute s'arrête.
  void engine?.then((window) => window.destroy());
});
app.on('window-all-closed', () => mac || app.quit());

// -------------------------------------------------------------- Ce que demandent les pages

ipcMain.handle('moteur tourne', () => engine !== null);
ipcMain.on('moteur', async ({ ports }) => (await startEngine()).webContents.postMessage('page', null, ports));
ipcMain.handle('fichier', next);
ipcMain.handle('version', () => ({ version: app.getVersion(), installer }));
ipcMain.on('recent', (_event, path: string) => app.addRecentDocument(path));
ipcMain.on('mini', showMini);
ipcMain.on('langue', (_event, chosen: unknown) => {
  keepLanguage(chosen);
  showMenu();
});
ipcMain.on('montrer', (_event, page: string, behind: boolean) => {
  // Déjà affichée : la recharger ferait perdre l'endroit regardé.
  if (!behind && isShown(page)) front();
  else show(page, behind);
});
ipcMain.on('par defaut', () => void shell.openExternal(`ms-settings:defaultapps?registeredAppUser=${encodeURIComponent(app.name)}`));

app.on('web-contents-created', (_created, contents) => {
  contents.on('did-navigate', () => isReader(contents) && pageLeft());
  // Un PDF ou un EPUB vient souvent d'Internet : une page ne va nulle part ailleurs, et un lien
  // s'ouvre dans le navigateur.
  contents.on('will-navigate', (event) => {
    if (!event.url.startsWith(PAGES)) event.preventDefault();
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (/^(?:https?|mailto):/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
});

// -------------------------------------------------------------- Démarrage

const showLibrary = () => show('livres.html');
const openFiles = (paths: string[]) => (paths.length ? receive(paths, showLibrary) : front());
const given = inCommand(process.argv.slice(1));
const showMenu = () =>
  setMenu({
    choose: async () => {
      const paths = await choose();
      if (paths.length) openFiles(paths);
    },
    showLibrary,
    showSettings: () => show('reglages.html'),
    showMini,
    toggle,
  });

if (!app.requestSingleInstanceLock({ given })) app.quit();
else {
  receive(given, () => {});
  // Une seconde Ménestrel, lancée par un double-clic, confie ses fichiers à la première.
  app.on('second-instance', (_event, _argv, _folder, data) => openFiles((data as { given: string[] }).given));
  let started = false;
  app.on('open-file', (event, path) => {
    event.preventDefault();
    // Au lancement, la bibliothèque s'ouvre d'elle-même et vient les chercher.
    receive([path], () => started && showLibrary());
  });

  void app.whenReady().then(() => {
    serve();
    const { defaultSession } = session;
    defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
    // Sinon, il télécharge ses dictionnaires chez Google au premier lancement.
    defaultSession.setSpellCheckerEnabled(false);
    if (!mac) defaultSession.setSpellCheckerLanguages([]);
    showMenu();
    showLibrary();
    started = true;
  });
}
