import { test, expect } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const axeSource = fs.readFileSync(path.resolve('node_modules/axe-core/axe.min.js'), 'utf8');
async function runAxe(page) {
  await page.evaluate(axeSource);
  return page.evaluate(() => window.axe.run(document, { rules: { 'color-contrast': { enabled: false } } }));
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

let server;
let baseUrl;

test.beforeAll(async () => {
  const root = path.resolve('dist');
  server = http.createServer((req, res) => {
    const cleanPath = (req.url || '/').split('?')[0];
    let filePath = path.join(root, cleanPath.endsWith('/') ? cleanPath + 'index.html' : cleanPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(root, cleanPath, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

test('Newsroom Admin 24-module UI, Hindi slug transliteration, Command Palette, Focus mode, and responsive layouts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/newsroom-admin/`);

  await expect(page.locator('#viewTitle')).toHaveText('Article studio');
  await expect(page.locator('.nav-item')).toHaveCount(24);

  // Hindi headline auto-transliteration
  await page.fill('#title', 'भारत की डिजिटल सुरक्षा का असली सच');
  await expect(page.locator('#slug')).toHaveValue('bharat-ki-digital-suraksha-ka-asli-sach');

  // Command palette (Ctrl+K)
  await page.keyboard.press('Control+k');
  await expect(page.locator('#cmdPaletteDialog')).toBeVisible();
  await page.fill('#cmdSearchInput', 'Image Studio');
  await page.click('.cmd-item >> nth=0');
  await expect(page.locator('#viewTitle')).toHaveText('Image Creation Studio');
  await expect(page.locator('#imageStudioCanvas')).toBeVisible();

  // Switch back to Create Article & test Focus Mode
  await page.click('[data-view="create"]');
  await page.click('#focusModeBtn');
  await expect(page.locator('body')).toHaveClass(/focus-mode/);
  await page.click('#focusModeBtn');

  // Accessibility check on Newsroom Admin
  const a11yAdmin = await runAxe(page);
  expect(a11yAdmin.violations.filter(v => v.impact === 'critical')).toEqual([]);

  // Tablet & Mobile responsive checks
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('#sidebarToggle')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#sidebarToggle')).toBeVisible();
  await expect(page.locator('#title')).toBeVisible();
});

test('Public homepage remains lightweight and passes accessibility check', async ({ page }) => {
  await page.goto(`${baseUrl}/`);
  const html = await page.content();
  expect(html).not.toContain('studio.bundle.js');
  const a11yHome = await runAxe(page);
  expect(a11yHome.violations.filter(v => v.impact === 'critical')).toEqual([]);
});
