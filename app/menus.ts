// Sur Windows, la barre des menus est cachée, mais ses raccourcis fonctionnent.

import { app, Menu, shell, type MenuItemConstructorOptions } from 'electron';

interface Actions {
  choose(): void;
  showLibrary(): void;
  showSettings(): void;
  showMini(): void;
  toggle(): void;
}

const HOME = 'https://github.com/AllanBeaupuits/lecteur-pdf';
const LINE: MenuItemConstructorOptions = { type: 'separator' };

export function setMenu({ choose, showLibrary, showSettings, showMini, toggle }: Actions): void {
  const mac = process.platform === 'darwin';
  const settings: MenuItemConstructorOptions = { label: 'Réglages…', accelerator: 'CmdOrCtrl+,', click: showSettings };
  const menus: MenuItemConstructorOptions[] = [
    {
      label: 'Fichier',
      submenu: [
        { label: 'Ajouter un document…', accelerator: 'CmdOrCtrl+O', click: choose },
        // Windows les montre dans la barre des tâches, d'un clic droit sur l'application.
        ...(mac ? [{ label: 'Ouvrir l’élément récent', role: 'recentDocuments' as const, submenu: [{ label: 'Effacer le menu', role: 'clearRecentDocuments' as const }] }] : []),
        { label: 'Bibliothèque', accelerator: 'CmdOrCtrl+L', click: showLibrary },
        LINE,
        ...(mac ? [{ label: 'Fermer la fenêtre', role: 'close' as const }] : [settings, LINE, { label: 'Quitter', role: 'quit' as const }]),
      ],
    },
    {
      label: 'Édition',
      submenu: [
        { label: 'Annuler', role: 'undo' },
        { label: 'Rétablir', role: 'redo' },
        LINE,
        { label: 'Couper', role: 'cut' },
        { label: 'Copier', role: 'copy' },
        { label: 'Coller', role: 'paste' },
        { label: 'Tout sélectionner', role: 'selectAll' },
      ],
    },
    {
      label: 'Lecture',
      submenu: [
        { label: 'Écouter ou mettre en pause', accelerator: 'Alt+P', click: toggle },
        LINE,
        { label: 'Mini-lecteur', accelerator: 'CmdOrCtrl+Shift+M', click: showMini },
      ],
    },
    {
      label: 'Présentation',
      submenu: [
        { label: 'Plein écran', role: 'togglefullscreen' },
        ...(app.isPackaged ? [] : [LINE, { label: 'Outils de développement', role: 'toggleDevTools' as const }]),
      ],
    },
  ];
  if (mac) {
    menus.unshift({
      label: app.name,
      submenu: [
        { label: `À propos de ${app.name}`, role: 'about' },
        LINE,
        settings,
        LINE,
        { label: `Masquer ${app.name}`, role: 'hide' },
        { label: 'Masquer les autres', role: 'hideOthers' },
        { label: 'Tout afficher', role: 'unhide' },
        LINE,
        { label: `Quitter ${app.name}`, role: 'quit' },
      ],
    });
    menus.push({ label: 'Fenêtre', role: 'windowMenu', submenu: [{ label: 'Placer dans le Dock', role: 'minimize' }, { label: 'Réduire/agrandir', role: 'zoom' }] });
  }
  menus.push({ label: 'Aide', role: 'help', submenu: [{ label: 'Signaler un problème', click: () => void shell.openExternal(`${HOME}/issues`) }] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menus));
}
