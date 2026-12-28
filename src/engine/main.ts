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
let idle: ReturnType<typeof setTimeout> | undefined;

platform.onPage((page) => {
  pages.add(page);
  page.onMessage((message) => handle(page, message));
  page.onClose(() => {
    pages.delete(page);
    if (owner === page) {
      owner = null;
      player?.dispose(false);
      player = null;
      media.playbackState = 'none';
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
    const { doc, title, lang, voice, rate, sentences, index } = message;
    player = new Player(doc, title, lang, voice, rate, sentences, index, model, (state) => {
      send(page, state);
      showMedia(state);
      rest();
    });
    player.play();
    return;
  }
  if (page !== owner || !player) return;
  switch (message.type) {
    case 'play': return player.play();
    case 'pause': return player.pause();
    case 'seek': return player.seek(message.index);
    case 'rate': return player.setRate(message.rate);
    case 'voice': return player.setVoice(message.voice);
  }
}

function send(page: PageLink, state: FromEngine): void {
  if (pages.has(page)) page.send(state);
}

platform.onToggle('engine', () => {
  if (player?.playing) player.pause();
  else player?.play();
  return Boolean(player);
});

// Touches multimédia et panneau « À l'écoute » du Mac.
const media = navigator.mediaSession;
media.setActionHandler('play', () => player?.play());
media.setActionHandler('pause', () => player?.pause());
media.setActionHandler('previoustrack', () => player?.seek(player.index - 1));
media.setActionHandler('nexttrack', () => player?.seek(player.index + 1));

function showMedia({ status }: FromEngine): void {
  if (player && media.metadata?.title !== player.title) media.metadata = new MediaMetadata({ title: player.title, artist: platform.name });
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
