import { PORT, type Command, type FromEngine, type ToEngine } from '../shared/protocol';
import { Player } from './player';
import { VoiceModel } from './voice';

const model = new VoiceModel();
let player: Player | null = null;
/** L'onglet que le lecteur sert en ce moment. */
let owner: chrome.runtime.Port | null = null;
const ports = new Set<chrome.runtime.Port>();
let idle: ReturnType<typeof setTimeout> | undefined;

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PORT) return;
  ports.add(port);
  port.onMessage.addListener((message: ToEngine) => handle(port, message));
  port.onDisconnect.addListener(() => {
    ports.delete(port);
    if (owner === port) {
      owner = null;
      player?.dispose(false);
      player = null;
    }
    rest();
  });
  rest();
});

function handle(port: chrome.runtime.Port, message: ToEngine): void {
  if (message.type === 'load') {
    // Un seul document parle à la fois : le précédent s'arrête, et son onglet en est prévenu,
    // sauf si c'est lui qui recommence.
    player?.dispose(port !== owner);
    owner = port;
    const { doc, title, lang, voice, rate, sentences, index } = message;
    player = new Player(doc, title, lang, voice, rate, sentences, index, model, (state) => {
      send(port, state);
      showMedia(state);
      rest();
    });
    player.play();
    return;
  }
  if (port !== owner || !player) return;
  switch (message.type) {
    case 'play': return player.play();
    case 'pause': return player.pause();
    case 'seek': return player.seek(message.index);
    case 'rate': return player.setRate(message.rate);
    case 'voice': return player.setVoice(message.voice);
  }
}

function send(port: chrome.runtime.Port, state: FromEngine): void {
  if (ports.has(port)) port.postMessage(state);
}

chrome.runtime.onMessage.addListener((command: Command, _sender, reply) => {
  if (command.type !== 'toggle' || command.to !== 'engine') return;
  if (player) toggle();
  reply(Boolean(player));
});

function toggle(): void {
  if (player?.playing) player.pause();
  else player?.play();
}

// Touches multimédia et panneau « À l'écoute » du Mac.
const media = navigator.mediaSession;
media.setActionHandler('play', () => player?.play());
media.setActionHandler('pause', () => player?.pause());
media.setActionHandler('previoustrack', () => player?.seek(player.index - 1));
media.setActionHandler('nexttrack', () => player?.seek(player.index + 1));

function showMedia({ status }: FromEngine): void {
  if (player && media.metadata?.title !== player.title) media.metadata = new MediaMetadata({ title: player.title, artist: 'Lecteur PDF' });
  media.playbackState = status === 'playing' ? 'playing' : status === 'paused' ? 'paused' : 'none';
}

/** Rend la mémoire quand plus rien ne se lit : page fermée, ou dix minutes de pause. */
function rest(): void {
  clearTimeout(idle);
  if (player?.playing) return;
  idle = setTimeout(() => {
    if (ports.size === 0) window.close();
    else model.dispose();
  }, ports.size === 0 ? 60_000 : 600_000);
}
rest();
