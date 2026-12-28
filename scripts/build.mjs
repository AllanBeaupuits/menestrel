// Construit l'extension dans dist/, ou l'application avec « node scripts/build.mjs application ».
// Notre code est regroupé par esbuild, et les bibliothèques qui chargent leurs propres fichiers
// (workers, wasm) sont copiées telles quelles.
import { build, context } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const target = process.argv.includes('application') ? 'application' : 'extension';
const app = target === 'application';
const out = app ? 'dist-app' : 'dist';
/** Le dossier des pages. Dans l'application, son code reste à côté, hors de leur portée. */
const pages = app ? `${out}/pages` : out;
const pdfjs = 'node_modules/pdfjs-dist';

await rm(out, { recursive: true, force: true });
await mkdir(`${pages}/vendor/pdfjs`, { recursive: true });
await cp('public', pages, { recursive: true, filter: (path) => !app || !path.endsWith('manifest.json') });
if (app) {
  for (const file of ['application.css', 'bienvenue.html', 'mini.html']) await cp(`app/${file}`, `${pages}/${file}`);
  await cp('docs/logo/logo.svg', `${pages}/icons/ara.svg`);
}
for (const file of (await readdir(pages)).filter((f) => f.endsWith('.html'))) {
  let html = await readFile(`${pages}/${file}`, 'utf8');
  // Ce qui ne concerne qu'une des deux cibles : <!-- extension --> … <!-- fin -->
  html = html.replace(/^ *<!-- (extension|application) -->\n([^]*?)^ *<!-- fin -->\n/gm, (_, only, inside) => (only === target ? inside : ''));
  // Les morceaux de page communs : <!-- inclure: nom.html -->
  for (const [mark, name] of [...html.matchAll(/^ *<!-- inclure: (\S+) -->\n/gm)]) {
    html = html.replace(mark, await readFile(`src/partials/${name}`, 'utf8'));
  }
  const left = /<!-- (?:extension|application|fin|inclure).*/.exec(html);
  if (left) throw new Error(`${file} : repère non reconnu, ${left[0]}`);
  if (app) html = html.replace('</head>', '  <link rel="stylesheet" href="application.css">\n</head>');
  await writeFile(`${pages}/${file}`, html);
}
await cp('node_modules/phonon-tts', `${pages}/vendor/phonon`, { recursive: true });
await cp(`${pdfjs}/build/pdf.worker.min.mjs`, `${pages}/vendor/pdfjs/pdf.worker.min.mjs`);
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  await cp(`${pdfjs}/${dir}`, `${pages}/vendor/pdfjs/${dir}`, { recursive: true });
}
await cp(`${pdfjs}/web/images`, `${pages}/images`, { recursive: true });
await cp(`${pdfjs}/LICENSE`, `${pages}/vendor/pdfjs/LICENSE`);

const common = { bundle: true, minifySyntax: true, logLevel: 'info' };
const builds = [
  {
    ...common,
    entryPoints: {
      ...(!app && { background: 'src/background.ts' }),
      lecteur: 'src/viewer/main.ts',
      moteur: 'src/engine/main.ts',
      reglages: 'src/options/main.ts',
      livres: 'src/library/page.ts',
      livre: 'src/book/main.ts',
      ...(app && { bienvenue: 'src/welcome/main.ts', mini: 'src/mini/main.ts' }),
    },
    outdir: pages,
    format: 'esm',
    // Ce que plusieurs pages partagent, comme pdf.js, n'est écrit qu'une fois.
    splitting: true,
    chunkNames: 'commun/[name]-[hash]',
    target: app ? 'chrome156' : 'chrome151',
    // Choisit la version de #plateforme, dans package.json.
    conditions: [target],
    external: ['images/*'],
    loader: { '.svg': 'dataurl' },
  },
];
if (app) {
  builds.push({
    ...common,
    entryPoints: ['app/principal.ts', 'app/pont.ts'],
    outdir: out,
    outExtension: { '.js': '.cjs' },
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
  });
  const { license } = JSON.parse(await readFile('package.json', 'utf8'));
  // L'extension et l'application sortent ensemble, avec le même numéro.
  const { version } = JSON.parse(await readFile('public/manifest.json', 'utf8'));
  const about = {
    name: 'menestrel',
    version,
    description: 'Lit à voix haute les PDF et les livres EPUB',
    author: 'Allan Beaupuits',
    license,
    main: 'principal.cjs',
  };
  await writeFile(`${out}/package.json`, `${JSON.stringify(about, null, 2)}\n`);
}

for (const options of builds) {
  if (process.argv.includes('--watch')) await (await context(options)).watch();
  else await build(options);
}
