import { platform } from '#plateforme';
import 'pdfjs-dist/web/pdf_viewer.css';
import { openItem, positionId } from '../library/library';
import { $, ReadingControls } from '../reading/controls';
import { t } from '../shared/i18n';
import { extractPages } from '../text/extract';
import { buildDocument } from '../text/layout';
import { Marker } from './marker';
import { PdfView } from './pdf';

const container = $<HTMLDivElement>('conteneur');
const view = new PdfView(container);
const controls = await ReadingControls.create(container, '.textLayer span');

// ---------------------------------------------------------------- Ouverture

let fileName = '';
try {
  const { title, name, data, id } = await opened();
  fileName = name;
  document.title = title;
  $('titre').textContent = title;
  $('titre').title = title;
  await view.open(data, askPassword);
  $('total').textContent = String(view.pdf.numPages);
  container.focus();
  void prepareText(title, id);
} catch (error) {
  console.error(error);
  if (platform.chromeViewer) platform.chromeViewer.open();
  else {
    const broken = error instanceof Error && error.name === 'InvalidPDFException';
    const message = broken ? t('Ce fichier est abîmé, ou ce n’est pas un PDF.', 'This file is damaged, or is not a PDF.') : error instanceof Error ? error.message : String(error);
    controls.notify(message, t('Ma bibliothèque', 'My library'), () => location.assign('livres.html'));
  }
}

/** Le PDF que Chrome confie à l'extension ou, dans l'application, un PDF de la bibliothèque. */
async function opened() {
  const id = new URLSearchParams(location.search).get('id');
  if (id) {
    const found = await openItem(id);
    if (!found) throw new Error(t('Ce PDF n’est plus dans ta bibliothèque.', 'This PDF is no longer in your library.'));
    const { item, bytes } = found;
    return { title: item.title, name: `${item.title}.pdf`, data: bytes, id: positionId(item) };
  }
  const { name, data } = (await platform.openedFile())!;
  return { title: name, name, data };
}

async function prepareText(title: string, id = view.pdf.fingerprints[0] ?? title): Promise<void> {
  const total = view.pdf.numPages;
  const pages = await extractPages(view.pdf, (done) => {
    if (total > 40) controls.say(t(`Lecture du texte, page ${done} sur ${total}`, `Reading the text, page ${done} of ${total}`));
  });
  let doc = buildDocument(pages, controls.settings.clean);
  const marker = new Marker(view, pages, doc);
  // Une police sans table de caractères donne du charabia : autant prévenir.
  const unreadable = doc.text.match(/[\u0000-\u0008\u000E-\u001F\uE000-\uF8FF\uFFFD]/g)?.length ?? 0;
  const found = await controls.open({
    id,
    title,
    name: t('Ce PDF', 'This PDF'),
    surface: marker,
    build: ({ clean }) => {
      doc = buildDocument(pages, clean);
      marker.setDocument(doc);
      return doc;
    },
  });
  if (!found) controls.notify(t('Ce PDF ne contient pas de texte : c’est sans doute un document scanné.', 'This PDF contains no text: it is probably a scanned document.'));
  else if (unreadable > 0.2 * doc.text.length) {
    controls.notify(
      t('Le texte de ce PDF est codé d’une façon illisible : la lecture risque d’être incompréhensible.', 'The text of this PDF is encoded in an unreadable way: it may not make sense when read aloud.'),
    );
  }
}

function askPassword(wrong: boolean): Promise<string> {
  const dialog = $<HTMLDialogElement>('secret');
  const input = $<HTMLInputElement>('passe');
  input.value = '';
  $('faux').hidden = !wrong;
  dialog.oncancel = (event) => event.preventDefault();
  dialog.showModal();
  return new Promise((resolve) => (dialog.onclose = () => resolve(input.value)));
}

// ---------------------------------------------------------------- Barre du haut

const pageInput = $<HTMLInputElement>('page');
view.bus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => (pageInput.value = String(pageNumber)));
pageInput.onfocus = () => pageInput.select();
pageInput.onchange = () => {
  const n = Math.round(Number(pageInput.value));
  if (n >= 1 && n <= view.pdf.numPages) view.viewer.currentPageNumber = n;
  pageInput.value = String(view.viewer.currentPageNumber);
  container.focus();
};

view.bus.on('scalechanging', ({ scale }: { scale: number }) => {
  const percent = Math.round(scale * 100);
  $('zoom').textContent = t(`${percent} %`, `${percent}%`);
});
const zoomIn = () => view.viewer.increaseScale();
const zoomOut = () => view.viewer.decreaseScale();
const fitWidth = () => (view.viewer.currentScaleValue = 'page-width');
$('plus').onclick = zoomIn;
$('moins').onclick = zoomOut;
$('zoom').onclick = fitWidth;

document.querySelector('#natif')?.addEventListener('click', openNative);
function openNative(): void {
  controls.pause();
  platform.chromeViewer?.open();
}

$('telecharger').onclick = download;
async function download(): Promise<void> {
  const url = URL.createObjectURL(new Blob([await view.bytes()], { type: 'application/octet-stream' }));
  Object.assign(document.createElement('a'), { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const query = $<HTMLInputElement>('mots');
const openFind = () => {
  $('recherche').hidden = false;
  query.focus();
  query.select();
};
const closeFind = () => {
  $('recherche').hidden = true;
  view.endFind();
  container.focus();
};
$('chercher').onclick = () => ($('recherche').hidden ? openFind() : closeFind());
$('fermer').onclick = closeFind;
query.oninput = () => view.find(query.value);
$('avant').onclick = () => view.find(query.value, { again: true, back: true });
$('recherche').onsubmit = (event) => {
  event.preventDefault();
  view.find(query.value, { again: true });
};
const showMatches = ({ matchesCount: { current, total } }: { matchesCount: { current: number; total: number } }) => {
  $('resultats').textContent = !query.value ? '' : total ? t(`${current} sur ${total}`, `${current} of ${total}`) : t('Aucun résultat', 'No results');
};
view.bus.on('updatefindmatchescount', showMatches);
view.bus.on('updatefindcontrolstate', showMatches);

// ---------------------------------------------------------------- Clavier

addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey) {
    const action = { f: openFind, '=': zoomIn, '+': zoomIn, '-': zoomOut, '0': fitWidth, s: download, ...(platform.chromeViewer && { p: offerPrint }) }[event.key];
    if (!action) return;
    event.preventDefault();
    void action();
  } else if (event.key === 'Escape' && !$('recherche').hidden) closeFind();
});

function offerPrint(): void {
  controls.notify(t('L’impression se fait depuis le lecteur de Chrome.', 'Printing is done from Chrome’s own viewer.'), t('L’ouvrir', 'Open it'), openNative);
}
