import { platform } from '#plateforme';
import type { PageLink } from '../plateforme/types';
import type { FromEngine, ToEngine } from '../shared/protocol';
import { Player } from './player';
import { VoiceModel } from './voice';

const model = new VoiceModel();
let player: Player | null = null;
/** La page que le lecteur sert en ce moment. */
let owner: PageLink | null = null;
const pages = new Set<PageLink>();
const NOTHING: FromEngine = { doc: '', status: 'released', index: 0, count: 0 };
let idle: ReturnType<typeof setTimeout> | undefined;

platform.onPage((page) => {
  pages.add(page);
  page.onMessage((message) => handle(page, message));
  page.onClose(() => {
    pages.delete(page);
    if (owner === page) {
      owner = null;
      if (!player?.script.stays) stop();
    }
    rest();
  });
  rest();
});

function handle(page: PageLink, message: ToEngine): void {
  if (message.type === 'load') {
    // Un seul document parle à la fois : le précédent s'arrête, et sa page en est prévenue,
    // sauf si c'est elle qui recommence.
    player?.dispose(page !== owner);
    owner = page;
    player = new Player(message, model, (state) => {
      if (owner) send(owner, state);
      showMedia(state);
      rest();
    });
    return player.play();
  }
  if (message.type === 'join') {
    if (!player?.script.stays || player.status === 'error') return send(page, NOTHING);
    owner = page;
    return send(page, player.state);
  }
  if (page !== owner || !player) return;
  switch (message.type) {
    case 'play': return player.play();
    case 'pause': return player.pause();
    case 'toggle': return toggle();
    case 'stop':
      stop();
      return send(page, NOTHING);
    case 'seek': return player.seek(message.index);
    case 'rate': return player.setRate(message.rate);
    case 'voice': return player.setVoice(message.voice);
  }
}

function stop(): void {
  player?.dispose(false);
  player = null;
  media.playbackState = 'none';
}

function toggle(): void {
  if (player?.playing) player.pause();
  else player?.play();
}

function send(page: PageLink, state: FromEngine): void {
  if (pages.has(page)) page.send(state);
}

platform.onToggle('engine', () => {
  toggle();
  return Boolean(player);
});

// Touches multimédia et panneau « À l'écoute » du Mac.
const media = navigator.mediaSession;
media.setActionHandler('play', () => player?.play());
media.setActionHandler('pause', () => player?.pause());
media.setActionHandler('previoustrack', () => player?.seek(player.index - 1));
media.setActionHandler('nexttrack', () => player?.seek(player.index + 1));

function showMedia({ status }: FromEngine): void {
  const title = player?.script.title;
  if (title && media.metadata?.title !== title) media.metadata = new MediaMetadata({ title, artist: platform.name });
  media.playbackState = status === 'playing' ? 'playing' : status === 'paused' ? 'paused' : 'none';
}

/** Rend la mémoire quand plus rien ne se lit : page fermée, ou dix minutes de pause. */
function rest(): void {
  clearTimeout(idle);
  if (player?.playing) return;
  idle = setTimeout(() => {
    if (pages.size === 0) window.close();
    else model.dispose();
  }, pages.size === 0 ? 60_000 : 600_000);
}
rest();
