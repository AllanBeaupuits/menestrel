// Les deux fenêtres : la principale, où les pages se succèdent, et le mini-lecteur.

import { app, BrowserWindow, nativeTheme, screen, type BrowserWindowConstructorOptions } from 'electron';
import { join } from 'node:path';
import { language, t } from '../src/shared/i18n';
import { PAGES } from './pages';

const mac = process.platform === 'darwin';
/** La hauteur de la barre du haut dans application.css, moins son trait, qui passe sous les boutons. */
const BAR = 53;
const MINI = { width: 460, height: 184 };

export const webPreferences = () => ({
  preload: join(__dirname, 'pont.cjs'),
  sandbox: true,
  spellcheck: false,
  // Lue par pont.ts. La page l'a ainsi sans attendre, et ne s'affiche pas d'abord en français.
  additionalArguments: [`--langue=${language}`],
});

let reader: BrowserWindow | null = null;
let mini: BrowserWindow | null = null;
let whenClosed = () => {};

/** Appelle `run` quand la dernière des deux se ferme. */
export const onLastClosed = (run: () => void) => (whenClosed = run);

const barColors = () =>
  nativeTheme.shouldUseDarkColors
    ? { color: '#232a39', symbolColor: '#e8ebf2', height: BAR }
    : { color: '#f5f7fa', symbolColor: '#1d2a44', height: BAR };
nativeTheme.on('updated', () => {
  if (!mac) reader?.setTitleBarOverlay(barColors());
});

function open(options: BrowserWindowConstructorOptions, page: string, behind = false): BrowserWindow {
  const window = new BrowserWindow({ show: false, backgroundColor: barColors().color, windowStatePersistence: true, webPreferences: webPreferences(), ...options });
  window.once('ready-to-show', () => (behind ? window.showInactive() : window.show()));
  go(window, page);
  return window;
}

// Une page demandée juste après une autre l'interrompt, ce qui n'est pas une erreur.
const go = (window: BrowserWindow, page: string) => void window.loadURL(PAGES + page).catch(() => {});

/** Montre cette page dans la fenêtre principale. `behind` : sans la mettre devant les autres. */
export function show(page: string, behind = false): void {
  if (reader) {
    go(reader, page);
    if (!behind) front();
    return;
  }
  reader = open(
    {
      name: 'principale',
      title: 'Ménestrel',
      width: 1180,
      height: 820,
      minWidth: 640,
      minHeight: 480,
      titleBarStyle: 'hidden',
      titleBarOverlay: mac ? { height: BAR } : barColors(),
      trafficLightPosition: { x: 18, y: 21 },
    },
    page,
    behind,
  );
  reader.on('closed', () => {
    reader = null;
    if (!mini) whenClosed();
  });
}

/** Met la fenêtre principale devant, telle qu'elle est. */
export function front(): void {
  if (!reader) return show('livres.html');
  if (reader.isMinimized()) reader.restore();
  reader.show();
  reader.focus();
}

export const isShown = (page: string) => reader?.webContents.getURL() === PAGES + page;
export const isReader = (contents: Electron.WebContents) => contents === reader?.webContents;

export function showMini(): void {
  if (mini) return mini.show();
  // En bas à droite du même écran, sauf s'il a déjà été déplacé.
  const { x, y, width, height } = (reader ? screen.getDisplayMatching(reader.getBounds()) : screen.getPrimaryDisplay()).workArea;
  mini = open(
    {
      name: 'mini',
      title: t('Mini-lecteur', 'Mini player'),
      ...MINI,
      x: x + width - MINI.width - 24,
      y: y + height - MINI.height - 24,
      frame: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      // Sur Mac, il reste visible par-dessus une application en plein écran.
      ...(mac && { type: 'panel' }),
    },
    'mini.html',
  );
  mini.on('closed', () => {
    mini = null;
    if (!reader) whenClosed();
  });
}

/** « Écouter ou mettre en pause », choisi dans le menu. */
export const toggle = () => (reader ?? mini)?.webContents.send('ecouter');

app.on('activate', () => reader ?? show('livres.html'));
