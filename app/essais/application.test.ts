// Lance la vraie application et s'en sert comme une personne : npm run test:app
// MENESTREL peut donner le chemin d'une application déjà construite.

import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { makeBook, makePdf } from './documents';

const built = process.env.MENESTREL && resolve(process.env.MENESTREL);
const program = built || ((await import('electron')).default as unknown as string);
let folder: string;
let app: ChildProcess;
let browser: Browser | undefined;
let reader: Page;
const problems: string[] = [];
/** Windows examine longuement un programme neuf avant de le laisser démarrer. */
const LAUNCH = 90_000;

const inFolder = (name: string) => join(folder, name);

async function launch(): Promise<void> {
  app = spawn(program, [
    ...(built ? [] : ['dist-app']),
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    `--user-data-dir=${inFolder('profil')}`,
    '--remote-debugging-port=0',
    '--disable-audio-output',
  ]);
  const address = await new Promise<string>((found, fail) => {
    createInterface(app.stderr!).on('line', (line) => {
      const match = /^DevTools listening on (.+)$/.exec(line);
      if (match) found(match[1]!);
    });
    app.on('exit', (code, signal) => fail(new Error(`L’application s’est arrêtée au lancement (${signal ?? code}).`)));
  });
  // S'accrocher à une fenêtre qui charge sa première page la fige : attend qu'elle l'affiche.
  let targets: { title: string; url: string }[] = [];
  const start = Date.now();
  while (!targets.some(({ title }) => title === 'Ménestrel')) {
    if (Date.now() - start > LAUNCH) throw new Error(`La bibliothèque ne s’affiche pas : ${JSON.stringify(targets)}`);
    await new Promise((later) => setTimeout(later, 100));
    targets = await (await fetch(`http://${new URL(address).host}/json/list`)).json();
  }
  console.log(`Affichée en ${Date.now() - start} ms.`);
  browser = await chromium.connectOverCDP(address);
  browser.contexts()[0]!.on('weberror', (error) => problems.push(error.error().message));
  reader = await page('livres.html');
}

async function quit(): Promise<void> {
  const closed = app.exitCode === null && once(app, 'exit');
  if (browser) await browser.newBrowserCDPSession().then((session) => session.send('Browser.close')).catch(() => {});
  else app.kill();
  await closed;
}

/** La fenêtre qui montre cette page, une fois ouverte. */
async function page(name: string): Promise<Page> {
  return vi.waitUntil(() => browser!.contexts()[0]!.pages().find((open) => open.url().includes(name)), { timeout: 20_000 });
}

/** Dépose le fichier sur la fenêtre. */
async function openFile(name: string): Promise<void> {
  const mouse = await reader.context().newCDPSession(reader);
  const data = { items: [], files: [inFolder(name)], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) await mouse.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data });
  await reader.waitForFunction(() => document.querySelector<HTMLButtonElement>('#lire')?.disabled === false);
}

const sentence = () => reader.inputValue('#piste');

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'menestrel-'));
  await writeFile(inFolder('marées.pdf'), makePdf([['The sea rises and falls twice a day.', 'This is the tide.', 'It follows the Moon and the Sun.'], ['The Earth turns on its axis every day.']]));
  await writeFile(
    inFolder('livre.epub'),
    makeBook('Around the Moon', 'en', [
      ['The Departure', 'The first sentence of this book is short.', 'The second one is a little longer, but not by much.', 'The third one closes the chapter.'],
      ['The Return', 'They came back to the Earth.'],
    ]),
  );
  await launch();
}, LAUNCH + 10_000);
afterAll(async () => {
  await quit();
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
});

it('isole les pages et ne leur donne accès à rien', async () => {
  expect(await reader.evaluate(() => crossOriginIsolated)).toBe(true);
  expect(await reader.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe('undefined');
  expect(await reader.evaluate(() => fetch('https://example.com').then(() => 'passé', () => 'refusé'))).toBe('refusé');
});

it('ouvre un PDF', async () => {
  await openFile('marées.pdf');
  expect((await reader.textContent('#titre'))?.normalize()).toBe('marées.pdf');
  expect(await reader.textContent('#total')).toBe('2');
  expect(await reader.inputValue('#langue')).toBe('en');
  await reader.click('.retour');
});

it('ouvre un livre et avance de deux phrases', async () => {
  await openFile('livre.epub');
  expect(await reader.textContent('#titre')).toBe('Around the Moon');
  await reader.click('#suivante');
  await reader.click('#suivante');
  expect(await sentence()).toBe('2');
});

/** Hugging Face n'est pas joignable partout. Sur GitHub, il l'est, et cet essai compte. */
const online = process.env.CI || (await fetch('https://huggingface.co', { method: 'HEAD' }).then((r) => r.ok, () => false));

it.runIf(online)('lit avec la voix anglaise, et reprend au même endroit après un redémarrage', { timeout: 240_000 }, async () => {
  await reader.click('#reglages');
  const settings = await page('reglages.html');
  const english = settings.locator('[data-langue=en]');
  await english.locator('.installer').click();
  await english.locator('.essayer').click({ timeout: 180_000 });
  await english.locator('.mesure', { hasText: 'de voix par seconde' }).waitFor({ timeout: 90_000 });
  console.log(process.platform, process.arch, await english.locator('.mesure').textContent());
  await settings.close();

  await reader.click('#lire');
  await reader.waitForFunction(() => document.body.classList.contains('joue') && Number(document.querySelector<HTMLInputElement>('#piste')?.value) >= 4, null, { timeout: 90_000 });
  await reader.keyboard.press('Space');
  await expect.poll(() => reader.textContent('#lire span')).toBe('Reprendre');
  const stopped = await sentence();

  await quit();
  await launch();
  await reader.click('article a');
  await reader.waitForFunction(() => document.querySelector<HTMLButtonElement>('#lire')?.disabled === false);
  expect(await sentence()).toBe(stopped);
});

it('ne rencontre aucune erreur en chemin', () => expect(problems).toEqual([]));
