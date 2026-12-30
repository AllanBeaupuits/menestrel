// Lance la vraie application et s'en sert comme une personne : npm run test:app
// MENESTREL peut donner le chemin d'une application déjà construite.

import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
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
/** Sinon, une vérification répétée n'attend qu'une seconde. */
const SLOW = { timeout: 20_000 };

const inFolder = (name: string) => join(folder, name);

/** Le dossier où l'application garde tout. */
let kept = 'profil';
const profile = () => `--user-data-dir=${inFolder(kept)}`;
/** La langue de l'ordinateur, pour ce programme seulement. Windows ne le permet pas. */
let system: string | undefined;
/** Sur Mac, l'application installée : le système lui confie les fichiers lui-même. */
const bundle = process.platform === 'darwin' && built ? /^.*\.app/.exec(built)![0] : null;

/** Lance l'application. Avec un fichier, comme le ferait un double-clic. */
async function launch(file?: string, title = 'Ménestrel', shown = file ? 'livre.html' : 'livres.html'): Promise<void> {
  const debugging = join(inFolder(kept), 'DevToolsActivePort');
  await rm(debugging, { force: true });
  const flags = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), profile(), '--remote-debugging-port=0', '--disable-audio-output', ...(system && process.platform === 'darwin' ? ['-AppleLanguages', `(${system})`] : [])];
  const env = { ...process.env, ...(system && { LANGUAGE: system }) };
  app =
    file && bundle
      ? spawn('open', ['-W', '-a', bundle, inFolder(file), '--args', ...flags])
      : spawn(program, [...(built ? [] : ['dist-app']), ...flags, ...(file ? [inFolder(file)] : [])], { env });
  // S'accrocher à une fenêtre qui charge sa première page la fige : attend qu'elle l'affiche.
  let address = '';
  let targets: { title: string; url: string }[] = [];
  const start = Date.now();
  while (!targets.some((target) => target.title === title)) {
    if (app.exitCode !== null) throw new Error(`L’application s’est arrêtée au lancement (${app.exitCode}).`);
    if (Date.now() - start > LAUNCH) throw new Error(`« ${title} » ne s’affiche pas : ${JSON.stringify(targets)}`);
    await new Promise((later) => setTimeout(later, 100));
    try {
      address = `127.0.0.1:${(await readFile(debugging, 'utf8')).split('\n')[0]}`;
      targets = await (await fetch(`http://${address}/json/list`)).json();
    } catch {
      // Pas encore démarrée.
    }
  }
  console.log(`Affichée en ${Date.now() - start} ms${file ? ', avec un document' : ''}.`);
  browser = await chromium.connectOverCDP(`http://${address}`);
  browser.contexts()[0]!.setDefaultTimeout(20_000);
  browser.contexts()[0]!.on('weberror', (error) => problems.push(error.error().message));
  reader = await page(shown);
}

const page = (name: string) => vi.waitUntil(() => browser!.contexts()[0]!.pages().find((one) => one.url().includes(name)), { timeout: 20_000 });

/** Ouvre un fichier pendant que l'application tourne. */
async function openWith(name: string): Promise<void> {
  const [command, words] = bundle ? ['open', ['-a', bundle]] : [program, [...(built ? [] : ['dist-app']), ...(process.platform === 'linux' ? ['--no-sandbox'] : []), profile()]];
  await once(spawn(command, [...words, inFolder(name)], { stdio: 'ignore' }), 'exit');
}

async function quit(): Promise<void> {
  const closed = app.exitCode === null && once(app, 'exit');
  if (browser) await browser.newBrowserCDPSession().then((session) => session.send('Browser.close')).catch(() => {});
  else app.kill();
  await closed;
}

/** La fenêtre peut se fermer avant même que le clic soit confirmé. */
async function clickAndClose(window: Page, button: string): Promise<void> {
  const closed = window.waitForEvent('close');
  await window.click(button).catch(() => {});
  await closed;
}

/** Dépose les fichiers sur la fenêtre. */
async function drop(...names: string[]): Promise<void> {
  const mouse = await reader.context().newCDPSession(reader);
  const data = { items: [], files: names.map(inFolder), dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) await mouse.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data });
}

/** Attend que le document affiché soit prêt à être écouté. */
const ready = () => reader.waitForFunction(() => document.querySelector('#piste') && document.querySelector<HTMLButtonElement>('#lire')?.disabled === false);
const playing = () => reader.waitForFunction(() => document.body.classList.contains('joue'), null, { timeout: 90_000 });
const shown = () => reader.locator('article:visible .titre').allTextContents();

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
  await writeFile(inFolder('config (1).json'), JSON.stringify({ flow_lm: {} }));
  // Ces essais lisent les textes en français, même sur un ordinateur qui ne l'est pas.
  await mkdir(inFolder(kept));
  await writeFile(join(inFolder(kept), 'langue'), 'fr');
  await launch(undefined, 'Bienvenue dans Ménestrel', 'bienvenue.html');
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

it('installe la voix française au premier lancement', async () => {
  const voice = 'https://github.com/AllanBeaupuits/menestrel/releases/download/voix-francaise/*';
  await reader.route(voice, (route) => route.abort());
  await reader.reload();
  await reader.locator('.alerte', { hasText: 'Vérifie ta connexion' }).waitFor();
  await reader.unroute(voice);

  const files: Record<string, string> = { 'config.json': '{"flow_lm":{}}', 'tokenizer.json': '{"model":{"vocab":{}}}', 'model.q8.gguf': 'GGUF' };
  await reader.route(voice, (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: files[route.request().url().split('/').pop()!]! }));
  await reader.click('#reessayer');
  await reader.click('#ouvrir');
  await reader.waitForURL(/livres\.html/);
  await reader.unroute(voice);

  await reader.click('#reglages');
  const french = reader.locator('[data-langue=fr]');
  await french.locator('.supprimer').click();
  await french.locator('.installer').waitFor();
});

it('accepte aussi les fichiers de la voix, et dit lesquels manquent', async () => {
  await reader.click('details summary');
  await reader.setInputFiles('#fichiers', inFolder('livre.epub'));
  await reader.locator('.erreur', { hasText: 'Il manque encore config.json, tokenizer.json et model.q8.gguf.' }).waitFor();
  await reader.setInputFiles('#fichiers', inFolder('config (1).json'));
  await reader.locator('.recu', { hasText: 'config.json' }).waitFor();
  expect(await reader.locator('.recu').count()).toBe(1);
  await reader.click('#retour');
  await reader.waitForURL(/livres\.html/);
});

it('annonce une nouvelle version, et n’insiste pas', async () => {
  const installer = await reader.evaluate(() => window.pont.about().then((about) => about.installer));
  const url = `https://github.com/AllanBeaupuits/menestrel/releases/download/v99.0.0/${installer}`;
  await reader.route('https://api.github.com/**', (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { tag_name: 'v99.0.0', assets: [{ name: 'autre.zip', browser_download_url: '' }, { name: installer, browser_download_url: url }] } }),
  );
  await reader.evaluate(() => localStorage.removeItem('version'));
  await reader.reload();
  await reader.locator('#nouveaute', { hasText: 'Ménestrel 99.0.0 est sorti.' }).waitFor();
  expect(await reader.getAttribute('#nouveaute a', 'href')).toBe(url);
  await reader.click('#nouveaute button');
  await reader.reload();
  await reader.waitForSelector('#vide:visible');
  expect(await reader.isVisible('#nouveaute')).toBe(false);
  await reader.unroute('https://api.github.com/**');
  await reader.evaluate(() => localStorage.removeItem('version'));
});

it('range les PDF et les livres, et les retrouve', async () => {
  await reader.waitForSelector('#vide:visible');
  await drop('marées.pdf', 'livre.epub');
  await reader.waitForSelector('article:nth-child(2)');
  expect(await shown()).toEqual(['Around the Moon', 'marées']);
  const pdf = reader.locator('article', { hasText: 'marées' });
  expect(await pdf.locator('.auteur').textContent()).toBe('PDF, 2 pages');
  expect(await pdf.locator('img').evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalHeight > image.naturalWidth))).toBe(true);

  await reader.fill('#mots', 'MOON around');
  expect(await shown()).toEqual(['Around the Moon']);
  await reader.fill('#mots', 'marees');
  expect(await shown()).toEqual(['marées']);
  await reader.fill('#mots', '');
  await reader.click('[data-vue=pdf]');
  expect(await shown()).toEqual(['marées']);
  await reader.click('[data-vue=tout]');
});

it('retire un document par son menu, après confirmation', async () => {
  const card = reader.locator('article', { hasText: 'marées' });
  await card.locator('.actions').click();
  await card.locator('.retirer').click();
  await reader.locator('#retrait', { hasText: 'Retirer « marées »' }).getByText('Annuler').click();
  expect(await shown()).toEqual(['Around the Moon', 'marées']);

  await card.locator('.couverture').click({ button: 'right' });
  await card.locator('.retirer').click();
  await reader.click('#retrait [value=oui]');
  await card.waitFor({ state: 'detached' });
  expect(await shown()).toEqual(['Around the Moon']);
  // Le voilà de retour, pour la suite.
  await drop('livre.epub', 'marées.pdf');
  await card.waitFor();
});

it('ouvre un PDF', async () => {
  await reader.click('article:has-text("marées")');
  await ready();
  expect(await reader.textContent('#titre')).toBe('marées');
  expect(await reader.textContent('#total')).toBe('2');
  expect(await reader.inputValue('#langue')).toBe('en');
});

it('ouvre un livre déposé sur un PDF, et avance de deux phrases', async () => {
  await drop('livre.epub');
  await reader.waitForURL(/livre\.html/);
  await ready();
  expect(await reader.textContent('#titre')).toBe('Around the Moon');
  await reader.click('#suivante');
  await reader.click('#suivante');
  expect(await sentence()).toBe('2');
});

it('ouvre les fichiers de l’ordinateur, qu’elle soit déjà lancée ou non', { timeout: 2 * LAUNCH }, async () => {
  await openWith('marées.pdf');
  await reader.waitForURL(/lecteur\.html/);
  await ready();
  expect(await reader.textContent('#titre')).toBe('marées');

  const size = () => reader.evaluate(() => [innerWidth, innerHeight]);
  const before = await size();
  await reader.evaluate(() => resizeTo(820, 610));
  // Electron attend un quart de seconde avant de la retenir.
  await new Promise((later) => setTimeout(later, 1000));
  const resized = await size();
  expect(resized).not.toEqual(before);
  await quit();
  await launch('livre.epub', 'Around the Moon');
  await ready();
  expect(await reader.textContent('#titre')).toBe('Around the Moon');
  // La fenêtre retrouve sa taille.
  expect(await size()).toEqual(resized);
});

it('montre le mini-lecteur, même sans écoute', async () => {
  await reader.click('#mini');
  const mini = await page('mini.html');
  await mini.locator('mark', { hasText: 'Ouvre un document' }).waitFor();
  expect(await mini.isDisabled('#lire')).toBe(true);
  await clickAndClose(mini, '#revenir');
  await reader.waitForURL(/livres\.html/);
  await reader.click('article:has-text("Around the Moon") a');
  await ready();
});

it('passe en anglais, mini-lecteur compris, et y reste après un redémarrage', { timeout: 2 * LAUNCH }, async () => {
  await reader.click('#mini');
  const mini = await page('mini.html');
  await reader.click('#reglages');
  await reader.selectOption('#interface', 'en');
  await reader.locator('h1', { hasText: 'Settings' }).waitFor();
  await mini.locator('#precedente[title^="Previous sentence"]').waitFor();
  await clickAndClose(mini, '#fermer');
  await reader.locator('#retour', { hasText: 'Back' }).click();
  await ready();
  expect(await reader.textContent('#lire')).toContain('Listen');

  await quit();
  // Ce que l'application relit avant d'ouvrir une page, pour ses menus.
  expect(await readFile(join(inFolder('profil'), 'langue'), 'utf8')).toBe('en');
  await launch();
  // La fenêtre a son titre avant que la page soit traduite.
  await reader.locator('h1', { hasText: 'My library' }).waitFor();
  await reader.click('#reglages');
  await reader.selectOption('#interface', 'fr');
  await reader.locator('h1', { hasText: 'Réglages' }).waitFor();
  await reader.click('#retour');
  await reader.click('article:has-text("Around the Moon") a');
  await ready();
});

/** Hugging Face n'est pas joignable partout. Sur GitHub, il l'est, et cet essai compte. */
const online = process.env.CI || (await fetch('https://huggingface.co', { method: 'HEAD' }).then((r) => r.ok, () => false));

it.runIf(online)('lit avec les vraies voix, d’une page à l’autre et après un redémarrage', { timeout: 420_000 }, async () => {
  await reader.click('#reglages');
  for (const lang of ['fr', 'en']) {
    const voice = reader.locator(`[data-langue=${lang}]`);
    await voice.locator('.installer').click();
    await voice.locator('.essayer').click({ timeout: 120_000 });
    await voice.locator('.mesure', { hasText: 'de voix par seconde' }).waitFor({ timeout: 90_000 });
    console.log(process.platform, process.arch, lang, await voice.locator('.mesure').textContent());
  }
  await reader.click('#retour');

  // Le mini-lecteur suit l'écoute et la commande.
  await ready();
  await reader.click('#suivante');
  // Cinq fois, car il se raccroche à l'écoute au moment même où elle démarre.
  for (let turn = 0; turn < 5; turn++) {
    await reader.click('#mini');
    const mini = await page('mini.html');
    await reader.click('#lire');
    await expect.poll(() => mini.getAttribute('#lire', 'aria-label'), SLOW).toBe('Pause');
    await mini.click('#lire');
    await expect.poll(() => reader.textContent('#lire'), SLOW).toContain('Reprendre');
    await clickAndClose(mini, '#fermer');
  }
  await reader.click('#lire');
  await playing();

  // Elle continue aussi dans la bibliothèque.
  await reader.click('.retour');
  const phrase = reader.locator('#ecoute mark');
  const first = await phrase.textContent({ timeout: 20_000 });
  await expect.poll(() => phrase.textContent(), { timeout: 60_000 }).not.toBe(first);
  await reader.keyboard.press('Space');
  await expect.poll(() => reader.getAttribute('#lire', 'aria-label'), SLOW).toBe('Reprendre');
  const stopped = await phrase.textContent();

  await quit();
  await launch();
  expect(await reader.locator('#reprendre mark', { hasText: /./ }).textContent()).toBe(stopped);
  await reader.click('#reprendre .fort');
  await playing();
  expect(await reader.evaluate(() => [...(CSS.highlights.get('phrase') ?? [])].join('').trim())).toBe(stopped);
});

/** Change la langue de l'ordinateur. Sous Windows, c'est celle de toute la machine : sur GitHub seulement. */
function speak(language: string): void {
  if (process.platform === 'win32') execFileSync('powershell', ['-NoProfile', '-Command', `Set-WinUserLanguageList ${language} -Force`]);
  else system = language;
}

it.runIf(process.platform !== 'win32' || process.env.CI)('démarre en français ou en anglais, selon l’ordinateur', { timeout: 3 * LAUNCH }, async () => {
  await quit();
  try {
    for (const [language, title] of [['fr-CA', 'Bienvenue dans Ménestrel'], ['de-DE', 'Welcome to Ménestrel']] as const) {
      speak(language);
      // Un premier lancement, sans rien de gardé.
      kept = `profil ${language}`;
      await launch(undefined, title, 'bienvenue.html');
      // Le titre français est déjà dans le HTML : il ne compte qu'une fois le script passé.
      await reader.waitForLoadState();
      expect(await reader.title()).toBe(title);
      await quit();
      // Ce n'est pas un choix : si l'ordinateur change de langue, l'interface aussi.
      expect(await readdir(inFolder(kept))).not.toContain('langue');
    }
  } finally {
    await quit();
    if (process.platform === 'win32') speak('en-US');
    system = undefined;
    kept = 'profil';
  }
});

/** Un vrai double-clic, sur une machine de GitHub où rien d'autre n'ouvre les EPUB. */
it.runIf(process.platform === 'win32' && process.env.CI)('s’ouvre d’un double-clic sous Windows', { timeout: LAUNCH }, async () => {
  await quit();
  // Le même profil, à sa place habituelle : l'accueil est déjà passé.
  await cp(inFolder('profil'), join(process.env.APPDATA!, 'Ménestrel'), { recursive: true });
  const windows = () => execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; (Get-Process Menestrel -ErrorAction Ignore).MainWindowTitle'], { encoding: 'utf8' });
  execFileSync('cmd', ['/c', 'start', '', inFolder('livre.epub')]);
  try {
    await expect.poll(windows, { timeout: 60_000, interval: 1000 }).toContain('Around the Moon');
  } finally {
    execFileSync('taskkill', ['/f', '/im', 'Menestrel.exe']);
  }
});

/** Sur Mac, « Ouvrir avec » propose l'application sans qu'elle prenne la place d'une autre. */
it.runIf(bundle && process.env.CI)('figure dans « Ouvrir avec » sur Mac', () => {
  const ask = (name: string) =>
    execFileSync('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('AppKit'); const file = $.NSURL.fileURLWithPath(${JSON.stringify(inFolder(name))}); const space = $.NSWorkspace.sharedWorkspace; JSON.stringify({ all: ObjC.deepUnwrap(space.URLsForApplicationsToOpenURL(file).valueForKey('path')), first: ObjC.unwrap(space.URLForApplicationToOpenURL(file).path) })`], { encoding: 'utf8' });
  for (const name of ['livre.epub', 'marées.pdf']) {
    const { all, first } = JSON.parse(ask(name)) as { all: string[]; first: string };
    console.log(name, 'est ouvert par', first);
    expect(all.join(' ')).toContain('Menestrel.app');
    expect(first).not.toContain('Menestrel.app');
  }
});

it('ne rencontre aucune erreur en chemin', () => expect(problems).toEqual([]));
