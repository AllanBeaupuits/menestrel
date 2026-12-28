// Les pages de l'application, servies sous l'adresse app://menestrel/ avec les mêmes règles que
// dans l'extension : aucun script venu d'ailleurs, et l'isolement qui permet à la voix
// d'utiliser plusieurs cœurs.

import { app, protocol, session, type CustomScheme } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';

export const PAGES = 'app://menestrel/';
export const SCHEME: CustomScheme = {
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true },
};

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
/** La voix française, dans les Releases du dépôt, et là où GitHub garde leurs fichiers. */
const FRENCH_VOICE = ['https://github.com/AllanBeaupuits/lecteur-pdf/releases/download/', 'https://*.githubusercontent.com/'];
const HEADERS = {
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' blob: data:",
    'media-src blob:',
    // Les voix viennent de Hugging Face et de GitHub, qui donne aussi le numéro de la dernière version.
    `connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co https://api.github.com ${FRENCH_VOICE.join(' ')}`,
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
};

export function serve(): void {
  // GitHub ne dit pas qu'une page peut lire ces fichiers : on le dit à sa place.
  session.defaultSession.webRequest.onHeadersReceived({ urls: FRENCH_VOICE.map((url) => `${url}*`) }, ({ responseHeaders }, answer) =>
    answer({ responseHeaders: { ...responseHeaders, 'access-control-allow-origin': ['*'] } }),
  );
  const root = join(app.getAppPath(), 'pages') + sep;
  protocol.handle('app', async ({ url }) => {
    const { pathname } = new URL(url);
    const file = join(root, decodeURIComponent(pathname));
    try {
      if (!file.startsWith(root)) throw new Error('hors des pages');
      return new Response(await readFile(file), { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', ...HEADERS } });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
}
