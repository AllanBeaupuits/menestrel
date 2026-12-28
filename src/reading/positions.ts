// Où reprendre chaque document, pour les 300 derniers écoutés.

import { platform } from '#plateforme';
import type { Moment } from '../shared/timeline';

const KEEP = 300;

/** Avant la version 0.3, seules la position et la part écoutée étaient gardées. */
export interface Position extends Partial<Moment> {
  at: number;
  /** Écouté jusqu'au bout : la prochaine écoute repart du début. */
  done?: boolean;
  when: number;
}
type Positions = Record<string, Position>;

export async function allPositions(): Promise<Positions> {
  return (await platform.read<Positions>('positions')) ?? {};
}

export async function rememberPosition(id: string, moment: Moment, done: boolean): Promise<void> {
  const positions = await allPositions();
  const when = Date.now();
  positions[id] = done ? { at: 0, share: 1, lang: moment.lang, done, when } : { ...moment, when };
  const recent = Object.entries(positions).sort((a, b) => b[1].when - a[1].when).slice(0, KEEP);
  await platform.write('positions', Object.fromEntries(recent));
}

export async function forgetPosition(id: string): Promise<void> {
  const positions = await allPositions();
  delete positions[id];
  await platform.write('positions', positions);
}
