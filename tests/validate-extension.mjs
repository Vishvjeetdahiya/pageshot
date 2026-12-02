import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function mustExist(relPath, context) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Missing file "${relPath}" referenced in ${context}`);
  return full;
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

assert.equal(manifest.manifest_version, 3, 'Expected Manifest V3');
assert.equal(manifest.version, pkg.version, 'manifest.json and package.json versions must match');
assert.ok(manifest.name && manifest.description, 'Manifest name and description are required');

const expectedPermissions = ['activeTab', 'scripting', 'storage', 'downloads', 'debugger'];
assert.deepEqual(
  [...manifest.permissions].sort(),
  [...expectedPermissions].sort(),
  'Manifest permissions drifted from documented minimal set'
);
assert.equal(manifest.host_permissions, undefined, 'No broad host_permissions should be declared');

mustExist(manifest.action.default_popup, 'manifest.action.default_popup');
mustExist(manifest.background.service_worker, 'manifest.background.service_worker');
mustExist(manifest.options_ui.page, 'manifest.options_ui.page');

for (const [size, iconPath] of Object.entries(manifest.icons || {})) {
  mustExist(iconPath, `manifest.icons.${size}`);
}
for (const [size, iconPath] of Object.entries(manifest.action?.default_icon || {})) {
  mustExist(iconPath, `manifest.action.default_icon.${size}`);
}

const htmlFiles = [
  'popup/popup.html',
  'preview/preview.html',
  'history/history.html',
  'settings/settings.html',
  'help/help.html'
];

for (const htmlRel of htmlFiles) {
  const fullHtml = mustExist(htmlRel, 'extension pages');
  const content = fs.readFileSync(fullHtml, 'utf8');
  const htmlDir = path.dirname(fullHtml);
  const refs = [...content.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (ref.startsWith('#') || ref.startsWith('http://') || ref.startsWith('https://')) continue;
    const cleanRef = ref.split('?')[0];
    const target = path.resolve(htmlDir, cleanRef);
    assert.ok(fs.existsSync(target), `Broken local reference "${ref}" in ${htmlRel}`);
  }
}

const sharedCss = fs.readFileSync(path.join(ROOT, 'shared/styles.css'), 'utf8');
for (const match of sharedCss.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
  const target = path.resolve(ROOT, 'shared', match[1]);
  assert.ok(fs.existsSync(target), `Broken CSS asset reference "${match[1]}" in shared/styles.css`);
}

function collectJsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'docs') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full));
    else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) out.push(full);
  }
  return out;
}

const jsFiles = collectJsFiles(ROOT);
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', file]);
}

console.log(`Validated Manifest V3, ${htmlFiles.length} HTML pages, and ${jsFiles.length} JS/MJS modules.`);
