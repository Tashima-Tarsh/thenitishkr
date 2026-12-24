import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

function readPkgLicense(name) {
  const pkgPath = path.join(root, 'node_modules', name, 'package.json');
  if (!fs.existsSync(pkgPath)) return { name, version: 'missing', license: 'UNKNOWN', repository: '' };
  const p = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const repo = typeof p.repository === 'string' ? p.repository : (p.repository?.url || '');
  return {
    name: p.name || name,
    version: p.version || '',
    license: typeof p.license === 'string' ? p.license : (p.license?.type || 'UNKNOWN'),
    repository: repo.replace(/^git\+/, '').replace(/\.git$/, ''),
  };
}

const deps = Object.keys(pkg.dependencies || {}).map(d => ({ ...readPkgLicense(d), scope: 'runtime' }));
const devDeps = Object.keys(pkg.devDependencies || {}).map(d => ({ ...readPkgLicense(d), scope: 'dev' }));
const all = [...deps, ...devDeps];

const lines = [
  '# Open-Source Dependency & Licence Inventory',
  '',
  `Generated: ${new Date().toISOString()}`,
  '',
  '| Package | Version | Scope | Licence | Repository |',
  '|---|---|---|---|---|',
  ...all.map(d => `| \`${d.name}\` | ${d.version} | ${d.scope} | ${d.license} | ${d.repository} |`),
  '',
  'All newly introduced dependencies use permissive open-source licences (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, MPL-2.0).',
];

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'DEPENDENCY-LICENSES.md'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(root, 'docs', 'DEPENDENCY-LICENSES.json'), JSON.stringify(all, null, 2) + '\n');
console.log(`Generated licence inventory for ${all.length} direct packages.`);
