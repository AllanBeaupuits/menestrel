import { platform } from '#plateforme';
import type { PhononTTS } from 'phonon-tts';
import { t } from '../shared/i18n';
import { install, isInstalled, listVoices, open, voiceBytes } from '../shared/models';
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
    onProgress(t('Chargement de la voix…', 'Loading the voice…'));
    const { PhononTTS } = (await import(platform.asset('vendor/phonon/index.js'))) as typeof import('phonon-tts');
    // Une voix s'installe d'elle-même au premier texte dans sa langue.
    if (!(await isInstalled(lang))) {
      await install(lang, (loaded, total) => {
        const [done, all] = [loaded, total].map((bytes) => Math.round(bytes / 1e6));
        onProgress(
          t(
            `Téléchargement de la voix ${lang === 'fr' ? 'française' : 'anglaise'} : ${done} sur ${all} Mo`,
            `Downloading the ${lang === 'fr' ? 'French' : 'English'} voice: ${done} of ${all} MB`,
          ),
        );
      });
      onProgress(t('Chargement de la voix…', 'Loading the voice…'));
    }
    const { spec, release } = await open(lang);
    try {
      return await PhononTTS.load({ lang, model: spec, cache: false });
    } finally {
      release();
    }
  }

  async speak(lang: Lang, text: string, voice: string, signal: AbortSignal, onProgress: (message: string) => void) {
    const tts = await this.load(lang, onProgress);
    const name = await this.#prepare(tts, lang, voice);
    signal.throwIfAborted();
    const started = performance.now();
    const pcm = await tts.synth(text, { signal, voice: name });
    // phonon-tts rend un son tronqué, sans erreur, quand on l'interrompt.
    signal.throwIfAborted();
    // Moyenne qui oublie peu à peu les anciennes phrases.
    this.#audio = this.#audio * 0.8 + pcm.length / tts.sampleRate;
    this.#compute = this.#compute * 0.8 + (performance.now() - started) / 1000;
    return { pcm, rate: tts.sampleRate };
  }

  async #prepare(tts: PhononTTS, lang: Lang, wanted: string): Promise<string> {
    if (this.#voices.has(wanted)) return wanted;
    const voices = await listVoices(lang);
    const voice = voices.find((v) => v.name === wanted) ?? voices[0];
    if (!voice) throw new Error(t('Aucune voix trouvée pour cette langue.', 'No voice found for this language.'));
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
