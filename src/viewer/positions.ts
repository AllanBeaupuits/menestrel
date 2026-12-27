// Où reprendre chaque document : une position dans son texte, pour les 300 derniers PDF écoutés.

const KEEP = 300;
type Positions = Record<string, { at: number; when: number }>;

const read = async () => ((await chrome.storage.local.get('positions')) as { positions?: Positions }).positions ?? {};

export async function recallPosition(id: string): Promise<number | null> {
  return (await read())[id]?.at ?? null;
}

/** `null` oublie la position : le document a été écouté jusqu'au bout. */
export async function rememberPosition(id: string, at: number | null): Promise<void> {
  const positions = await read();
  if (at === null) delete positions[id];
  else positions[id] = { at, when: Date.now() };
  const recent = Object.entries(positions).sort((a, b) => b[1].when - a[1].when).slice(0, KEEP);
  await chrome.storage.local.set({ positions: Object.fromEntries(recent) });
}
