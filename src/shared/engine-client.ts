import { platform } from '#plateforme';
import type { EngineLink } from '../plateforme/types';
import { rememberPosition } from '../reading/positions';
import type { FromEngine, Load, ToEngine } from './protocol';

/**
 * Le fil entre une page et le moteur vocal. Se rouvre tout seul si le moteur s'est arrêté, et
 * garde la position de ce qui s'écoute, même si la page montre autre chose.
 */
export class EngineClient {
  #link: EngineLink | null = null;
  /** Commandes données pendant que le moteur démarre : elles partiront après le document. */
  #waiting: ToEngine[] | null = null;

  constructor(private readonly onState: (state: FromEngine) => void, private readonly onLost: () => void) {}

  get connected(): boolean {
    return this.#link !== null || this.#waiting !== null;
  }

  async load(message: Load): Promise<void> {
    if (this.#link) return this.#link.send(message);
    // Un second document demandé pendant le démarrage remplace le premier.
    const starting = this.#waiting !== null;
    this.#waiting = [message];
    if (starting) return;
    try {
      const link = await platform.connectEngine();
      this.#use(link);
      for (const waiting of this.#waiting) link.send(waiting);
    } finally {
      this.#waiting = null;
    }
  }

  /**
   * Suit l'écoute lancée par une autre page, s'il y en a une. Se termine une fois son état reçu.
   * `wait` : sinon, démarre le moteur pour suivre la prochaine.
   */
  async join(wait = false): Promise<void> {
    const link = await (wait ? platform.connectEngine() : platform.joinEngine?.());
    if (!link || this.connected) return;
    await new Promise<void>((answered) => {
      this.#use(link, answered);
      link.send({ type: 'join' });
    });
  }

  send(message: Exclude<ToEngine, Load>): void {
    if (this.#link) this.#link.send(message);
    else this.#waiting?.push(message);
  }

  #use(link: EngineLink, answered?: () => void): void {
    this.#link = link;
    link.onMessage((state) => {
      const { doc, status, moment } = state;
      if (moment && status !== 'error' && status !== 'released') void rememberPosition(doc, moment, status === 'ended');
      this.onState(state);
      answered?.();
    });
    link.onClose(() => {
      this.#link = null;
      this.onLost();
      answered?.();
    });
  }
}
