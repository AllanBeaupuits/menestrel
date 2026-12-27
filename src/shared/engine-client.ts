import { PORT, type FromEngine, type ToEngine } from './protocol';

let creating: Promise<void> | null = null;

async function ensureEngine(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: 'moteur.html',
      reasons: ['AUDIO_PLAYBACK', 'WORKERS'] as chrome.offscreen.Reason[],
      justification: 'Calcule et joue la voix qui lit le PDF.',
    })
    // Un autre onglet a pu le créer au même instant.
    .catch(async (error) => {
      if (!(await chrome.offscreen.hasDocument())) throw error;
    })
    .finally(() => (creating = null));
  return creating;
}

/** Le fil entre une page et le moteur vocal. Se rouvre tout seul si le moteur s'est arrêté. */
export class EngineClient {
  #port: chrome.runtime.Port | null = null;

  constructor(private readonly onState: (state: FromEngine) => void, private readonly onLost: () => void) {}

  get connected(): boolean {
    return this.#port !== null;
  }

  async load(message: Extract<ToEngine, { type: 'load' }>): Promise<void> {
    if (!this.#port) {
      await ensureEngine();
      const port = chrome.runtime.connect({ name: PORT });
      port.onMessage.addListener((state: FromEngine) => this.onState(state));
      port.onDisconnect.addListener(() => {
        this.#port = null;
        this.onLost();
      });
      this.#port = port;
    }
    this.#port.postMessage(message);
  }

  send(message: Exclude<ToEngine, { type: 'load' }>): void {
    this.#port?.postMessage(message);
  }
}
