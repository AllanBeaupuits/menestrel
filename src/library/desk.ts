// Ce que l'application ajoute à la bibliothèque : « Reprendre », les filtres, la recherche, et la
// barre qui suit l'écoute quand le document n'est plus affiché.

import { platform } from '#plateforme';
import { EngineClient } from '../shared/engine-client';
import { t } from '../shared/i18n';
import { later, newVersion } from '../shared/news';
import { isRunning, type FromEngine } from '../shared/protocol';
import { loadSettings } from '../shared/settings';
import { duration, whereIs, type Moment } from '../shared/timeline';
import { offerActions } from './actions';
import { lastListened, pageOf, positionId, type Item } from './library';
import type { Shelf } from './page';

type View = 'tout' | Item['kind'];
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

export class Desk {
  readonly #engine = new EngineClient((state) => this.#onEngine(state), () => this.#onEngine(null));
  /** L'écoute en cours ou en pause. */
  #state: FromEngine | null = null;
  #view = (sessionStorage.getItem('vue') ?? 'tout') as View;

  constructor(private readonly shelf: Shelf) {
    for (const button of document.querySelectorAll<HTMLElement>('.choisir')) button.onclick = () => $('#fichiers').click();
    for (const button of document.querySelectorAll<HTMLElement>('[data-vue]')) {
      button.onclick = () => {
        this.#view = button.dataset.vue as View;
        sessionStorage.setItem('vue', this.#view);
        this.arrange();
      };
    }
    $('#mots').oninput = () => this.arrange();
    $('#lire').onclick = () => this.#engine.send({ type: 'toggle' });
    $('#precedente').onclick = () => this.#step(-1);
    $('#suivante').onclick = () => this.#step(1);
    addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'f') {
        event.preventDefault();
        return $('#mots').focus();
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== ' ' || !this.#state || (event.target as Element).matches('input, button')) return;
      event.preventDefault();
      this.#engine.send({ type: 'toggle' });
    });
    platform.onToggle('viewer', () => {
      if (this.#state) this.#engine.send({ type: 'toggle' });
      else if (!$('#reprendre').hidden) $('#reprendre .fort').click();
    });
  }

  /** Retrouve l'écoute lancée depuis un document. */
  join(): Promise<void> {
    void this.#announce();
    return this.#engine.join();
  }

  async #announce(): Promise<void> {
    const news = (await loadSettings()).news && (await newVersion());
    if (!news || news.later) return;
    const box = $('#nouveaute');
    const text = box.querySelector('span')!;
    const link = box.querySelector('a')!;
    text.textContent = t(`Ménestrel ${news.version} est sorti.`, `Ménestrel ${news.version} is out.`);
    link.href = news.url;
    link.onclick = () => {
      text.textContent = t(
        'Une fois le téléchargement fini, quitte Ménestrel et installe la nouvelle version par-dessus. Ta bibliothèque et tes voix restent en place.',
        'Once the download is finished, quit Ménestrel and install the new version over this one. Your library and voices stay in place.',
      );
    };
    box.querySelector('button')!.onclick = () => {
      box.hidden = true;
      void later(news);
    };
    box.hidden = false;
  }

  /** L'écoute d'un document qu'on retire s'arrête. */
  forget(item: Item): void {
    if (this.#state?.doc === positionId(item)) this.#engine.send({ type: 'stop' });
  }

  #step(by: number): void {
    if (this.#state) this.#engine.send({ type: 'seek', index: this.#state.index + by });
  }

  #onEngine(state: FromEngine | null): void {
    const before = this.#state?.doc;
    if (state?.status === 'error') this.shelf.notify(state.message ?? t('La lecture s’est arrêtée.', 'Playback stopped.'));
    const over = !state?.doc || ['ended', 'error', 'released'].includes(state.status);
    this.#state = over ? null : state;
    // Au démarrage, la page s'affichera d'elle-même.
    if (!this.shelf.items.length) return;
    // Une fois la dernière position gardée.
    if (before !== this.#state?.doc) setTimeout(() => void this.shelf.refresh());
    else this.#showListening();
  }

  // -------------------------------------------------------------- Affichage

  /** Range les cartes selon le filtre, la recherche et ce qui s'écoute. */
  arrange(): void {
    const { items, cards, positions } = this.shelf;
    const typed = $<HTMLInputElement>('#mots').value.trim();
    const words = fold(typed).split(/\s+/);
    const found = items.filter(
      ({ kind, title, author }) =>
        (this.#view === 'tout' || kind === this.#view) && words.every((word) => fold(`${title} ${author}`).includes(word)),
    );
    const resumed = typed || this.#state ? undefined : lastListened(found, positions);

    document.body.classList.toggle('vide', !items.length);
    $('#vide').hidden = items.length > 0;
    for (const button of document.querySelectorAll<HTMLElement>('[data-vue]')) button.ariaPressed = String(button.dataset.vue === this.#view);
    for (const item of items) cards.get(item.id)!.hidden = item === resumed || !found.includes(item);
    $('#livres').hidden = found.every((item) => item === resumed);
    $('#rien').hidden = found.length > 0 || !items.length;
    $('#rien').textContent = typed
      ? t(`Rien ne correspond à « ${typed} ».`, `Nothing matches “${typed}”.`)
      : this.#view === 'pdf' ? t('Aucun PDF pour l’instant.', 'No PDFs yet.') : t('Aucun livre pour l’instant.', 'No books yet.');
    this.#showResumed(resumed);
    this.#showListening();
  }

  #showResumed(item?: Item): void {
    const box = $('#reprendre');
    box.hidden = !item;
    if (!item) return;
    const moment = this.shelf.positions[positionId(item)] as Moment;
    const get = <T extends HTMLElement>(name: string) => box.querySelector<T>(name)!;
    get<HTMLAnchorElement>('.couverture').href = pageOf(item);
    get('.couverture').replaceChildren(this.shelf.picture(item));
    get('.phrase mark').textContent = moment.phrase;
    get('.phrase span').textContent = moment.next;
    get<HTMLAnchorElement>('.fort').href = `${pageOf(item)}&lire`;
    get('.titre').textContent = item.title;
    get('.auteur').textContent = item.author && `, ${item.author}`;
    const whole = moment.left - (moment.chapterLeft ?? moment.left) > 60;
    const all = duration(moment.left / this.shelf.rate);
    get('.ou').textContent = `${whereIs(moment, this.shelf.rate)}.${whole ? t(` Le livre entier : ${all}.`, ` Whole book: ${all}.`) : ''}`;
    offerActions(box, item, this.shelf.withdraw);
  }

  #showListening(): void {
    const state = this.#state;
    const item = state && this.shelf.items.find((known) => positionId(known) === state.doc);
    const box = $('#ecoute');
    const appears = box.hidden;
    box.hidden = !item;
    document.body.classList.toggle('ecoute', Boolean(item));
    if (!item || !state.moment) return;
    const { moment, message } = state;
    const card = this.shelf.cards.get(item.id)!;
    for (const place of [box, card]) place.querySelector<HTMLElement>('.avancee i')!.style.width = `${moment.share * 100}%`;
    card.querySelector('.ou')!.textContent = t('En cours d’écoute', 'Now playing');

    const running = isRunning(state.status);
    document.body.classList.toggle('joue', running);
    $('#lire').ariaLabel = $('#lire').title = running ? 'Pause' : t('Reprendre', 'Resume');
    const title = Object.assign(document.createElement('b'), { textContent: item.title });
    box.querySelector('.ou')!.replaceChildren(title, `, ${whereIs(moment, this.shelf.rate)}`);
    box.querySelector('mark')!.textContent = message ?? moment.phrase;
    if (!appears) return;
    box.querySelector('.couverture')!.replaceChildren(this.shelf.picture(item));
    const back = box.querySelector<HTMLAnchorElement>('.revenir')!;
    back.href = pageOf(item);
    back.textContent = item.kind === 'pdf' ? t('Revenir au PDF', 'Back to the PDF') : t('Revenir au livre', 'Back to the book');
  }
}

/** Pour chercher sans se soucier des accents ni des majuscules. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
