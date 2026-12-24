import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const entry = path.join(root, 'src', 'newsroom-admin', 'bundle.js');
const outJs = path.join(root, 'site', 'newsroom-admin', 'studio.bundle.js');

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'iife',
  target: ['es2020'],
  outfile: outJs,
});

// Copy PDF.js worker for self-hosted CSP compliance
const pdfWorkerSrc = path.join(root, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
const pdfWorkerDst = path.join(root, 'site', 'newsroom-admin', 'pdf.worker.min.mjs');
if (fs.existsSync(pdfWorkerSrc)) {
  fs.copyFileSync(pdfWorkerSrc, pdfWorkerDst);
}

console.log('Built newsroom admin bundle:', path.relative(root, outJs));
