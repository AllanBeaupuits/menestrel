// Sur Windows, la barre des menus est cachée, mais ses raccourcis fonctionnent.

import { app, Menu, shell, type MenuItemConstructorOptions } from 'electron';
import { t } from '../src/shared/i18n';

interface Actions {
  choose(): void;
  showLibrary(): void;
  showSettings(): void;
  showMini(): void;
  toggle(): void;
}

const HOME = 'https://github.com/AllanBeaupuits/menestrel';
const LINE: MenuItemConstructorOptions = { type: 'separator' };

export function setMenu({ choose, showLibrary, showSettings, showMini, toggle }: Actions): void {
  const mac = process.platform === 'darwin';
  const settings: MenuItemConstructorOptions = { label: t('Réglages…', 'Settings…'), accelerator: 'CmdOrCtrl+,', click: showSettings };
  const menus: MenuItemConstructorOptions[] = [
    {
      label: t('Fichier', 'File'),
      submenu: [
        { label: t('Ajouter un document…', 'Add a Document…'), accelerator: 'CmdOrCtrl+O', click: choose },
        // Windows les montre dans la barre des tâches, d'un clic droit sur l'application.
        ...(mac ? [{ label: t('Ouvrir l’élément récent', 'Open Recent'), role: 'recentDocuments' as const, submenu: [{ label: t('Effacer le menu', 'Clear Menu'), role: 'clearRecentDocuments' as const }] }] : []),
        { label: t('Bibliothèque', 'Library'), accelerator: 'CmdOrCtrl+L', click: showLibrary },
        LINE,
        ...(mac ? [{ label: t('Fermer la fenêtre', 'Close Window'), role: 'close' as const }] : [settings, LINE, { label: t('Quitter', 'Quit'), role: 'quit' as const }]),
      ],
    },
    {
      label: t('Édition', 'Edit'),
      submenu: [
        { label: t('Annuler', 'Undo'), role: 'undo' },
        { label: t('Rétablir', 'Redo'), role: 'redo' },
        LINE,
        { label: t('Couper', 'Cut'), role: 'cut' },
        { label: t('Copier', 'Copy'), role: 'copy' },
        { label: t('Coller', 'Paste'), role: 'paste' },
        { label: t('Tout sélectionner', 'Select All'), role: 'selectAll' },
      ],
    },
    {
      label: t('Lecture', 'Playback'),
      submenu: [
        { label: t('Écouter ou mettre en pause', 'Play or Pause'), accelerator: 'Alt+P', click: toggle },
        LINE,
        { label: t('Mini-lecteur', 'Mini Player'), accelerator: 'CmdOrCtrl+Shift+M', click: showMini },
      ],
    },
    {
      label: t('Présentation', 'View'),
      submenu: [
        { label: t('Plein écran', 'Full Screen'), role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [LINE, { label: t('Outils de développement', 'Developer Tools'), role: 'toggleDevTools' as const }]),
      ],
    },
  ];
  if (mac) {
    menus.unshift({
      label: app.name,
      submenu: [
        { label: t(`À propos de ${app.name}`, `About ${app.name}`), role: 'about' },
        LINE,
        settings,
        LINE,
        { label: t(`Masquer ${app.name}`, `Hide ${app.name}`), role: 'hide' },
        { label: t('Masquer les autres', 'Hide Others'), role: 'hideOthers' },
        { label: t('Tout afficher', 'Show All'), role: 'unhide' },
        LINE,
        { label: t(`Quitter ${app.name}`, `Quit ${app.name}`), role: 'quit' },
      ],
    });
    menus.push({ label: t('Fenêtre', 'Window'), role: 'windowMenu', submenu: [{ label: t('Placer dans le Dock', 'Minimize'), role: 'minimize' }, { label: t('Réduire/agrandir', 'Zoom'), role: 'zoom' }] });
  }
  menus.push({ label: t('Aide', 'Help'), role: 'help', submenu: [{ label: t('Signaler un problème', 'Report a Problem'), click: () => void shell.openExternal(`${HOME}/issues`) }] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menus));
}
