import type { FromEngine, Load, Status } from '../shared/protocol';
import { MissingVoiceError } from '../shared/models';
import { Timeline } from '../shared/timeline';
import { toWav, trimSilence } from './audio';
import type { VoiceModel } from './voice';

interface Clip {
  url: string;
}

/** Phrases préparées d'avance pendant l'écoute. */
const AHEAD = 4;
const BEHIND = 6;

/** Lit une suite de phrases : calcule un peu d'avance, enchaîne, met en pause, saute. */
export class Player {
  index: number;
  status: Status = 'paused';
  #clips = new Map<number, { clip: Promise<Clip>; abort: AbortController }>();
  #audio: HTMLAudioElement | null = null;
  /** Change à chaque saut, pour ignorer ce qui se termine trop tard. */
  #turn = 0;
  #wanted = false;
  #busy: Promise<unknown> = Promise.resolve();
  #message: string | undefined;
  #voice: string;
  #rate: number;
  readonly #timeline: Timeline | undefined;

  constructor(
    readonly script: Load,
    private readonly model: VoiceModel,
    private readonly emit: (state: FromEngine) => void,
  ) {
    const { sentences, outline, lang, index } = script;
    this.#voice = script.voice;
    this.#rate = script.rate;
    this.#timeline = outline && new Timeline(sentences, outline, lang);
    this.index = this.#clamp(index);
  }

  get playing(): boolean {
    return this.#wanted;
  }

  get state(): FromEngine {
    const { speed } = this.model;
    return {
      doc: this.script.doc,
      status: this.status,
      index: this.index,
      count: this.script.sentences.length,
      ...(this.#timeline && { moment: this.#timeline.at(this.index) }),
      // En pause ou en lecture, l'avancement d'un chargement n'a plus à s'afficher.
      ...(this.#message && this.status !== 'paused' && this.status !== 'playing' && { message: this.#message }),
      ...(speed && { speed }),
    };
  }

  play(): void {
    if (this.#wanted) return;
    this.#wanted = true;
    if (this.status === 'ended') this.index = 0;
    if (this.#audio && this.status === 'paused') {
      this.#start(this.#audio, this.#turn);
    } else void this.#go();
  }

  pause(): void {
    this.#wanted = false;
    this.#audio?.pause();
    if (this.status !== 'ended') this.#set('paused');
  }

  seek(index: number): void {
    this.index = this.#clamp(index);
    this.#stopAudio();
    if (this.#wanted) void this.#go();
    else this.#set('paused');
  }

  setRate(rate: number): void {
    this.#rate = rate;
    if (this.#audio) this.#audio.playbackRate = rate;
  }

  setVoice(voice: string): void {
    if (voice === this.#voice) return;
    this.#voice = voice;
    this.#drop(() => true);
    this.seek(this.index);
  }

  dispose(tell: boolean): void {
    this.#wanted = false;
    this.#stopAudio();
    this.#drop(() => true);
    if (tell) this.#set('released');
  }

  async #go(): Promise<void> {
    const turn = ++this.#turn;
    // Les phrases devenues inutiles laissent la place à celles qu'on attend.
    this.#drop((i) => i < this.index - BEHIND || i > this.index + AHEAD);
    // On ne signale l'attente que si elle s'entend.
    const waiting = setTimeout(() => turn === this.#turn && this.#wanted && this.#set('buffering'), 150);
    try {
      const clip = await this.#prepare(this.index);
      if (turn !== this.#turn) return;
      const audio = new Audio(clip.url);
      audio.preservesPitch = true;
      audio.playbackRate = this.#rate;
      audio.onended = () => turn === this.#turn && this.#next();
      this.#audio = audio;
      if (this.#wanted) this.#start(audio, turn);
      this.#lookAhead();
    } catch (error) {
      if (turn === this.#turn && !isAbort(error)) this.#fail(error);
    } finally {
      clearTimeout(waiting);
    }
  }

  #start(audio: HTMLAudioElement, turn: number): void {
    audio.playbackRate = this.#rate;
    audio.play().then(
      () => turn === this.#turn && this.#wanted && this.#set('playing'),
      (error) => turn === this.#turn && !isAbort(error) && this.#fail(error),
    );
  }

  #next(): void {
    this.#stopAudio();
    if (this.index + 1 >= this.script.sentences.length) {
      this.#wanted = false;
      return this.#set('ended');
    }
    this.index++;
    void this.#go();
  }

  #lookAhead(): void {
    for (let i = this.index + 1; i <= Math.min(this.index + AHEAD, this.script.sentences.length - 1); i++) {
      this.#prepare(i).catch(() => {});
    }
  }

  #prepare(index: number): Promise<Clip> {
    const known = this.#clips.get(index);
    if (known) return known.clip;
    const abort = new AbortController();
    const { speech, pause } = this.script.sentences[index]!;
    const make = async (): Promise<Clip> => {
      abort.signal.throwIfAborted();
      const { pcm, rate } = await this.model.speak(this.script.lang, speech, this.#voice, abort.signal, (message) => {
        this.#message = message;
        if (this.#wanted) this.#set('loading');
      });
      this.#message = undefined;
      return { url: URL.createObjectURL(toWav(trimSilence(pcm, rate), rate, pause)) };
    };
    // Une phrase à la fois, dans l'ordre demandé.
    const clip = this.#busy.then(make, make);
    this.#busy = clip.catch(() => {});
    this.#clips.set(index, { clip, abort });
    clip.catch(() => this.#clips.get(index)?.clip === clip && this.#clips.delete(index));
    return clip;
  }

  #drop(useless: (index: number) => boolean): void {
    for (const [index, { clip, abort }] of this.#clips) {
      if (!useless(index)) continue;
      this.#clips.delete(index);
      abort.abort();
      clip.then(({ url }) => URL.revokeObjectURL(url)).catch(() => {});
    }
  }

  #stopAudio(): void {
    this.#turn++;
    if (!this.#audio) return;
    this.#audio.onended = null;
    this.#audio.pause();
    this.#audio = null;
  }

  #fail(error: unknown): void {
    this.#wanted = false;
    this.#message = error instanceof Error ? error.message : String(error);
    this.#set('error', { missingVoice: error instanceof MissingVoiceError });
    this.#message = undefined;
  }

  #set(status: Status, extra: Partial<FromEngine> = {}): void {
    this.status = status;
    this.emit({ ...this.state, ...extra });
  }

  #clamp(index: number): number {
    return Math.max(0, Math.min(this.script.sentences.length - 1, index));
  }
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';
