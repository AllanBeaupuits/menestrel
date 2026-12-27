// Construit l'extension dans dist/ : notre code est regroupé par esbuild, et les
// bibliothèques qui chargent leurs propres fichiers (workers, wasm) sont copiées telles quelles.
import { build, context } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const out = 'dist';
const pdfjs = 'node_modules/pdfjs-dist';

await rm(out, { recursive: true, force: true });
await mkdir(`${out}/vendor/pdfjs`, { recursive: true });
await cp('public', out, { recursive: true });
// Les morceaux de page communs : <!-- inclure: nom.html -->
for (const file of (await readdir(out)).filter((f) => f.endsWith('.html'))) {
  const html = await readFile(`${out}/${file}`, 'utf8');
  const parts = [...html.matchAll(/^ *<!-- inclure: (\S+) -->\n/gm)];
  if (!parts.length) continue;
  let full = html;
  for (const [mark, name] of parts) full = full.replace(mark, await readFile(`src/partials/${name}`, 'utf8'));
  await writeFile(`${out}/${file}`, full);
}
await cp('node_modules/phonon-tts', `${out}/vendor/phonon`, { recursive: true });
await cp(`${pdfjs}/build/pdf.worker.min.mjs`, `${out}/vendor/pdfjs/pdf.worker.min.mjs`);
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  await cp(`${pdfjs}/${dir}`, `${out}/vendor/pdfjs/${dir}`, { recursive: true });
}
await cp(`${pdfjs}/web/images`, `${out}/images`, { recursive: true });
await cp(`${pdfjs}/LICENSE`, `${out}/vendor/pdfjs/LICENSE`);

const options = {
  entryPoints: {
    background: 'src/background.ts',
    lecteur: 'src/viewer/main.ts',
    moteur: 'src/engine/main.ts',
    reglages: 'src/options/main.ts',
    livres: 'src/book/library-page.ts',
    livre: 'src/book/main.ts',
  },
  outdir: out,
  bundle: true,
  format: 'esm',
  target: 'chrome151',
  external: ['images/*'],
  loader: { '.svg': 'dataurl' },
  minifySyntax: true,
  logLevel: 'info',
};

if (process.argv.includes('--watch')) await (await context(options)).watch();
else await build(options);
