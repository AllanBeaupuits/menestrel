import { platform } from '#plateforme';
import { allPositions, type Position } from '../reading/positions';
import { BookError } from './epub';
import { addBook, coverOf, listBooks, positionId, removeBook, type Book } from './library';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pageOf = (book: Book) => `livre.html?id=${book.id}`;
let covers: string[] = [];

async function show(): Promise<void> {
  const [books, positions] = await Promise.all([listBooks(), allPositions()]);
  const urls: string[] = [];
  const cards = await Promise.all(
    books.map(async (book) => {
      const card = $<HTMLTemplateElement>('modele').content.cloneNode(true) as DocumentFragment;
      const get = <T extends HTMLElement>(name: string) => card.querySelector<T>(name)!;
      get<HTMLAnchorElement>('a').href = pageOf(book);
      get('.titre').textContent = book.title;
      get('.auteur').textContent = book.author;
      const cover = await coverOf(book.id);
      if (cover) {
        const url = URL.createObjectURL(cover);
        urls.push(url);
        get('.couverture').append(Object.assign(new Image(), { src: url, alt: '' }));
      } else get('.couverture').append(Object.assign(document.createElement('b'), { textContent: book.title }));
      const position = positions[positionId(book.id)];
      get('.avancee i').style.width = `${(position?.share ?? 0) * 100}%`;
      get('.ou').textContent = progress(position);
      get('.retirer').ariaLabel = `Retirer ${book.title}`;
      get('.retirer').onclick = async () => {
        if (!confirm(`Retirer « ${book.title} » de ta bibliothèque ? Le fichier d’origine reste sur ton ordinateur.`)) return;
        await removeBook(book.id);
        await show();
      };
      return card;
    }),
  );
  $('livres').replaceChildren($('ajout'), ...cards);
  covers.forEach((url) => URL.revokeObjectURL(url));
  covers = urls;
}

function progress(position: Position | undefined): string {
  if (!position) return 'Pas commencé';
  if (position.done) return 'Terminé';
  const percent = Math.round((position.share ?? 0) * 100);
  return percent ? `${percent} % écouté` : 'Commencé';
}

async function take(files: File[]): Promise<void> {
  // Un PDF s'ouvre tout de suite. Seule l'application en reçoit ici.
  const pdf = platform.openFile && files.find((file) => /\.pdf$/i.test(file.name));
  if (pdf) return platform.openFile!(pdf);
  if (!files.length) return;
  notify('');
  document.body.classList.add('occupe');
  const added: Book[] = [];
  const refused: string[] = [];
  for (const file of files) {
    try {
      added.push(await addBook(file));
    } catch (error) {
      if (!(error instanceof BookError)) console.error(error);
      refused.push(`${file.name} : ${error instanceof BookError ? error.message : 'ce livre n’a pas pu être ouvert.'}`);
    }
  }
  document.body.classList.remove('occupe');
  // Un seul livre ajouté : c'est pour le lire tout de suite.
  if (added.length === 1 && !refused.length) return location.assign(pageOf(added[0]!));
  notify(refused.join(' '));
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

await show();
