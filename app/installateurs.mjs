// Les installateurs de Ménestrel, chacun construit sur son système :
// npx electron-builder --config app/installateurs.mjs --mac --arm64   (ou --mac --x64, ou --win --x64)

export default {
  appId: 'io.github.allanbeaupuits.menestrel',
  // Sur Mac, un accent dans le nom du programme empêche Electron de démarrer.
  // app/noms-mac donne le nom que l'on voit.
  productName: process.platform === 'darwin' ? 'Menestrel' : 'Ménestrel',
  copyright: 'Allan Beaupuits, licence MIT',
  directories: { app: 'dist-app', output: 'installateurs' },
  // Sans accent dans les noms de fichiers : tous les outils ne les supportent pas. Et sans numéro :
  // les liens de téléchargement du README et de l'application mènent toujours à la dernière version.
  artifactName: `Menestrel-${process.platform === 'win32' ? 'Windows' : process.argv.includes('--arm64') ? 'Mac-Apple' : 'Mac-Intel'}.\${ext}`,
  electronLanguages: ['fr', 'en'],
  publish: null,

  mac: {
    target: 'dmg',
    icon: 'app/icones/mac.png',
    category: 'public.app-category.education',
    extendInfo: {
      LSHasLocalizedDisplayName: true,
      // Ménestrel est proposé dans « Ouvrir avec », sans prendre la place d'Aperçu ni de Livres.
      CFBundleDocumentTypes: [
        { CFBundleTypeName: 'Document PDF', LSItemContentTypes: ['com.adobe.pdf'], CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate' },
        { CFBundleTypeName: 'Livre EPUB', LSItemContentTypes: ['org.idpf.epub-container'], CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate' },
      ],
    },
    extraResources: [{ from: 'app/noms-mac', to: '.' }],
    // Une signature locale, sans compte Apple. Sans elle, un Mac récent refuse de lancer
    // l'application et la dit « endommagée ».
    identity: '-',
    hardenedRuntime: false,
  },
  // Avec une image de fond, la construction plante sur certains Mac Intel (dmgbuild, mac_alias).
  dmg: { title: 'Ménestrel', backgroundColor: '#f5f7fa' },

  win: { target: 'nsis', icon: 'app/icones/windows.png', executableName: 'Menestrel' },
  nsis: { oneClick: true, include: 'app/installateur.nsh' },

  // Pour les tests sous Linux. Rien n'est publié pour ce système.
  linux: { target: 'dir', icon: 'app/icones/windows.png', executableName: 'menestrel', category: 'Education' },

  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    onlyLoadAppFromAsar: true,
    enableEmbeddedAsarIntegrityValidation: true,
  },
};
