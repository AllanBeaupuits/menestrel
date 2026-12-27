import 'pdfjs-dist/web/pdf_viewer.css';
import { EngineClient } from '../shared/engine-client';
import { isInstalled, listVoices, voiceLabel } from '../shared/models';
import { showLocalKeys } from '../shared/keys';
import type { Command, FromEngine, Lang } from '../shared/protocol';
import { loadSettings, saveSettings } from '../shared/settings';
import { joinAccents } from '../text/accents';
import { extractPages } from '../text/extract';
import { buildDocument, type DocText, type RawPage } from '../text/layout';
import { sentenceAt, splitSentences, type Sentence } from '../text/sentences';
import { Marker } from './marker';
import { mimeHandler, openPdf } from './mime';
import { PdfView } from './pdf';
import { recallPosition, rememberPosition } from './positions';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const RATES = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5];
/** Débit moyen de la voix à vitesse 1, pour estimer le temps restant. */
const CHARS_PER_SECOND = 15;

showLocalKeys();
let settings = await loadSettings();
const view = new PdfView($<HTMLDivElement>('conteneur'));
const id = crypto.randomUUID();

let pages: RawPage[] = [];
let doc: DocText = { text: '', runs: [], paras: [] };
let sentences: Sentence[] = [];
/** Caractères restant à lire à partir de chaque phrase. */
let remaining: number[] = [];
let marker: Marker | null = null;
let lang: Lang = 'fr';
let index = 0;
/** Vrai dès que ce document a été confié au moteur vocal, et jusqu'à ce qu'il lui échappe. */
let active = false;
let state: FromEngine['status'] = 'paused';

const engine = new EngineClient(onEngine, () => release());

// ---------------------------------------------------------------- Ouverture

try {
  const { name, data } = await openPdf();
  document.title = name;
  $('titre').textContent = name;
  $('titre').title = name;
  await view.open(data, askPassword);
  $('total').textContent = String(view.pdf.numPages);
  $('conteneur').focus();
  void prepareText();
} catch (error) {
  console.error(error);
  if (mimeHandler) void mimeHandler.abortAndFallbackToNativeHandler();
  else notify(error instanceof Error ? error.message : String(error));
}

async function prepareText(): Promise<void> {
  const total = view.pdf.numPages;
  pages = await extractPages(view.pdf, (done) => {
    if (total > 40) $('ou').textContent = `Lecture du texte, page ${done} sur ${total}`;
  });
  doc = buildDocument(pages, settings.clean);
  lang = await detectLanguage(doc.text);
  $<HTMLSelectElement>('langue').value = lang;
  marker = new Marker(view, pages, doc);
  split();
  if (!sentences.length) {
    $('ou').textContent = 'Pas de texte à lire';
    notify('Ce PDF ne contient pas de texte : c’est sans doute un document scanné.');
    return;
  }
  // Une police sans table de caractères donne du charabia : autant prévenir.
  const unreadable = doc.text.match(/[\u0000-\u0008\u000E-\u001F\uE000-\uF8FF\uFFFD]/g)?.length ?? 0;
  if (unreadable > 0.2 * doc.text.length) notify('Le texte de ce PDF est codé d’une façon illisible : la lecture risque d’être incompréhensible.');
  const kept = await recallPosition(fingerprint());
  if (kept !== null) index = sentenceAt(sentences, kept);
  for (const el of ['lire', 'precedente', 'suivante', 'piste']) $<HTMLButtonElement>(el).disabled = false;
  render();
  void fillVoices();
}

function split(): void {
  sentences = splitSentences(doc, lang, settings);
  let left = 0;
  remaining = new Array(sentences.length);
  for (let i = sentences.length - 1; i >= 0; i--) remaining[i] = left += sentences[i]!.speech.length;
  $<HTMLInputElement>('piste').max = String(Math.max(0, sentences.length - 1));
}

const fingerprint = () => view.pdf.fingerprints[0] ?? $('titre').textContent ?? '';

async function detectLanguage(text: string): Promise<Lang> {
  // Le milieu du document en dit plus que sa couverture.
  const middle = Math.floor(text.length / 2);
  const { languages, isReliable } = await chrome.i18n.detectLanguage(joinAccents(text.slice(Math.max(0, middle - 1500), middle + 1500)));
  const found = languages[0]?.language.slice(0, 2);
  if (found === 'en') return 'en';
  if (isReliable && found && found !== 'fr' && languages[0]!.percentage > 70) {
    const name = new Intl.DisplayNames('fr', { type: 'language' }).of(found);
    notify(`Ce PDF semble être en ${name}. La voix ne parle que français et anglais : elle le prononcera mal.`);
  }
  return 'fr';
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

// ---------------------------------------------------------------- Lecture

function start(at: number): void {
  index = Math.max(0, Math.min(sentences.length - 1, at));
  if (!sentences.length) return;
  if (marker) marker.following = true;
  if (active && engine.connected) {
    engine.send({ type: 'seek', index });
    engine.send({ type: 'play' });
  } else {
    active = true;
    state = 'buffering';
    engine
      .load({
        type: 'load',
        doc: id,
        title: $('titre').textContent ?? '',
        lang,
        voice: settings.voices[lang],
        rate: settings.rate,
        index,
        sentences: sentences.map(({ speech, pause }) => ({ speech, pause })),
      })
      .catch((error) => {
        release();
        notify(`Le moteur vocal n’a pas pu démarrer. ${error instanceof Error ? error.message : ''}`);
      });
  }
  notify('');
  render();
}

const isRunning = () => active && (state === 'playing' || state === 'buffering' || state === 'loading');

function toggle(): void {
  if (!sentences.length) return;
  if (isRunning()) return engine.send({ type: 'pause' });
  const chosen = selectedOffset();
  if (chosen !== null) {
    getSelection()?.removeAllRanges();
    return start(sentenceAt(sentences, chosen));
  }
  if (state === 'ended') return start(0);
  if (active && state === 'paused') {
    if (marker) marker.following = true;
    return engine.send({ type: 'play' });
  }
  start(index || firstOnPage(view.viewer.currentPageNumber - 1));
}

function firstOnPage(page: number): number {
  const run = page > 0 ? doc.runs.find((r) => r.page >= page) : undefined;
  return run ? sentenceAt(sentences, run.start) : 0;
}

function jump(to: number): void {
  index = Math.max(0, Math.min(sentences.length - 1, to));
  if (marker) marker.following = true;
  if (active) engine.send({ type: 'seek', index });
  render();
}

function onEngine(next: FromEngine): void {
  if (next.doc !== id) return;
  if (next.status === 'released') {
    notify('');
    return release();
  }
  // La voix vient peut-être d'être installée : la liste des timbres est à compléter.
  if (next.status === 'playing' && $<HTMLSelectElement>('voix').length < 2) void fillVoices();
  state = next.status;
  index = next.index;
  if (state === 'error') {
    active = false;
    state = 'paused';
    if (next.missingVoice) notify(next.message!, 'Installer la voix', () => void chrome.runtime.openOptionsPage());
    else notify(next.message ?? 'La lecture s’est arrêtée.');
  } else {
    notify(next.message ?? '');
    void rememberPosition(fingerprint(), state === 'ended' ? null : sentences[index]!.start);
  }
  render();
}

/** Le moteur s'occupe d'un autre document, ou s'est arrêté : on garde la position. */
function release(): void {
  active = false;
  state = 'paused';
  render();
}

function reload(rebuild: () => void): void {
  if (!pages.length) return;
  const offset = sentences[index]?.start ?? 0;
  const wasRunning = isRunning();
  if (active) engine.send({ type: 'pause' });
  active = false;
  state = 'paused';
  rebuild();
  index = sentenceAt(sentences, offset);
  if (wasRunning) start(index);
  else render();
}

// ---------------------------------------------------------------- Affichage

let shown = -1;
function render(): void {
  const running = isRunning();
  const started = active || index > 0;
  document.body.classList.toggle('joue', running);
  document.body.classList.toggle('ecoute', active);
  $('lire').querySelector('span')!.textContent = running ? 'Pause' : state === 'ended' ? 'Réécouter' : started ? 'Reprendre' : 'Écouter';
  const track = $<HTMLInputElement>('piste');
  track.value = String(index);
  track.style.setProperty('--lu', `${sentences.length > 1 ? (index / (sentences.length - 1)) * 100 : 0}%`);
  const sentence = sentences[index];
  if (sentence) {
    const page = (doc.runs.find((r) => r.end > sentence.start)?.page ?? 0) + 1;
    const minutes = Math.round((remaining[index] ?? 0) / CHARS_PER_SECOND / settings.rate / 60);
    const time = minutes < 1 ? 'moins d’une minute' : minutes < 90 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`.replace('.', ',');
    $('ou').textContent = state === 'ended' ? 'Lecture terminée' : started ? `Page ${page}, encore ${time}` : `${time} d’écoute`;
    track.setAttribute('aria-valuetext', `Page ${page}`);
  }
  const key = active && state !== 'ended' ? index : -1;
  if (key !== shown) {
    shown = key;
    marker?.show(key >= 0 ? sentences[key]! : null);
  }
  showFollow();
}

function showFollow(): void {
  const sentence = active && state !== 'ended' ? sentences[index] : undefined;
  $('suivre').hidden = !sentence || !marker || marker.following || marker.isVisible(sentence);
}

function notify(text: string, action?: string, run?: () => void): void {
  const box = $('avis');
  const button = box.querySelector('button')!;
  box.hidden = !text;
  box.querySelector('span')!.textContent = text;
  button.hidden = !action;
  button.textContent = action ?? '';
  button.onclick = run ?? null;
}

async function fillVoices(): Promise<void> {
  const select = $<HTMLSelectElement>('voix');
  const wanted = settings.voices[lang];
  const options = new Map([[wanted, wanted]]);
  try {
    if (await isInstalled(lang)) for (const voice of await listVoices(lang)) options.set(voice.name, voiceLabel(voice));
  } catch {
    // Hors ligne et jamais chargée : on garde la voix en cours.
  }
  select.replaceChildren(...[...options].map(([value, text]) => new Option(text, value, false, value === wanted)));
}

// ---------------------------------------------------------------- Commandes

$('lire').onclick = toggle;
$('precedente').onclick = () => jump(index - 1);
$('suivante').onclick = () => jump(index + 1);
$('piste').onchange = () => jump(Number($<HTMLInputElement>('piste').value));
$('piste').oninput = () => {
  const track = $<HTMLInputElement>('piste');
  const at = Number(track.value);
  const page = (doc.runs.find((r) => r.end > sentences[at]!.start)?.page ?? 0) + 1;
  track.style.setProperty('--lu', `${(at / Math.max(1, sentences.length - 1)) * 100}%`);
  $('ou').textContent = `Aller à la page ${page}`;
};
$('suivre').onclick = () => {
  if (!marker || !sentences[index]) return;
  marker.following = true;
  marker.scrollTo(sentences[index]!, true);
  showFollow();
};

const rate = $<HTMLSelectElement>('vitesse');
rate.replaceChildren(...RATES.map((r) => new Option(`${String(r).replace('.', ',')}×`, String(r), false, r === settings.rate)));
rate.onchange = async () => {
  engine.send({ type: 'rate', rate: Number(rate.value) });
  settings = await saveSettings({ rate: Number(rate.value) });
  render();
};
$<HTMLSelectElement>('voix').onchange = async (event) => {
  const voice = (event.target as HTMLSelectElement).value;
  engine.send({ type: 'voice', voice });
  settings = await saveSettings({ voices: { ...settings.voices, [lang]: voice } });
};
$<HTMLSelectElement>('langue').onchange = (event) => {
  lang = (event.target as HTMLSelectElement).value as Lang;
  reload(split);
  void fillVoices();
};
chrome.storage.onChanged.addListener(async (changes) => {
  if (!changes.settings) return;
  const before = settings;
  settings = await loadSettings();
  if (before.clean !== settings.clean || before.skipParens !== settings.skipParens) {
    reload(() => {
      doc = buildDocument(pages, settings.clean);
      marker?.setDocument(doc);
      split();
    });
  }
});

function selectedOffset(): number | null {
  const selection = getSelection();
  if (!marker || !selection || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  return marker.offsetOf(range.startContainer, range.startOffset);
}

// Pendant l'écoute, un clic sur une phrase y amène la voix. Avant, il faut ⌥ + clic, pour que
// lire des yeux et cliquer ne déclenche jamais de son.
$('conteneur').addEventListener('click', (event) => {
  if (!marker || (!active && !event.altKey) || !getSelection()?.isCollapsed) return;
  // Seulement sur du texte : un clic dans la marge ne fait rien.
  if (!(event.target as Element).closest('.textLayer span')) return;
  const offset = marker.offsetAt(event.clientX, event.clientY);
  if (offset !== null) start(sentenceAt(sentences, offset));
});

for (const type of ['wheel', 'touchmove'] as const) {
  $('conteneur').addEventListener(type, () => marker && active && (marker.following = false), { passive: true });
}
$('conteneur').addEventListener('scroll', () => {
  // Revenu de lui-même sur la phrase lue : le défilement automatique reprend.
  if (marker && active && !marker.following && sentences[index] && marker.isVisible(sentences[index]!)) marker.following = true;
  showFollow();
});

// ---------------------------------------------------------------- Barre du haut

const pageInput = $<HTMLInputElement>('page');
view.bus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => (pageInput.value = String(pageNumber)));
pageInput.onfocus = () => pageInput.select();
pageInput.onchange = () => {
  const n = Math.round(Number(pageInput.value));
  if (n >= 1 && n <= view.pdf.numPages) view.viewer.currentPageNumber = n;
  pageInput.value = String(view.viewer.currentPageNumber);
  $('conteneur').focus();
};

view.bus.on('scalechanging', ({ scale }: { scale: number }) => ($('zoom').textContent = `${Math.round(scale * 100)} %`));
const zoomIn = () => view.viewer.increaseScale();
const zoomOut = () => view.viewer.decreaseScale();
const fitWidth = () => (view.viewer.currentScaleValue = 'page-width');
$('plus').onclick = zoomIn;
$('moins').onclick = zoomOut;
$('zoom').onclick = fitWidth;

$('reglages').onclick = () => void chrome.runtime.openOptionsPage();
$('natif').onclick = openNative;
function openNative(): void {
  if (active) engine.send({ type: 'pause' });
  void mimeHandler?.abortAndFallbackToNativeHandler();
}

$('telecharger').onclick = download;
async function download(): Promise<void> {
  const url = URL.createObjectURL(new Blob([await view.bytes()], { type: 'application/octet-stream' }));
  Object.assign(document.createElement('a'), { href: url, download: $('titre').textContent }).click();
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
  $('conteneur').focus();
};
$('chercher').onclick = () => ($('recherche').hidden ? openFind() : closeFind());
$('fermer').onclick = closeFind;
query.oninput = () => view.find(query.value);
$('avant').onclick = () => view.find(query.value, { again: true, back: true });
$('recherche').onsubmit = (event) => {
  event.preventDefault();
  view.find(query.value, { again: true });
};
const showMatches = ({ matchesCount }: { matchesCount: { current: number; total: number } }) => {
  $('resultats').textContent = !query.value ? '' : matchesCount.total ? `${matchesCount.current} sur ${matchesCount.total}` : 'Aucun résultat';
};
view.bus.on('updatefindmatchescount', showMatches);
view.bus.on('updatefindcontrolstate', showMatches);

// ---------------------------------------------------------------- Clavier

addEventListener('keydown', (event) => {
  const typing = (event.target as Element).matches('input:not([type=range]), select');
  if (event.metaKey || event.ctrlKey) {
    const action = { f: openFind, '=': zoomIn, '+': zoomIn, '-': zoomOut, '0': fitWidth, s: download, p: offerPrint }[event.key];
    if (!action) return;
    event.preventDefault();
    void action();
  } else if (event.key === 'Escape') {
    if (!$('recherche').hidden) closeFind();
  } else if (!typing && active && !event.altKey && !event.shiftKey) {
    // Avant la première écoute, ces touches gardent leur rôle habituel de défilement.
    const action = { ' ': toggle, ArrowLeft: () => jump(index - 1), ArrowRight: () => jump(index + 1) }[event.key];
    if (!action || (event.target as Element).matches('button') && event.key === ' ') return;
    event.preventDefault();
    action();
  }
});

function offerPrint(): void {
  notify('L’impression se fait depuis le lecteur de Chrome.', 'L’ouvrir', openNative);
}

chrome.runtime.onMessage.addListener((command: Command) => {
  if (command.type === 'toggle' && command.to === 'viewer' && document.visibilityState === 'visible') toggle();
});
