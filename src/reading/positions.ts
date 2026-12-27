// Où reprendre chaque document : une position dans son texte, pour les 300 derniers écoutés.

const KEEP = 300;

export interface Position {
  at: number;
  /** Part déjà écoutée, entre 0 et 1. */
  share?: number;
  /** Écouté jusqu'au bout : la prochaine écoute repart du début. */
  done?: boolean;
  when: number;
}
type Positions = Record<string, Position>;

export async function allPositions(): Promise<Positions> {
  return ((await chrome.storage.local.get('positions')) as { positions?: Positions }).positions ?? {};
}

export async function recallPosition(id: string): Promise<number | null> {
  const position = (await allPositions())[id];
  return position && !position.done ? position.at : null;
}

/** `null` : le document a été écouté jusqu'au bout. */
export async function rememberPosition(id: string, at: number | null, share = 0): Promise<void> {
  const positions = await allPositions();
  positions[id] = at === null ? { at: 0, share: 1, done: true, when: Date.now() } : { at, share, when: Date.now() };
  const recent = Object.entries(positions).sort((a, b) => b[1].when - a[1].when).slice(0, KEEP);
  await chrome.storage.local.set({ positions: Object.fromEntries(recent) });
}

export async function forgetPosition(id: string): Promise<void> {
  const positions = await allPositions();
  delete positions[id];
  await chrome.storage.local.set({ positions });
}
