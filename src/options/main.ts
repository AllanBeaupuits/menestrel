import { EngineClient } from '../shared/engine-client';
import {
  AccessError, fileName, importFrench, installFrench, isFrenchInstalled, listVoices, MODEL_PAGE, removeFrench,
} from '../shared/models';
import type { FromEngine } from '../shared/protocol';
import { loadSettings, saveSettings } from '../shared/settings';
import { showLocalKeys } from '../shared/keys';
import { mimeHandler } from '../viewer/mime';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SAMPLE = [
  'Bonjour ! Voici la voix qui lira tes documents.',
  'Ouvre un PDF dans Chrome, puis appuie sur Écouter.',
  'La phrase en cours est surlignée, et la page défile toute seule.',
];

showLocalKeys();
let settings = await loadSettings();
const engine = new EngineClient(onSample, () => sampleEnded());

async function refresh(): Promise<void> {
  const installed = await isFrenchInstalled();
  $('absente').hidden = installed;
  $('presente').hidden = !installed;
  if (installed) await fillVoices();
}

async function fillVoices(): Promise<void> {
  const wanted = settings.voices.fr;
  let voices: [string, string][] = [[wanted, wanted]];
  try {
    const gender: Record<string, string> = { female: 'femme', male: 'homme' };
    const all = await listVoices('fr');
    if (all.length) voices = all.map((v) => [v.name, gender[v.gender.toLowerCase()] ? `${v.name}, ${gender[v.gender.toLowerCase()]}` : v.name]);
  } catch (error) {
    $('mesure').textContent = messageOf(error);
  }
  $('voix').replaceChildren(...voices.map(([value, label]) => new Option(label, value, false, value === wanted)));
}

// ---------------------------------------------------------------- Installation

$('page').onclick = () => void chrome.tabs.create({ url: MODEL_PAGE });

$('installer').onclick = async () => {
  const button = $<HTMLButtonElement>('installer');
  const bar = $<HTMLProgressElement>('avance');
  fail('');
  button.disabled = true;
  bar.hidden = false;
  bar.removeAttribute('value');
  try {
    await installFrench((loaded, total) => {
      if (total) bar.value = loaded / total;
      button.textContent = `${Math.round(loaded / 1e6)} Mo reçus`;
    });
    await refresh();
  } catch (error) {
    if (error instanceof AccessError) {
      fail('Hugging Face refuse le téléchargement. Vérifie que tu es bien connecté dans ce Chrome et que les conditions sont acceptées, puis réessaie. Si cela bloque encore, télécharge les trois fichiers et installe-les ci-dessous.');
      $<HTMLDetailsElement>('main').open = true;
    } else fail(`L’installation s’est arrêtée. ${messageOf(error)}`);
  } finally {
    button.disabled = false;
    button.textContent = 'Installer la voix';
    bar.hidden = true;
  }
};

async function take(files: Iterable<File>): Promise<void> {
  fail('');
  try {
    const missing = await importFrench(files);
    if (missing.length) return fail(`Il manque ${missing.map(fileName).join(' et ')}. Choisis les trois fichiers ensemble.`);
    await refresh();
  } catch (error) {
    fail(messageOf(error));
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

$('supprimer').onclick = async () => {
  await removeFrench();
  await refresh();
};

function fail(text: string): void {
  $('erreur').hidden = !text;
  $('erreur').textContent = text;
}
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

// ---------------------------------------------------------------- Extrait

let playing = false;
$('essayer').onclick = () => {
  if (playing) return engine.send({ type: 'pause' });
  playing = true;
  $('essayer').textContent = 'Arrêter';
  void engine
    .load({
      type: 'load', doc: 'extrait', title: 'Extrait', lang: 'fr', voice: settings.voices.fr, rate: settings.rate, index: 0,
      sentences: SAMPLE.map((speech) => ({ speech, pause: 250 })),
    })
    .catch((error) => {
      sampleEnded();
      $('mesure').textContent = messageOf(error);
    });
};

function onSample({ status, message, speed }: FromEngine): void {
  if (message) $('mesure').textContent = message;
  if (status === 'playing' && speed) {
    const times = speed < 10 ? speed.toFixed(1).replace('.', ',') : Math.round(speed);
    $('mesure').textContent =
      speed > 1.5
        ? `Cet ordinateur produit ${times} secondes de voix par seconde : l’écoute sera fluide.`
        : `Cet ordinateur produit ${times} seconde de voix par seconde : l’écoute risque d’être hachée.`;
  }
  if (status === 'paused' || status === 'ended' || status === 'error' || status === 'released') sampleEnded();
}
function sampleEnded(): void {
  playing = false;
  $('essayer').textContent = 'Écouter un extrait';
}

$<HTMLSelectElement>('voix').onchange = async (event) => {
  const voice = (event.target as HTMLSelectElement).value;
  settings = await saveSettings({ voices: { ...settings.voices, fr: voice } });
  if (playing) engine.send({ type: 'voice', voice });
};

// ---------------------------------------------------------------- Options

const clean = $<HTMLInputElement>('epuree');
clean.checked = settings.clean;
clean.onchange = async () => (settings = await saveSettings({ clean: clean.checked }));

const parens = $<HTMLInputElement>('parentheses');
parens.checked = settings.skipParens;
parens.onchange = async () => (settings = await saveSettings({ skipParens: parens.checked }));

const byDefault = $<HTMLInputElement>('defaut');
if (mimeHandler) {
  byDefault.checked = (await mimeHandler.getMimeHandlerOptions('application/pdf')).enabled !== false;
  byDefault.onchange = () => void mimeHandler!.setMimeHandlerOptions('application/pdf', { enabled: byDefault.checked });
} else byDefault.disabled = true;

await refresh();
