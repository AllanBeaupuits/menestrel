// Les commandes de lecture à voix haute, les mêmes pour un PDF et pour un livre : la barre du
// bas, les raccourcis, le clic sur une phrase, et le dialogue avec le moteur vocal.

import { platform } from '#plateforme';
import { EngineClient } from '../shared/engine-client';
import { showLocalKeys } from '../shared/keys';
import { isInstalled, listVoices, voiceLabel } from '../shared/models';
import type { FromEngine, Lang } from '../shared/protocol';
import { loadSettings, saveSettings, type Settings } from '../shared/settings';
import { joinAccents } from '../text/accents';
import { sentenceAt, splitSentences, type ReadableText, type Sentence } from '../text/sentences';
import { recallPosition, rememberPosition } from './positions';
import type { Surface } from './surface';

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const RATES = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5, 1.75, 2, 2.5];
/** Débit moyen de la voix à vitesse 1, pour estimer le temps restant. */
const CHARS_PER_SECOND = 15;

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
  readonly #session = crypto.randomUUID();
  readonly #engine = new EngineClient((state) => this.#onEngine(state), () => this.#release());
  #settings!: Settings;
  #readable: Readable | null = null;
  #text: ReadableText = { text: '', paras: [] };
  #sentences: Sentence[] = [];
  /** Caractères restant à lire à partir de chaque phrase. */
  #remaining: number[] = [];
  #lang: Lang = 'fr';
  #index = 0;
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
    this.#lang = await this.#detectLanguage(readable.declared);
    $<HTMLSelectElement>('langue').value = this.#lang;
    this.#split();
    if (!this.#sentences.length) {
      this.say('Pas de texte à lire');
      return false;
    }
    const kept = await recallPosition(readable.id);
    if (kept !== null) {
      this.#index = sentenceAt(this.#sentences, kept);
      readable.surface.scrollTo(this.#sentences[this.#index]!, true);
    }
    for (const el of ['lire', 'precedente', 'suivante', 'piste']) $<HTMLButtonElement>(el).disabled = false;
    this.#render();
    void this.#fillVoices();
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
    let left = 0;
    this.#remaining = new Array(this.#sentences.length);
    for (let i = this.#sentences.length - 1; i >= 0; i--) this.#remaining[i] = left += this.#sentences[i]!.speech.length;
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
    const name = new Intl.DisplayNames('fr', { type: 'language' }).of(found);
    this.notify(`${this.#readable!.name} semble être en ${name}. La voix ne parle que français et anglais : elle le prononcera mal.`);
    return 'fr';
  }

  // -------------------------------------------------------------- Lecture

  readonly #isRunning = () =>
    this.#active && (this.#state === 'playing' || this.#state === 'buffering' || this.#state === 'loading');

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
          doc: this.#session,
          title: this.#readable.title,
          lang: this.#lang,
          voice: this.#settings.voices[this.#lang],
          rate: this.#settings.rate,
          index: this.#index,
          sentences: this.#sentences.map(({ speech, pause }) => ({ speech, pause })),
        })
        .catch((error) => {
          this.#release();
          this.notify(`Le moteur vocal n’a pas pu démarrer. ${error instanceof Error ? error.message : ''}`);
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
    if (next.doc !== this.#session) return;
    if (next.status === 'released') {
      this.notify('');
      return this.#release();
    }
    // La voix vient peut-être d'être installée : la liste des timbres est à compléter.
    if (next.status === 'playing' && $<HTMLSelectElement>('voix').length < 2) void this.#fillVoices();
    this.#state = next.status;
    this.#index = next.index;
    if (this.#state === 'error') {
      this.#active = false;
      this.#state = 'paused';
      if (next.missingVoice) this.notify(next.message!, 'Installer la voix', () => platform.openSettings());
      else this.notify(next.message ?? 'La lecture s’est arrêtée.');
    } else {
      this.notify(next.message ?? '');
      const at = this.#state === 'ended' ? null : this.#sentences[this.#index]!.start;
      void rememberPosition(this.#readable!.id, at, this.#index / Math.max(1, this.#sentences.length - 1));
    }
    this.#render();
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
    $('lire').querySelector('span')!.textContent = running ? 'Pause' : ended ? 'Réécouter' : started ? 'Reprendre' : 'Écouter';
    const track = $<HTMLInputElement>('piste');
    track.value = String(this.#index);
    this.#fillTrack(this.#index);
    const sentence = this.#sentences[this.#index];
    if (sentence && this.#readable) {
      const time = duration((this.#remaining[this.#index] ?? 0) / CHARS_PER_SECOND / this.#settings.rate);
      const place = this.#readable.surface.placeOf(sentence);
      this.say(ended ? 'Lecture terminée' : started ? `${place}, encore ${time}` : `${time} d’écoute`);
      track.setAttribute('aria-valuetext', place);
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
    showLocalKeys();
    $('lire').onclick = () => this.toggle();
    $('precedente').onclick = () => this.#jump(this.#index - 1);
    $('suivante').onclick = () => this.#jump(this.#index + 1);
    const track = $<HTMLInputElement>('piste');
    track.onchange = () => this.#jump(Number(track.value));
    track.oninput = () => {
      this.#fillTrack(Number(track.value));
      this.say(`Aller à : ${this.#readable!.surface.placeOf(this.#sentences[Number(track.value)]!)}`);
    };
    $('suivre').onclick = () => {
      const sentence = this.#sentences[this.#index];
      if (!this.#readable || !sentence) return;
      this.#readable.surface.following = true;
      this.#readable.surface.scrollTo(sentence, true);
      this.#showFollow();
    };

    const rate = $<HTMLSelectElement>('vitesse');
    rate.replaceChildren(
      ...RATES.map((r) => new Option(`${String(r).replace('.', ',')}×`, String(r), false, r === this.#settings.rate)),
    );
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
    // Dans l'application, un fichier déposé sur la page s'ouvre à la place du document.
    if (platform.openFile) {
      addEventListener('dragover', (event) => event.preventDefault());
      addEventListener('drop', (event) => {
        event.preventDefault();
        const file = event.dataTransfer?.files[0];
        if (file) platform.openFile!(file);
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

export function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return 'moins d’une minute';
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}
