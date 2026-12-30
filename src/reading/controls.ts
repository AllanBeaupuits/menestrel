// Les commandes de lecture à voix haute, les mêmes pour un PDF et pour un livre : la barre du
// bas, les raccourcis, le clic sur une phrase, et le dialogue avec le moteur vocal.

import { platform } from '#plateforme';
import { EngineClient } from '../shared/engine-client';
import { language, t } from '../shared/i18n';
import { isInstalled, listVoices, voiceLabel } from '../shared/models';
import { translatePage } from '../shared/page';
import { isRunning, type FromEngine, type Lang } from '../shared/protocol';
import { loadSettings, saveSettings, type Settings } from '../shared/settings';
import { duration, Timeline, whereIs, type Outline, type Place } from '../shared/timeline';
import { joinAccents } from '../text/accents';
import { sentenceAt, splitSentences, type ReadableText, type Sentence } from '../text/sentences';
import { allPositions } from './positions';
import type { Surface } from './surface';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const RATES = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5];

export interface Readable {
  /** Identifie le document pour retrouver où on en était. */
  id: string;
  title: string;
  /** Langue déclarée par le document, comme « fr » : utile quand son texte ne suffit pas à trancher. */
  declared?: string;
  /** Ce qu'est le document dans les messages : « Ce PDF », « Ce livre ». */
  name: string;
  /** Refait quand le réglage « Aller à l'essentiel » change. */
  build(settings: Settings): ReadableText;
  surface: Surface;
}

export class ReadingControls {
  readonly #engine = new EngineClient((state) => this.#onEngine(state), () => this.#release());
  #settings!: Settings;
  #readable: Readable | null = null;
  #text: ReadableText = { text: '', paras: [] };
  #sentences: Sentence[] = [];
  #outline!: Outline;
  #timeline!: Timeline;
  #lang: Lang = 'fr';
  #index = 0;
  #opening = false;
  /** Vrai dès que ce document a été confié au moteur vocal, et jusqu'à ce qu'il lui échappe. */
  #active = false;
  #state: FromEngine['status'] = 'paused';
  #shown = -1;

  /**
   * @param container la zone qui défile
   * @param textSelector ce qui, dedans, est du texte sur lequel on peut cliquer
   */
  static async create(container: HTMLElement, textSelector: string): Promise<ReadingControls> {
    const controls = new ReadingControls(container);
    // Avant d'attendre quoi que ce soit : la page n'est pas encore affichée.
    translatePage(() => controls.#translate());
    controls.#settings = await loadSettings();
    controls.#wire(textSelector);
    return controls;
  }

  private constructor(private readonly container: HTMLElement) {}

  get settings(): Settings {
    return this.#settings;
  }

  /** Donne le document à lire, une fois son texte prêt. Faux s'il n'y a rien à lire. */
  async open(readable: Readable): Promise<boolean> {
    this.#readable = readable;
    this.#text = readable.build(this.#settings);
    const kept = (await allPositions())[readable.id];
    // La langue déjà écoutée peut avoir été corrigée à la main.
    this.#lang = kept?.lang ?? (await this.#detectLanguage(readable.declared));
    $<HTMLSelectElement>('langue').value = this.#lang;
    this.#split();
    if (!this.#sentences.length) {
      this.say(t('Pas de texte à lire', 'No text to read'));
      return false;
    }
    if (kept && !kept.done) {
      this.#index = sentenceAt(this.#sentences, kept.at);
      readable.surface.scrollTo(this.#sentences[this.#index]!, true);
    }
    for (const el of ['lire', 'precedente', 'suivante', 'piste']) $<HTMLButtonElement>(el).disabled = false;
    this.#render();
    void this.#fillVoices();
    this.#opening = true;
    await this.#engine.join();
    this.#opening = false;
    // « Reprendre l'écoute », dans la bibliothèque : une seule fois, pas à chaque retour ici.
    const address = new URL(location.href);
    if (address.searchParams.has('lire')) {
      address.searchParams.delete('lire');
      history.replaceState(null, '', address);
      if (!this.#isRunning()) this.toggle();
    }
    return true;
  }

  /** Écrit dans le coin de la barre de lecture. */
  say(text: string): void {
    $('ou').textContent = text;
  }

  notify(text: string, action?: string, run?: () => void): void {
    const box = $('avis');
    const button = box.querySelector('button')!;
    box.hidden = !text;
    box.querySelector('span')!.textContent = text;
    button.hidden = !action;
    button.textContent = action ?? '';
    button.onclick = run ?? null;
  }

  pause(): void {
    if (this.#active) this.#engine.send({ type: 'pause' });
  }

  // -------------------------------------------------------------- Texte

  #split(): void {
    this.#sentences = splitSentences(this.#text, this.#lang, this.#settings);
    const { surface } = this.#readable!;
    const places: Place[] = [];
    this.#sentences.forEach((sentence, from) => {
      const label = surface.placeOf(sentence);
      if (label !== places.at(-1)?.label) places.push({ from, label });
    });
    this.#outline = {
      starts: this.#sentences.map(({ start }) => start),
      texts: this.#sentences.map(({ start, end }) => joinAccents(this.#text.text.slice(start, end)).replace(/\s+/g, ' ').trim()),
      places,
      chapters: surface.hasChapters,
    };
    this.#timeline = new Timeline(this.#sentences, this.#outline, this.#lang);
    $<HTMLInputElement>('piste').max = String(Math.max(0, this.#sentences.length - 1));
  }

  /** Le texte a le dernier mot : beaucoup de livres se déclarent en anglais par défaut. */
  async #detectLanguage(declared = ''): Promise<Lang> {
    // Le milieu du document en dit plus que sa couverture.
    const { text } = this.#text;
    const middle = Math.floor(text.length / 2);
    const sample = joinAccents(text.slice(Math.max(0, middle - 1500), middle + 1500));
    const heard = await platform.detectLanguage(sample);
    const found = heard?.sure ? heard.language : declared || heard?.language;
    if (found === 'en' || found === 'fr' || !found || found === 'un') return found === 'en' ? 'en' : 'fr';
    const spoken = new Intl.DisplayNames(language, { type: 'language' }).of(found);
    const { name } = this.#readable!;
    this.notify(
      t(
        `${name} semble être en ${spoken}. La voix ne parle que français et anglais : elle le prononcera mal.`,
        `${name} seems to be in ${spoken}. The voice only speaks French and English, so it will mispronounce it.`,
      ),
    );
    return 'fr';
  }

  // -------------------------------------------------------------- Lecture

  readonly #isRunning = () => this.#active && isRunning(this.#state);

  #start(at: number): void {
    if (!this.#sentences.length || !this.#readable) return;
    this.#index = this.#clamp(at);
    this.#readable.surface.following = true;
    if (this.#active && this.#engine.connected) {
      this.#engine.send({ type: 'seek', index: this.#index });
      this.#engine.send({ type: 'play' });
    } else {
      this.#active = true;
      this.#state = 'buffering';
      this.#engine
        .load({
          type: 'load',
          doc: this.#readable.id,
          title: this.#readable.title,
          lang: this.#lang,
          voice: this.#settings.voices[this.#lang],
          rate: this.#settings.rate,
          index: this.#index,
          sentences: this.#sentences.map(({ speech, pause }) => ({ speech, pause })),
          outline: this.#outline,
          stays: platform.oneWindow,
        })
        .catch((error) => {
          this.#release();
          this.notify(`${t('Le moteur vocal n’a pas pu démarrer.', 'The voice engine could not start.')} ${error instanceof Error ? error.message : ''}`);
        });
    }
    this.notify('');
    this.#render();
  }

  toggle(): void {
    if (!this.#sentences.length || !this.#readable) return;
    if (this.#isRunning()) return this.#engine.send({ type: 'pause' });
    const chosen = this.#selectedOffset();
    if (chosen !== null) {
      getSelection()?.removeAllRanges();
      return this.#start(sentenceAt(this.#sentences, chosen));
    }
    if (this.#state === 'ended') return this.#start(0);
    if (this.#active && this.#state === 'paused') {
      this.#readable.surface.following = true;
      return this.#engine.send({ type: 'play' });
    }
    this.#start(this.#index || sentenceAt(this.#sentences, this.#readable.surface.firstVisible()));
  }

  #jump(to: number): void {
    this.#index = this.#clamp(to);
    if (this.#readable) this.#readable.surface.following = true;
    if (this.#active) this.#engine.send({ type: 'seek', index: this.#index });
    this.#render();
    if (!this.#active) this.#readable?.surface.scrollTo(this.#sentences[this.#index]!, true);
  }

  /** Va au texte qui commence à `offset`, sans lancer la lecture si elle ne l'est pas. */
  jumpToOffset(offset: number): void {
    if (this.#sentences.length) this.#jump(sentenceAt(this.#sentences, offset));
  }

  #onEngine(next: FromEngine): void {
    if (next.doc !== this.#readable?.id) {
      // Ouvrir un document met en pause l'écoute d'un autre. Le mini-lecteur peut la reprendre.
      if (this.#opening && isRunning(next.status)) this.#engine.send({ type: 'pause' });
      return;
    }
    if (next.status === 'released') {
      this.notify('');
      return this.#release();
    }
    if (!this.#active && !this.#follow(next)) return;
    // La voix vient peut-être d'être installée : la liste des timbres est à compléter.
    if (next.status === 'playing' && $<HTMLSelectElement>('voix').length < 2) void this.#fillVoices();
    this.#state = next.status;
    this.#index = next.index;
    if (this.#state === 'error') {
      this.#active = false;
      this.#state = 'paused';
      this.notify(next.message ?? t('La lecture s’est arrêtée.', 'Playback stopped.'));
    } else {
      this.notify(next.message ?? '');
    }
    this.#render();
  }

  /** Reprend l'écoute de ce document là où elle en est, s'il n'a pas changé entre-temps. */
  #follow({ index, count, moment, status }: FromEngine): boolean {
    if (count === this.#sentences.length && this.#sentences[index]?.start === moment?.at && moment?.lang === this.#lang) {
      this.#active = true;
      this.#engine.send({ type: 'rate', rate: this.#settings.rate });
      this.#engine.send({ type: 'voice', voice: this.#settings.voices[this.#lang] });
      return true;
    }
    // Un réglage a changé ses phrases ou sa langue.
    if (isRunning(status)) this.#start(sentenceAt(this.#sentences, moment!.at));
    return false;
  }

  /** Le moteur s'occupe d'un autre document, ou s'est arrêté : on garde la position. */
  #release(): void {
    this.#active = false;
    this.#state = 'paused';
    this.#render();
  }

  #reload(rebuild: () => void): void {
    if (!this.#readable) return;
    const offset = this.#sentences[this.#index]?.start ?? 0;
    const wasRunning = this.#isRunning();
    if (this.#active) this.#engine.send({ type: 'pause' });
    this.#active = false;
    this.#state = 'paused';
    rebuild();
    this.#index = sentenceAt(this.#sentences, offset);
    if (wasRunning) this.#start(this.#index);
    else this.#render();
  }

  readonly #clamp = (index: number) => Math.max(0, Math.min(this.#sentences.length - 1, index));

  // -------------------------------------------------------------- Affichage

  #render(): void {
    const running = this.#isRunning();
    const ended = this.#state === 'ended';
    const started = this.#active || this.#index > 0;
    document.body.classList.toggle('joue', running);
    document.body.classList.toggle('ecoute', this.#active);
    $('lire').querySelector('span')!.textContent = running
      ? 'Pause'
      : ended ? t('Réécouter', 'Listen again') : started ? t('Reprendre', 'Resume') : t('Écouter', 'Listen');
    const track = $<HTMLInputElement>('piste');
    track.value = String(this.#index);
    this.#fillTrack(this.#index);
    const sentence = this.#sentences[this.#index];
    if (sentence && this.#readable) {
      const moment = this.#timeline.at(this.#index);
      const { rate } = this.#settings;
      const time = duration(moment.left / rate);
      this.say(ended ? t('Lecture terminée', 'Finished') : started ? whereIs(moment, rate) : t(`${time} d’écoute`, `${time} of listening`));
      track.setAttribute('aria-valuetext', moment.place);
    }
    const key = this.#active && !ended ? this.#index : -1;
    if (key !== this.#shown) {
      this.#shown = key;
      this.#readable?.surface.show(key >= 0 ? this.#sentences[key]! : null);
    }
    this.#showFollow();
  }

  #fillTrack(index: number): void {
    const last = this.#sentences.length - 1;
    $('piste').style.setProperty('--lu', `${last > 0 ? (index / last) * 100 : 0}%`);
  }

  #showFollow(): void {
    const surface = this.#readable?.surface;
    const sentence = this.#active && this.#state !== 'ended' ? this.#sentences[this.#index] : undefined;
    $('suivre').hidden = !sentence || !surface || surface.following || surface.isVisible(sentence);
  }

  /** La langue de l'interface a changé pendant que ce document était ouvert. */
  #translate(): void {
    this.#fillRates();
    if (!this.#readable) return;
    void this.#fillVoices();
    this.#render();
  }

  #fillRates(): void {
    const { rate } = this.#settings;
    $('vitesse').replaceChildren(...RATES.map((r) => new Option(`${r.toLocaleString(language)}×`, String(r), false, r === rate)));
  }

  async #fillVoices(): Promise<void> {
    const select = $<HTMLSelectElement>('voix');
    const wanted = this.#settings.voices[this.#lang];
    const options = new Map([[wanted, wanted]]);
    try {
      if (await isInstalled(this.#lang)) for (const voice of await listVoices(this.#lang)) options.set(voice.name, voiceLabel(voice));
    } catch {
      // Hors ligne et jamais chargée : on garde la voix en cours.
    }
    select.replaceChildren(...[...options].map(([value, text]) => new Option(text, value, false, value === wanted)));
  }

  // -------------------------------------------------------------- Commandes

  #wire(textSelector: string): void {
    $('lire').onclick = () => this.toggle();
    $('precedente').onclick = () => this.#jump(this.#index - 1);
    $('suivante').onclick = () => this.#jump(this.#index + 1);
    const track = $<HTMLInputElement>('piste');
    track.onchange = () => this.#jump(Number(track.value));
    track.oninput = () => {
      this.#fillTrack(Number(track.value));
      const { place } = this.#timeline.at(Number(track.value));
      this.say(t(`Aller à : ${place}`, `Go to: ${place}`));
    };
    $('suivre').onclick = () => {
      const sentence = this.#sentences[this.#index];
      if (!this.#readable || !sentence) return;
      this.#readable.surface.following = true;
      this.#readable.surface.scrollTo(sentence, true);
      this.#showFollow();
    };

    const rate = $<HTMLSelectElement>('vitesse');
    this.#fillRates();
    rate.onchange = async () => {
      this.#engine.send({ type: 'rate', rate: Number(rate.value) });
      this.#settings = await saveSettings({ rate: Number(rate.value) });
      this.#render();
    };
    $<HTMLSelectElement>('voix').onchange = async (event) => {
      const voice = (event.target as HTMLSelectElement).value;
      this.#engine.send({ type: 'voice', voice });
      this.#settings = await saveSettings({ voices: { ...this.#settings.voices, [this.#lang]: voice } });
    };
    $<HTMLSelectElement>('langue').onchange = (event) => {
      this.#lang = (event.target as HTMLSelectElement).value as Lang;
      this.#reload(() => this.#split());
      void this.#fillVoices();
    };
    $('reglages').onclick = () => platform.openSettings();
    // Dans l'application seulement.
    document.getElementById('mini')?.addEventListener('click', () => platform.desktop!.showMini());
    platform.onWrite('settings', async () => {
      const before = this.#settings;
      this.#settings = await loadSettings();
      if (before.clean === this.#settings.clean && before.skipParens === this.#settings.skipParens) return;
      this.#reload(() => {
        this.#text = this.#readable!.build(this.#settings);
        this.#split();
      });
    });

    // Pendant l'écoute, un clic sur une phrase y amène la voix. Avant, il faut ⌥ + clic, pour que
    // lire des yeux et cliquer ne déclenche jamais de son.
    this.container.addEventListener('click', (event) => {
      if (!this.#readable || (!this.#active && !event.altKey) || !getSelection()?.isCollapsed) return;
      const target = event.target as Element;
      if (target.closest('a, input, select, textarea, button') || !target.closest(textSelector)) return;
      const offset = this.#readable.surface.offsetAt(event.clientX, event.clientY);
      if (offset !== null) this.#start(sentenceAt(this.#sentences, offset));
    });
    // Dans l'application, un fichier déposé sur la page rejoint la bibliothèque, puis s'ouvre.
    if (platform.oneWindow) {
      addEventListener('dragover', (event) => event.preventDefault());
      addEventListener('drop', async (event) => {
        event.preventDefault();
        // À lire tout de suite : la liste se vide à la fin de l'événement.
        const files = [...(event.dataTransfer?.files ?? [])];
        const { addFiles, pageOf } = await import('../library/add');
        const { added, refused } = await addFiles(files);
        if (added[0]) location.assign(pageOf(added[0]));
        else this.notify(refused);
      });
    }
    for (const type of ['wheel', 'touchmove'] as const) {
      this.container.addEventListener(type, () => this.stopFollowing(), { passive: true });
    }
    this.container.addEventListener('scroll', () => {
      const surface = this.#readable?.surface;
      const sentence = this.#sentences[this.#index];
      // Revenu de lui-même sur la phrase lue : le défilement automatique reprend.
      if (surface && this.#active && !surface.following && sentence && surface.isVisible(sentence)) surface.following = true;
      this.#showFollow();
    });

    addEventListener('keydown', (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
      const target = event.target as Element;
      if (!this.#active || target.matches('input:not([type=range]), select')) return;
      // Avant la première écoute, ces touches gardent leur rôle habituel de défilement.
      const action = {
        ' ': () => this.toggle(),
        ArrowLeft: () => this.#jump(this.#index - 1),
        ArrowRight: () => this.#jump(this.#index + 1),
      }[event.key];
      if (!action || (target.matches('button, a') && event.key === ' ')) return;
      event.preventDefault();
      action();
    });
    platform.onToggle('viewer', () => {
      if (document.visibilityState === 'visible') this.toggle();
    });
  }

  /** La personne regarde ailleurs dans le document : on ne la ramène pas de force. */
  stopFollowing(): void {
    if (this.#readable && this.#active) this.#readable.surface.following = false;
  }

  #selectedOffset(): number | null {
    const selection = getSelection();
    if (!this.#readable || !selection || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    return this.#readable.surface.offsetOf(range.startContainer, range.startOffset);
  }
}
