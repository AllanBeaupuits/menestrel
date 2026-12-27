// Construit l'extension dans dist/ : notre code est regroupé par esbuild, et les
// bibliothèques qui chargent leurs propres fichiers (workers, wasm) sont copiées telles quelles.
import { build, context } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

const out = 'dist';
const pdfjs = 'node_modules/pdfjs-dist';

await rm(out, { recursive: true, force: true });
await mkdir(`${out}/vendor/pdfjs`, { recursive: true });
await cp('public', out, { recursive: true });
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
