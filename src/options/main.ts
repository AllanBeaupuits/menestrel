import { platform } from '#plateforme';
import { listItems } from '../library/library';
import { EngineClient } from '../shared/engine-client';
import { onMac, showLocalKeys } from '../shared/keys';
import {
  AccessError, fileName, FRENCH_PAGE, importFiles, install, isInstalled, listVoices, remove, voiceLabel,
} from '../shared/models';
import type { FromEngine, Lang } from '../shared/protocol';
import { loadSettings, saveSettings } from '../shared/settings';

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

showLocalKeys();
let settings = await loadSettings();

/** La partie de la page consacrée à une langue : installer, choisir, essayer, supprimer. */
class VoicePanel {
  readonly #section: HTMLElement;
  #playing = false;

  constructor(readonly lang: Lang) {
    this.#section = document.querySelector<HTMLElement>(`[data-langue="${lang}"]`)!;
    // Dans l'application, la voix française n'a pas ce bouton : on dépose ses fichiers.
    this.#section.querySelector('.installer')?.addEventListener('click', () => void this.#install());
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
        button.textContent = `${Math.round(loaded / 1e6)} Mo reçus`;
      });
      await this.refresh();
    } catch (error) {
      if (error instanceof AccessError && this.lang === 'fr') {
        this.fail('Hugging Face refuse le téléchargement. Vérifie que tu es connecté dans ce Chrome et que tu as cliqué sur « Agree and access repository », puis réessaie. Si cela bloque encore, télécharge les trois fichiers et installe-les ci-dessous.');
        $<HTMLDetailsElement>('main').open = true;
      } else this.fail(`L’installation s’est arrêtée. ${messageOf(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = 'Installer la voix';
      bar.hidden = true;
    }
  }

  // -------------------------------------------------------------- Extrait

  #toggleSample(): void {
    if (this.#playing) return engine.send({ type: 'pause' });
    // Le moteur ne lit qu'une chose à la fois : l'autre extrait s'arrête.
    for (const panel of panels) panel.sampleEnded();
    this.#playing = true;
    this.#get('essayer').textContent = 'Arrêter';
    engine
      .load({
        type: 'load', doc: `extrait-${this.lang}`, title: 'Extrait', lang: this.lang, voice: settings.voices[this.lang],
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
      const times = speed < 10 ? speed.toFixed(1).replace('.', ',') : Math.round(speed);
      this.#get('mesure').textContent =
        speed > 1.5
          ? `Cet ordinateur produit ${times} secondes de voix par seconde : l’écoute sera fluide.`
          : `Cet ordinateur produit ${times} seconde de voix par seconde : l’écoute risque d’être hachée.`;
    }
    if (status === 'paused' || status === 'ended' || status === 'error' || status === 'released') this.sampleEnded();
  }

  sampleEnded(): void {
    this.#playing = false;
    this.#get('essayer').textContent = 'Écouter un extrait';
  }
}

const engine = new EngineClient(
  (state) => panels.find((p) => state.doc === `extrait-${p.lang}`)?.onState(state),
  () => panels.forEach((p) => p.sampleEnded()),
);
const french = new VoicePanel('fr');
const panels = [french, new VoicePanel('en')];

// ---------------------------------------------------------------- Installation manuelle du français

$('page').onclick = () => platform.openLink(FRENCH_PAGE);

async function take(files: Iterable<File>): Promise<void> {
  french.fail('');
  try {
    const missing = await importFiles('fr', files);
    if (missing.length) return french.fail(`Il manque ${missing.map(fileName).join(' et ')}. Choisis les trois fichiers ensemble.`);
    await french.refresh();
  } catch (error) {
    french.fail(messageOf(error));
  }
}
$<HTMLInputElement>('fichiers').onchange = (event) => void take((event.target as HTMLInputElement).files ?? []);
const drop = $('depot');
drop.ondragover = (event) => {
  event.preventDefault();
  drop.classList.add('survol');
};
drop.ondragleave = () => drop.classList.remove('survol');
drop.ondrop = (event) => {
  event.preventDefault();
  drop.classList.remove('survol');
  void take(event.dataTransfer?.files ?? []);
};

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
  const items = await listItems();
  const size = items.reduce((sum, item) => sum + (item.size ?? 0), 0);
  $('place').textContent = items.length
    ? `Elle contient ${items.length} document${items.length > 1 ? 's' : ''}, soit ${Math.max(1, Math.round(size / 1e6))} Mo sur cet ordinateur.`
    : 'Elle est vide pour l’instant.';
  // Venu d'un document, on y retourne.
  const before = navigation.entries()[navigation.currentEntry!.index - 1]?.url;
  if (before && /\/(?:livre|lecteur)\.html/.test(before)) {
    $('retour').lastChild!.textContent = 'Retour';
    $('retour').onclick = (event) => {
      event.preventDefault();
      navigation.back();
    };
  }
}

await Promise.all(panels.map((p) => p.refresh()));
