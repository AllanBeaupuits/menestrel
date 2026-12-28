import { platform } from '#plateforme';
import { $, ReadingControls } from '../reading/controls';
import { BookError } from './epub';
import { addBook, openBook, positionId } from './library';
import { BookView } from './render';
import { BookSurface } from './surface';

const SIZES = [15, 17, 19, 21, 24, 28, 33];
const container = $('conteneur');
const controls = await ReadingControls.create(container, '#livre section');

let surface: BookSurface | null = null;

await loadSize();
try {
  await open(new URLSearchParams(location.search).get('id') ?? (await addOpened()));
} catch (error) {
  if (!(error instanceof BookError)) console.error(error);
  controls.notify(error instanceof BookError ? error.message : 'Ce livre n’a pas pu être ouvert.', 'Ma bibliothèque', () => location.assign('livres.html'));
}

/** Dans l'application, un livre choisi sur l'ordinateur rejoint d'abord la bibliothèque. */
async function addOpened(): Promise<string> {
  const { data } = await platform.openedFile();
  const { id } = await addBook(new Blob([data]));
  history.replaceState(null, '', `?id=${id}`);
  return id;
}

async function open(id: string): Promise<void> {
  controls.say('Ouverture du livre…');
  const epub = await openBook(id);
  if (!epub) throw new BookError('Ce livre n’est plus dans ta bibliothèque.');
  document.title = epub.title;
  $('titre').textContent = epub.title;
  $('titre').title = epub.author ? `${epub.title}, ${epub.author}` : epub.title;
  $('livre').lang = epub.language;

  const view = new BookView(epub, $('livre'));
  const shown = new BookSurface(container, view, epub.toc);
  surface = shown;
  const found = await controls.open({
    id: positionId(id),
    title: epub.title,
    name: 'Ce livre',
    declared: epub.language,
    surface: shown,
    build: (settings) => {
      const text = view.build(settings);
      shown.setText(text);
      return text;
    },
  });
  if (!found) controls.notify('Ce livre ne contient que des images : il n’y a pas de texte à lire.');
  container.focus();
  // Suivre un lien du livre, c'est vouloir regarder ailleurs.
  $('livre').addEventListener('lien', () => controls.stopFollowing());
  fillContents(shown);
}

// ---------------------------------------------------------------- Chapitres

function fillContents(surface: BookSurface): void {
  const list = $('sommaire');
  const toggle = $<HTMLButtonElement>('chapitres');
  toggle.hidden = surface.places.length < 2;
  const buttons = surface.places.map(({ entry, start }) => {
    const button = document.createElement('button');
    button.textContent = entry.label;
    button.style.setProperty('--niveau', String(entry.level));
    button.onclick = () => {
      controls.jumpToOffset(start);
      if (matchMedia('(max-width: 760px)').matches) toggle.click();
    };
    return button;
  });
  list.replaceChildren(...buttons);

  let current = -1;
  /** Pendant l'écoute, le chapitre de la phrase lue ; sinon, celui qu'on a sous les yeux. */
  let read: number | null = null;
  const markCurrent = () => {
    if (list.hidden) return;
    const place = surface.placeAt(read ?? surface.visibleFrom(0.3) ?? 0);
    const now = place ? surface.places.indexOf(place) : -1;
    if (now === current) return;
    buttons[current]?.removeAttribute('aria-current');
    buttons[now]?.setAttribute('aria-current', 'location');
    buttons[now]?.scrollIntoView({ block: 'nearest' });
    current = now;
  };
  surface.onShow = (sentence) => {
    read = sentence?.start ?? null;
    markCurrent();
  };
  let waiting = 0;
  container.addEventListener('scroll', () => {
    waiting ||= window.setTimeout(() => {
      waiting = 0;
      markCurrent();
    }, 200);
  });
  toggle.onclick = () => {
    surface.keepPlace(() => (list.hidden = !list.hidden));
    toggle.setAttribute('aria-expanded', String(!list.hidden));
    markCurrent();
  };
}

// ---------------------------------------------------------------- Taille du texte

async function loadSize(): Promise<void> {
  const bookSize = await platform.read<number>('bookSize');
  let size = SIZES.includes(bookSize ?? 0) ? bookSize! : 19;
  const apply = () => $('livre').style.setProperty('--taille', `${size}px`);
  const change = (step: number) => {
    size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size) + step))]!;
    if (surface) surface.keepPlace(apply);
    else apply();
    void platform.write('bookSize', size);
  };
  apply();
  $('moins').onclick = () => change(-1);
  $('plus').onclick = () => change(1);
}
