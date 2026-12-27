import type { PhononTTS } from 'phonon-tts';
import { listVoices, openFrench, voiceBytes } from '../shared/models';
import type { Lang } from '../shared/protocol';

/** Le modèle vocal chargé en mémoire, pour une langue à la fois. */
export class VoiceModel {
  #lang: Lang | null = null;
  #loading: Promise<PhononTTS> | null = null;
  #voices = new Set<string>();
  #audio = 0;
  #compute = 0;

  /** Secondes de voix produites par seconde de calcul. */
  get speed(): number | undefined {
    return this.#compute > 0 ? this.#audio / this.#compute : undefined;
  }

  load(lang: Lang, onProgress: (message: string) => void): Promise<PhononTTS> {
    if (this.#lang !== lang) this.dispose();
    if (!this.#loading) {
      this.#lang = lang;
      const loading = this.#load(lang, onProgress);
      this.#loading = loading;
      // Un échec ne doit pas empêcher un nouvel essai.
      loading.catch(() => this.#loading === loading && this.dispose());
    }
    return this.#loading;
  }

  async #load(lang: Lang, onProgress: (message: string) => void): Promise<PhononTTS> {
    onProgress('Chargement de la voix…');
    const { PhononTTS } = (await import(chrome.runtime.getURL('vendor/phonon/index.js'))) as typeof import('phonon-tts');
    if (lang === 'fr') {
      const { spec, release } = await openFrench();
      try {
        return await PhononTTS.load({ lang, model: spec, cache: false });
      } finally {
        release();
      }
    }
    // La voix anglaise est libre : phonon-tts la télécharge et la garde lui-même.
    return PhononTTS.load({
      lang,
      onProgress: ({ file, loaded, total, cached }) => {
        if (file !== 'weights' || cached || !total) return;
        onProgress(`Téléchargement de la voix anglaise : ${Math.round(loaded / 1e6)} sur ${Math.round(total / 1e6)} Mo`);
      },
    });
  }

  async speak(lang: Lang, text: string, voice: string, signal: AbortSignal, onProgress: (message: string) => void) {
    const tts = await this.load(lang, onProgress);
    const name = await this.#prepare(tts, lang, voice);
    signal.throwIfAborted();
    const started = performance.now();
    const pcm = await tts.synth(text, { signal, ...(name ? { voice: name } : {}) });
    // phonon-tts rend un son tronqué, sans erreur, quand on l'interrompt.
    signal.throwIfAborted();
    // Moyenne qui oublie peu à peu les anciennes phrases.
    this.#audio = this.#audio * 0.8 + pcm.length / tts.sampleRate;
    this.#compute = this.#compute * 0.8 + (performance.now() - started) / 1000;
    return { pcm, rate: tts.sampleRate };
  }

  async #prepare(tts: PhononTTS, lang: Lang, wanted: string): Promise<string> {
    if (!wanted && lang === 'en') return '';
    if (this.#voices.has(wanted)) return wanted;
    const voices = await listVoices(lang);
    const voice = voices.find((v) => v.name === wanted) ?? voices[0];
    if (!voice) throw new Error('Aucune voix trouvée pour cette langue.');
    if (!this.#voices.has(voice.name)) {
      await tts.addVoice(voice.name, await voiceBytes(voice));
      this.#voices.add(voice.name);
    }
    return voice.name;
  }

  dispose(): void {
    this.#loading?.then((tts) => tts.dispose()).catch(() => {});
    this.#loading = null;
    this.#lang = null;
    this.#voices.clear();
  }
}
