// Les nouvelles versions de Ménestrel. On demande à GitHub le numéro de la dernière, rien de plus.

import { platform } from '#plateforme';

const LATEST = 'https://api.github.com/repos/AllanBeaupuits/lecteur-pdf/releases/latest';
const DAY = 24 * 3600 * 1000;

export interface News {
  version: string;
  /** L'adresse de son installateur pour cet ordinateur. */
  url: string;
  /** Quand GitHub a répondu. */
  asked: number;
  /** « Plus tard » : la bibliothèque n'en parle plus. */
  later?: boolean;
}

/** La dernière version, si elle est plus récente que celle-ci. GitHub n'est interrogé qu'une fois par jour. */
export async function newVersion(): Promise<News | null> {
  const { version, installer } = await platform.desktop!.about();
  let news = await platform.read<News>('version');
  if (!news || Date.now() - news.asked > DAY) {
    const latest = await askLatest(installer).catch(() => null);
    if (latest) {
      news = { ...latest, asked: Date.now(), later: news?.later && news.version === latest.version };
      await platform.write('version', news);
    }
  }
  return news?.url && isNewer(news.version, version) ? news : null;
}

export const later = (news: News) => platform.write('version', { ...news, later: true });

async function askLatest(installer: string): Promise<Pick<News, 'version' | 'url'>> {
  const response = await fetch(LATEST, { credentials: 'omit' });
  if (!response.ok) throw new Error(String(response.status));
  const { tag_name, assets } = (await response.json()) as { tag_name: string; assets: { name: string; browser_download_url: string }[] };
  return { version: tag_name.replace(/^v/, ''), url: assets.find(({ name }) => name === installer)?.browser_download_url ?? '' };
}

/** « 0.10.0 » vient après « 0.9.1 ». */
export function isNewer(version: string, than: string): boolean {
  const [a, b] = [version, than].map((text) => text.split('.').map(Number)) as [number[], number[]];
  const at = a.findIndex((number, index) => number !== (b[index] ?? 0));
  return at >= 0 && a[at]! > (b[at] ?? 0);
}
