import { platform } from '#plateforme';
import { allPositions, type Position } from '../reading/positions';
import { t } from '../shared/i18n';
import { translatePage } from '../shared/page';
import { loadSettings } from '../shared/settings';
import { timeLeft } from '../shared/timeline';
import { offerActions } from './actions';
import { addFiles } from './add';
import { Desk } from './desk';
import { coverOf, listItems, pageOf, positionId, removeItem, type Item } from './library';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ce qui est affiché, partagé avec ce que l'application y ajoute. */
export interface Shelf {
  items: Item[];
  positions: Record<string, Position>;
  /** Vitesse d'écoute, pour dire le temps restant. */
  rate: number;
  cards: Map<string, HTMLElement>;
  picture(item: Item): HTMLElement;
  withdraw(item: Item): void;
  notify(text: string): void;
  refresh(): Promise<void>;
}
translatePage(() => void show());
const shelf: Shelf = { items: [], positions: {}, rate: 1, cards: new Map(), picture, withdraw, notify, refresh: show };
const covers = new Map<string, string>();
const desk = platform.oneWindow ? new Desk(shelf) : null;
let latest = 0;

/** Relit la bibliothèque et refait ses cartes. */
async function show(): Promise<void> {
  const turn = ++latest;
  const [items, positions, { rate }] = await Promise.all([listItems(), allPositions(), loadSettings()]);
  await Promise.all(
    items.filter(({ id }) => !covers.has(id)).map(async ({ id }) => {
      const cover = await coverOf(id);
      if (cover && !covers.has(id)) covers.set(id, URL.createObjectURL(cover));
    }),
  );
  if (turn !== latest) return;
  Object.assign(shelf, { items, positions, rate, cards: new Map(items.map((item) => [item.id, cardOf(item, positions, rate)])) });
  $('livres').replaceChildren(...document.querySelectorAll('#ajout'), ...shelf.cards.values());
  desk?.arrange();
}

function cardOf(item: Item, positions: Shelf['positions'], rate: number): HTMLElement {
  const card = $<HTMLTemplateElement>('modele').content.firstElementChild!.cloneNode(true) as HTMLElement;
  const get = <T extends HTMLElement>(name: string) => card.querySelector<T>(name)!;
  get<HTMLAnchorElement>('a').href = pageOf(item);
  get('.titre').textContent = item.title;
  get('.auteur').textContent = subtitle(item);
  get('.couverture').append(picture(item));
  const position = positions[positionId(item)];
  get('.avancee i').style.width = `${(position?.share ?? 0) * 100}%`;
  get('.ou').textContent = progress(position, rate);
  offerActions(card, item, withdraw);
  return card;
}

/** La couverture, ou le titre à sa place. */
function picture({ id, title }: Item): HTMLElement {
  const src = covers.get(id);
  return src ? Object.assign(new Image(), { src, alt: '' }) : Object.assign(document.createElement('b'), { textContent: title });
}

const subtitle = ({ kind, author, pages }: Item) =>
  kind === 'livre' ? author : pages ? `PDF, ${pages} page${pages > 1 ? 's' : ''}` : t('PDF protégé', 'Protected PDF');

function progress(position: Position | undefined, rate: number): string {
  if (!position) return t('Pas commencé', 'Not started');
  if (position.done) return t('Terminé', 'Finished');
  if (position.left !== undefined) return timeLeft(position.left / rate);
  const percent = Math.round((position.share ?? 0) * 100);
  return percent ? t(`${percent} % écouté`, `${percent}% listened`) : t('Commencé', 'Started');
}

async function withdraw(item: Item): Promise<void> {
  // Pas de confirm() : dans l'application, ses boutons sont en anglais et il fige la page.
  const box = $<HTMLDialogElement>('retrait');
  box.querySelector('span')!.textContent = item.title;
  box.returnValue = 'non';
  box.showModal();
  await new Promise((closed) => (box.onclose = closed));
  if (box.returnValue !== 'oui') return;
  desk?.forget(item);
  await removeItem(item);
  URL.revokeObjectURL(covers.get(item.id) ?? '');
  covers.delete(item.id);
  await show();
}

async function take(files: File[]): Promise<void> {
  if (!files.length) return;
  notify('');
  document.body.classList.add('occupe');
  await present(await addFiles(files));
}

/** Range les fichiers ouverts depuis l'ordinateur, un par un : d'autres peuvent arriver entre-temps. */
async function takeOpened(): Promise<boolean> {
  const added: Item[] = [];
  const refused: string[] = [];
  for (;;) {
    try {
      const opened = await platform.openedFile();
      if (!opened) break;
      document.body.classList.add('occupe');
      const result = await addFiles([new File([opened.data], opened.name)]);
      added.push(...result.added);
      if (result.refused) refused.push(result.refused);
    } catch {
      refused.push(t('Ce fichier n’a pas pu être lu. Il a peut-être été déplacé.', 'This file could not be read. It may have been moved.'));
    }
  }
  if (!added.length && !refused.length) return false;
  await present({ added, refused: refused.join('\n') });
  return true;
}

async function present({ added, refused }: Awaited<ReturnType<typeof addFiles>>): Promise<void> {
  document.body.classList.remove('occupe');
  // Un seul document ajouté : c'est pour le lire tout de suite.
  if (added.length === 1 && !refused) return location.assign(pageOf(added[0]!));
  notify(refused);
  await show();
}

function notify(text: string): void {
  $('avis').hidden = !text;
  $('avis').textContent = text;
}

$('reglages').onclick = () => platform.openSettings();
$<HTMLInputElement>('fichiers').onchange = async (event) => {
  const input = event.target as HTMLInputElement;
  await take([...(input.files ?? [])]);
  input.value = '';
};
addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('depose');
});
addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('depose');
});
addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('depose');
  void take([...(event.dataTransfer?.files ?? [])]);
});
// Revenir d'un livre met à jour ce qui en a été écouté.
addEventListener('pageshow', (event) => event.persisted && void show());
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void show());

if (desk && !(await platform.read('accueil'))) {
  // Premier lancement. Les fichiers ouverts depuis l'ordinateur attendent la fin de l'accueil.
  document.body.hidden = true;
  location.replace('bienvenue.html');
  await new Promise(() => {});
}
await desk?.join();
if (!desk || !(await takeOpened())) await show();
