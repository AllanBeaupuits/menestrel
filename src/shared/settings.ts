import { platform } from '#plateforme';
import type { Lang } from './protocol';

export interface Settings {
  rate: number;
  /** Nom de la voix du catalogue, par langue. */
  voices: Record<Lang, string>;
  /** Saute en-têtes, notes, références et adresses. */
  clean: boolean;
  /** Saute tout ce qui est entre parenthèses, pas seulement les références. */
  skipParens: boolean;
  /** Annonce les nouvelles versions, dans l'application. */
  news: boolean;
}

// La voix fournie avec le modèle français parle avec un accent anglais : on prend donc une voix
// française du catalogue, celle des exemples de Gradium.
export const DEFAULTS: Settings = { rate: 1, voices: { fr: 'Augustin', en: 'Harper' }, clean: true, skipParens: false, news: true };

export async function loadSettings(): Promise<Settings> {
  const settings = await platform.read<Partial<Settings>>('settings');
  const voices = { fr: settings?.voices?.fr || DEFAULTS.voices.fr, en: settings?.voices?.en || DEFAULTS.voices.en };
  return { ...DEFAULTS, ...settings, voices };
}

export async function saveSettings(change: Partial<Settings>): Promise<Settings> {
  const settings = { ...(await loadSettings()), ...change };
  await platform.write('settings', settings);
  return settings;
}
