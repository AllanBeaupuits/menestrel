// Les pages de l'application, servies sous l'adresse app://menestrel/ avec les mêmes règles que
// dans l'extension : aucun script venu d'ailleurs, et l'isolement qui permet à la voix
// d'utiliser plusieurs cœurs.

import { app, protocol, type CustomScheme } from 'electron';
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
    // Les voix viennent de Hugging Face, et le numéro de la dernière version de GitHub.
    "connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co https://api.github.com",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; '),
};

export function serve(): void {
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
