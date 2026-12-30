import { platform } from '#plateforme';
import { listItems } from '../library/library';
import { EngineClient } from '../shared/engine-client';
import { language, t, type Language } from '../shared/i18n';
import { onMac } from '../shared/keys';
import { install, isInstalled, listVoices, remove, voiceLabel } from '../shared/models';
import { newVersion } from '../shared/news';
import { chooseLanguage, translatePage } from '../shared/page';
import type { FromEngine, Lang } from '../shared/protocol';
import { loadSettings, saveSettings } from '../shared/settings';
import { receiveVoice } from './files';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SAMPLES: Record<Lang, string[]> = {
  fr: [
    'Bonjour ! Voici la voix qui lira tes documents.',
    'Ouvre un PDF ou un livre, puis appuie sur Écouter.',
    'La phrase en cours est surlignée, et la page défile toute seule.',
  ],
  en: [
    'Hello! This is the voice that will read your documents in English.',
    'Open a PDF or a book, then press the play button.',
    'The current sentence is highlighted, and the page scrolls on its own.',
  ],
};
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

translatePage(() => void translate());
let settings = await loadSettings();

/** La partie de la page consacrée à une langue : installer, choisir, essayer, supprimer. */
class VoicePanel {
  readonly #section: HTMLElement;
  #playing = false;
  /** Secondes de voix par seconde de calcul, une fois mesurées. */
  #speed: number | undefined;

  constructor(readonly lang: Lang) {
    this.#section = document.querySelector<HTMLElement>(`[data-langue="${lang}"]`)!;
    this.#get('installer').onclick = () => this.#install();
    this.#get('essayer').onclick = () => this.#toggleSample();
    this.#get('supprimer').onclick = async () => {
      if (this.#playing) engine.send({ type: 'pause' });
      await remove(lang);
      await this.refresh();
    };
    this.#get<HTMLSelectElement>('voix').onchange = async (event) => {
      const voice = (event.target as HTMLSelectElement).value;
      settings = await saveSettings({ voices: { ...settings.voices, [lang]: voice } });
      if (this.#playing) engine.send({ type: 'voice', voice });
    };
  }

  #get<T extends HTMLElement = HTMLButtonElement>(name: string): T {
    return this.#section.querySelector<T>(`.${name}`)!;
  }

  async refresh(): Promise<void> {
    const installed = await isInstalled(this.lang);
    this.#get('absente').hidden = installed;
    this.#get('presente').hidden = !installed;
    if (!installed) return;
    const wanted = settings.voices[this.lang];
    let options: [string, string][] = [[wanted, wanted]];
    try {
      const voices = await listVoices(this.lang);
      if (voices.length) options = voices.map((v) => [v.name, voiceLabel(v)]);
    } catch (error) {
      this.#get('mesure').textContent = messageOf(error);
    }
    this.#get('voix').replaceChildren(...options.map(([value, label]) => new Option(label, value, false, value === wanted)));
  }

  fail(text: string): void {
    this.#get('erreur').hidden = !text;
    this.#get('erreur').textContent = text;
  }

  async #install(): Promise<void> {
    const button = this.#get('installer');
    const bar = this.#get<HTMLProgressElement>('avance');
    this.fail('');
    button.disabled = true;
    bar.hidden = false;
    bar.removeAttribute('value');
    try {
      await install(this.lang, (loaded, total) => {
        if (total) bar.value = loaded / total;
        const received = Math.round(loaded / 1e6);
        button.textContent = t(`${received} Mo reçus`, `${received} MB received`);
      });
      await this.refresh();
    } catch (error) {
      this.fail(`${t('L’installation s’est arrêtée.', 'The installation stopped.')} ${messageOf(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = t('Installer la voix', 'Install the voice');
      bar.hidden = true;
    }
  }

  // -------------------------------------------------------------- Extrait

  #toggleSample(): void {
    if (this.#playing) return engine.send({ type: 'pause' });
    // Le moteur ne lit qu'une chose à la fois : l'autre extrait s'arrête.
    for (const panel of panels) panel.sampleEnded();
    this.#playing = true;
    this.#nameSample();
    engine
      .load({
        type: 'load', doc: `extrait-${this.lang}`, title: t('Extrait', 'Sample'), lang: this.lang, voice: settings.voices[this.lang],
        rate: settings.rate, index: 0, sentences: SAMPLES[this.lang].map((speech) => ({ speech, pause: 250 })),
      })
      .catch((error) => {
        this.sampleEnded();
        this.#get('mesure').textContent = messageOf(error);
      });
  }

  onState({ status, message, speed }: FromEngine): void {
    if (message) this.#get('mesure').textContent = message;
    if (status === 'playing' && speed) {
      this.#speed = speed;
      this.#showSpeed();
    }
    if (status === 'paused' || status === 'ended' || status === 'error' || status === 'released') this.sampleEnded();
  }

  #showSpeed(): void {
    if (!this.#speed) return;
    const digits = this.#speed < 10 ? 1 : 0;
    const times = this.#speed.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    this.#get('mesure').textContent =
      this.#speed > 1.5
        ? t(`Cet ordinateur produit ${times} secondes de voix par seconde : l’écoute sera fluide.`, `This computer produces ${times} seconds of speech per second: listening will be smooth.`)
        : t(`Cet ordinateur produit ${times} seconde de voix par seconde : l’écoute risque d’être hachée.`, `This computer produces ${times} seconds of speech per second: listening may be choppy.`);
  }

  #nameSample(): void {
    this.#get('essayer').textContent = this.#playing ? t('Arrêter', 'Stop') : t('Écouter un extrait', 'Play a sample');
  }

  sampleEnded(): void {
    this.#playing = false;
    this.#nameSample();
  }

  /** La langue de l'interface a changé : refait ce qui n'est pas écrit dans le HTML. */
  translate(): Promise<void> {
    this.#nameSample();
    this.#showSpeed();
    const button = this.#get('installer');
    if (!button.disabled) button.textContent = t('Installer la voix', 'Install the voice');
    return this.refresh();
  }
}

const engine = new EngineClient(
  (state) => panels.find((p) => state.doc === `extrait-${p.lang}`)?.onState(state),
  () => panels.forEach((p) => p.sampleEnded()),
);
const french = new VoicePanel('fr');
const panels = [french, new VoicePanel('en')];

// ---------------------------------------------------------------- Installation manuelle du français

receiveVoice($('depot'), () => void french.refresh(), (text) => french.fail(text));

// ---------------------------------------------------------------- Langue de l'interface

const shownIn = $<HTMLSelectElement>('interface');
shownIn.value = language;
shownIn.onchange = () => {
  const chosen = shownIn.value as Language;
  chooseLanguage(chosen);
  platform.showLanguage(chosen);
};

async function translate(): Promise<void> {
  // Elle a pu être choisie dans un autre onglet.
  shownIn.value = language;
  await Promise.all([...panels.map((p) => p.translate()), platform.oneWindow && showApplication()]);
}

// ---------------------------------------------------------------- Options

const clean = $<HTMLInputElement>('epuree');
clean.checked = settings.clean;
clean.onchange = async () => (settings = await saveSettings({ clean: clean.checked }));

const parens = $<HTMLInputElement>('parentheses');
parens.checked = settings.skipParens;
parens.onchange = async () => (settings = await saveSettings({ skipParens: parens.checked }));

const byDefault = document.querySelector<HTMLInputElement>('#defaut');
const { chromeViewer } = platform;
if (byDefault && chromeViewer) {
  byDefault.checked = await chromeViewer.isReplaced();
  byDefault.onchange = () => chromeViewer.replace(byDefault.checked);
} else if (byDefault) byDefault.disabled = true;

// ---------------------------------------------------------------- Dans la fenêtre de l'application

if (platform.oneWindow) {
  // L'écoute lancée ailleurs continue pendant les réglages.
  void engine.join();
  platform.onToggle('viewer', () => engine.send({ type: 'toggle' }));
  document.querySelector<HTMLElement>('#ouvrir .mac')!.hidden = !onMac;
  document.querySelector<HTMLElement>('#ouvrir .windows')!.hidden = !/win/i.test(navigator.platform);
  $('pardefaut').onclick = () => platform.desktop!.chooseDefault();
  const announce = $<HTMLInputElement>('annonces');
  announce.checked = settings.news;
  announce.onchange = async () => {
    settings = await saveSettings({ news: announce.checked });
    void showVersion();
  };
  $('retour').onclick = (event) => {
    if (!fromDocument()) return;
    event.preventDefault();
    navigation.back();
  };
  await showApplication();
}

/** Venu d'un document, on y retourne. */
function fromDocument(): boolean {
  const before = navigation.entries()[navigation.currentEntry!.index - 1]?.url;
  return Boolean(before && /\/(?:livre|lecteur)\.html/.test(before));
}

async function showApplication(): Promise<void> {
  if (fromDocument()) $('retour').lastChild!.textContent = t('Retour', 'Back');
  void showVersion();
  const items = await listItems();
  const size = Math.max(1, Math.round(items.reduce((sum, item) => sum + (item.size ?? 0), 0) / 1e6));
  const many = `${items.length} document${items.length > 1 ? 's' : ''}`;
  $('place').textContent = items.length
    ? t(`Elle contient ${many}, soit ${size} Mo sur cet ordinateur.`, `It holds ${many}, taking up ${size} MB on this computer.`)
    : t('Elle est vide pour l’instant.', 'It is empty for now.');
}

async function showVersion(): Promise<void> {
  const { version } = await platform.desktop!.about();
  const used = t(`Tu utilises Ménestrel ${version}. `, `You are using Ménestrel ${version}. `);
  $('version').textContent = used;
  const news = settings.news && (await newVersion());
  if (!news) return;
  const textContent = t(`Télécharger la version ${news.version}`, `Download version ${news.version}`);
  $('version').replaceChildren(used, Object.assign(document.createElement('a'), { href: news.url, target: '_blank', textContent }));
}

await Promise.all(panels.map((p) => p.refresh()));
