import { platform } from '#plateforme';
import type { EngineLink } from '../plateforme/types';
import type { FromEngine, ToEngine } from './protocol';

/** Le fil entre une page et le moteur vocal. Se rouvre tout seul si le moteur s'est arrêté. */
export class EngineClient {
  #link: EngineLink | null = null;
  /** Commandes données pendant que le moteur démarre : elles partiront après le document. */
  #waiting: ToEngine[] | null = null;

  constructor(private readonly onState: (state: FromEngine) => void, private readonly onLost: () => void) {}

  get connected(): boolean {
    return this.#link !== null || this.#waiting !== null;
  }

  async load(message: Extract<ToEngine, { type: 'load' }>): Promise<void> {
    if (this.#link) return this.#link.send(message);
    // Un second document demandé pendant le démarrage remplace le premier.
    const starting = this.#waiting !== null;
    this.#waiting = [message];
    if (starting) return;
    try {
      const link = await platform.connectEngine();
      link.onMessage((state) => this.onState(state));
      link.onClose(() => {
        this.#link = null;
        this.onLost();
      });
      this.#link = link;
      for (const waiting of this.#waiting) link.send(waiting);
    } finally {
      this.#waiting = null;
    }
  }

  send(message: Exclude<ToEngine, { type: 'load' }>): void {
    if (this.#link) this.#link.send(message);
    else this.#waiting?.push(message);
  }
}
