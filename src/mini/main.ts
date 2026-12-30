// Le mini-lecteur de l'application : la phrase lue et les commandes, dans une petite fenêtre
// toujours au premier plan. Il se raccroche au moteur vocal, comme les autres pages.

import { platform } from '#plateforme';
import { coverOf, lastListened, listItems, pageOf, positionId, type Item } from '../library/library';
import { allPositions } from '../reading/positions';
import { EngineClient } from '../shared/engine-client';
import { t } from '../shared/i18n';
import { translatePage } from '../shared/page';
import { isRunning, type FromEngine } from '../shared/protocol';
import { loadSettings } from '../shared/settings';
import { timeLeft, whereIs, type Moment } from '../shared/timeline';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
translatePage(() => void render());
const desktop = platform.desktop!;
const engine = new EngineClient(follow, () => {
  follow(null);
  // Le moteur s'est arrêté : le relancer, sauf si c'est toute l'application qui se ferme.
  setTimeout(() => void engine.join(true), 1000);
});

/** L'écoute en cours ou en pause. Sans elle, on montre où reprendre la dernière. */
let state: FromEngine | null = null;
let item: Item | undefined;
let rate = 1;
let covered: string | undefined;

function follow(next: FromEngine | null): void {
  // Un extrait de voix, dans les réglages, n'a pas de document.
  state = next?.moment && next.status !== 'released' ? next : null;
  void render();
}

async function render(): Promise<void> {
  const [items, positions] = await Promise.all([listItems(), allPositions()]);
  item = state ? items.find((known) => positionId(known) === state!.doc) : lastListened(items, positions);
  const moment = state?.moment ?? (item && (positions[positionId(item)] as Moment));

  const running = Boolean(state && isRunning(state.status));
  document.body.classList.toggle('joue', running);
  $('#lire').ariaLabel = $('#lire').title = running ? 'Pause' : t('Reprendre', 'Resume');
  for (const id of ['#precedente', '#suivante']) $<HTMLButtonElement>(id).disabled = !state;
  $<HTMLButtonElement>('#lire').disabled = !item;
  $('#revenir').ariaLabel = $('#revenir').title = !item
    ? t('Ouvrir la bibliothèque', 'Open the library')
    : item.kind === 'pdf' ? t('Revenir au PDF', 'Back to the PDF') : t('Revenir au livre', 'Back to the book');

  const ended = state?.status === 'ended';
  $('#phrase mark').textContent = !moment
    ? t('Ouvre un document et lance l’écoute : elle continuera ici.', 'Open a document and start listening: it will continue here.')
    : ended ? t('Lecture terminée', 'Finished') : (state?.message ?? moment.phrase);
  const left = moment && !ended ? (moment.chapterLeft ?? moment.left) / rate : 0;
  $('#ou').textContent = !left ? '' : left < 30 ? t('Presque fini', 'Almost done') : timeLeft(left);
  $('#ou').title = left ? whereIs(moment!, rate) : '';
  $('.avancee i').style.width = `${(moment?.share ?? 0) * 100}%`;
  document.title = item?.title ?? t('Mini-lecteur', 'Mini player');
  await showCover();
}

async function showCover(): Promise<void> {
  if (covered === item?.id) return;
  covered = item?.id;
  const shown = item;
  const cover = shown && (await coverOf(shown.id));
  if (covered !== shown?.id) return;
  $('#couverture').replaceChildren(
    ...(cover ? [Object.assign(new Image(), { src: URL.createObjectURL(cover), alt: '' })] : shown ? [Object.assign(document.createElement('b'), { textContent: shown.title })] : []),
  );
}

function toggle(): void {
  if (state) engine.send({ type: 'toggle' });
  // Son texte n'est pas dans le moteur : la fenêtre principale le rouvre, sans se mettre devant.
  else if (item) desktop.showReader(`${pageOf(item)}&lire`, true);
}

function step(by: number): void {
  if (state) engine.send({ type: 'seek', index: state.index + by });
}

$('#lire').onclick = toggle;
$('#precedente').onclick = () => step(-1);
$('#suivante').onclick = () => step(1);
$('#fermer').onclick = () => close();
$('#revenir').onclick = () => {
  desktop.showReader(item ? pageOf(item) : 'livres.html');
  close();
};
addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const action = { ' ': toggle, ArrowLeft: () => step(-1), ArrowRight: () => step(1) }[event.key];
  if (!action || (event.key === ' ' && (event.target as Element).matches('button'))) return;
  event.preventDefault();
  action();
});
platform.onToggle('viewer', toggle);
platform.onWrite('settings', async () => {
  ({ rate } = await loadSettings());
  void render();
});
// Un document ajouté, retiré ou écouté depuis la fenêtre principale.
for (const key of ['books', 'positions']) platform.onWrite(key, () => !state && void render());

({ rate } = await loadSettings());
await render();
await engine.join(true);
