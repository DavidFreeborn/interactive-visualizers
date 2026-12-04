import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { elements, orbitPosition } from '../../../docs/gravitational-harp/src/orbits.js';
import { orbitStudy, projectForScore, readProject } from '../../../docs/gravitational-harp/src/project.js';
import { presetScore } from '../../../docs/gravitational-harp/src/presets.js';

const encodings = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const site = fileURLToPath(new URL('../../../docs/gravitational-harp/', import.meta.url));
const prefix = '/gravitational-harp/';
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const key = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) || 'index.html' : null;
  const target = key ? resolve(site, key) : '';
  if (target.startsWith(site)) {
    try {
      const bytes = await readFile(target);
      res.writeHead(200, { 'content-type': encodings[extname(target)] ?? 'application/octet-stream' });
      res.end(bytes);
      return;
    } catch { /* use the standard 404 */ }
  }
  res.writeHead(404).end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + prefix;
const artifacts = process.env.HARP_QA_ARTIFACTS;
if (artifacts) await mkdir(artifacts, { recursive: true });
const engine = process.env.HARP_BROWSER ?? 'chromium';
const executablePath = process.env.HARP_CHROMIUM_PATH;
const browser = await { chromium, firefox, webkit }[engine].launch(engine === 'chromium' && executablePath
  ? { executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] } : {});
const base = { width: 1440, height: 1010 };
const context = await browser.newContext({ viewport: base, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
const btn = (name, p = page) => p.getByRole('button', { name, exact: true });
const tab = (name, p = page) => p.getByRole('tab', { name, exact: true });
let checks = 0;

async function check(name, fn) {
  await fn();
  checks++;
  console.log('PASS ' + engine + ' ' + name);
}

async function shot(p, name) {
  if (artifacts) await p.screenshot({ path: join(artifacts, engine + '-' + name + '.png'), fullPage: true, animations: 'disabled' });
}

async function waitText(p, selector, text) {
  await p.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent.includes(text), [selector, text], { timeout: 4500 });
}

async function assign(id, value, p = page) {
  const field = p.locator('#' + id);
  await field.fill(String(value));
  await field.press('Tab');
}

async function testAxe(p, name) {
  const { violations } = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  assert.deepEqual(violations.map(v => [v.id, v.nodes.map(n => n.target)]), [], name);
}

async function testReflow(p, width, height) {
  await p.setViewportSize({ width, height });
  const box = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
  assert.equal(box[0], box[1], 'The document does not scroll horizontally');
  assert.ok(await btn('Play', p).isVisible());
  await tab('Score', p).click();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
  assert.ok(await p.locator('#score-title').isVisible());
  await shot(p, 'score-' + width);
  await tab('Orbits', p).click();
  assert.ok(await btn('Add planet', p).isVisible());
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
  await tab('Listen', p).click();
  await shot(p, 'listen-' + width);
}

try {
  page.setDefaultTimeout(6000);
  await page.goto(url);
  await page.locator('.preset').first().waitFor();
  await page.evaluate(() => document.fonts.ready);

  await check('first view, local fonts and initial controls', async () => {
    assert.equal(await page.title(), 'Gravitational Harp');
    assert.equal(await page.locator('.preset').count(), 5);
    assert.equal(await page.locator('#piece-orbits').innerText(), '3');
    assert.equal(await page.locator('#piece-planets').innerText(), '5');
    assert.equal(await page.locator('#piece-strings').innerText(), '27');
    assert.match(await page.locator('#piece-reuse').innerText(), /51 plucks per loop.*2 strings shared across orbits/);
    assert.equal(await btn('Christmas decorations').getAttribute('aria-pressed'), 'true');
    const snow = page.locator('.header-snow');
    assert.ok(await snow.isVisible());
    assert.equal(await snow.evaluate(el => getComputedStyle(el, '::before').animationName), 'snowdrift');
    const canvas = await page.locator('#sky').evaluate(el => [el.width, el.height]);
    assert.ok(canvas[0] > 800 && canvas[1] > 430);
    await testAxe(page, 'Listen');
    await shot(page, 'first');
  });

  await check('a saved stock arrangement updates and a saved draft keeps its notes and orbit layout', async () => {
    const [upgraded, edited] = await Promise.all([browser.newContext({ viewport: base }), browser.newContext({ viewport: base })]);
    try {
      const stored = projectForScore({ ...presetScore(), layout: 'single' });
      const p = await upgraded.newPage();
      await p.addInitScript(project => localStorage.setItem('gravitational-harp/project/v1', JSON.stringify(project)), stored);
      await p.goto(url);
      assert.equal(await p.locator('#piece-orbits').innerText(), '3');
      const draft = { ...stored, score: { ...stored.score, title: 'My variation', preset: null } };
      const q = await edited.newPage();
      await q.addInitScript(project => localStorage.setItem('gravitational-harp/project/v1', JSON.stringify(project)), draft);
      await q.goto(url);
      assert.equal(await q.locator('#piece-orbits').innerText(), '1');
      await tab('Score', q).click();
      assert.equal(await q.locator('#score-title').inputValue(), 'My variation');
    } finally {
      await Promise.all([upgraded.close(), edited.close()]);
    }
  });

  await check('default decorations, keyboard toggle and saved preference', async () => {
    const festiveContext = await browser.newContext({ viewport: base, reducedMotion: 'reduce' });
    try {
      await festiveContext.addInitScript(() => {
        const key = 'gravitational-harp/preferences/v1';
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ volume: 37, loop: false }));
      });
      const festive = await festiveContext.newPage();
      festive.on('pageerror', error => errors.push(error.message));
      await festive.goto(url + '?collection=party');
      const toggle = btn('Christmas decorations', festive);
      const garland = festive.locator('#garland');
      const snow = festive.locator('.header-snow');
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
      assert.ok(await snow.isVisible());
      assert.equal(await snow.evaluate(el => getComputedStyle(el, '::before').animationName), 'none');
      assert.equal(await festive.locator('#volume').inputValue(), '37');
      assert.equal(await btn('Loop', festive).getAttribute('aria-pressed'), 'false');
      await festive.waitForFunction(() => {
        const canvas = document.getElementById('garland');
        return !canvas.hidden && canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(value => value > 0);
      });
      await festive.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const pixels = locator => locator.evaluate(canvas => canvas.toDataURL());
      const sky = festive.locator('#sky');
      const before = await pixels(sky);
      await shot(festive, 'decorations-on');
      await toggle.press('Enter');
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.ok(await garland.isHidden());
      assert.ok(await snow.isHidden());
      assert.equal(await pixels(sky), before);
      await shot(festive, 'decorations-off');
      await festive.reload();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.ok(await garland.isHidden());
      await btn('Play', festive).click();
      await toggle.press('Space');
      await festive.waitForFunction(() => document.getElementById('seek').valueAsNumber > .40);
      assert.ok(await btn('Pause', festive).isVisible());
      const decoration = await pixels(garland);
      await festive.waitForFunction(() => document.getElementById('seek').valueAsNumber > .75);
      assert.equal(await pixels(garland), decoration);
      await btn('Pause', festive).click();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
      await festive.waitForFunction(() => JSON.parse(localStorage.getItem('gravitational-harp/preferences/v1'))?.decorations === true);
      await festive.reload();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
      assert.ok(await garland.isVisible());
      for (const [width, height] of [[1366, 680], [820, 1080], [390, 844], [320, 640]]) {
        await festive.setViewportSize({ width, height });
        assert.equal(await festive.evaluate(() => document.documentElement.scrollWidth), width);
        assert.ok(await toggle.isVisible());
        const [bough, stage, subtitle] = await Promise.all([
          garland.boundingBox(), festive.locator('#stage').boundingBox(), festive.locator('.masthead p').boundingBox(),
        ]);
        assert.ok(bough.y + bough.height < stage.y);
        assert.ok(bough.y >= subtitle.y + subtitle.height);
        await shot(festive, 'decorations-' + width);
      }
      await testAxe(festive, 'Decorations on at 320 px');
      await tab('Score', festive).click();
      assert.ok(await garland.isVisible());
      await toggle.click();
      assert.ok(await garland.isHidden());
      assert.ok(await festive.locator('#score-title').isVisible());
    } finally {
      await festiveContext.close();
    }
  });

  await check('play, pause, restart, next pluck, speed, scrubbing, loop and volume', async () => {
    await page.locator('body').press('Space');
    await btn('Pause').waitFor();
    await page.waitForFunction(() => document.getElementById('seek').valueAsNumber > .22);
    await btn('Pause').click();
    const at = Number(await page.locator('#seek').inputValue());
    await page.waitForTimeout(100);
    assert.equal(Number(await page.locator('#seek').inputValue()), at);
    await btn('Restart').click();
    assert.equal(Number(await page.locator('#seek').inputValue()), 0);
    await btn('Next pluck').click();
    await waitText(page, '#now-playing', 'D5');
    assert.equal(Number(await page.locator('#seek').inputValue()), 0);
    await btn('Next pluck').click();
    assert.ok(Number(await page.locator('#seek').inputValue()) > .4);
    await page.locator('#speed').selectOption('2');
    await page.locator('#volume').fill('41');
    await btn('Mute').click();
    assert.equal(await btn('Mute').getAttribute('aria-pressed'), 'true');
    await btn('Mute').click();
    await btn('Loop').click();
    assert.equal(await btn('Loop').getAttribute('aria-pressed'), 'false');
    const end = Number(await page.locator('#seek').getAttribute('max'));
    await page.locator('#seek').fill(String(end - .14));
    await btn('Play').click();
    await btn('Play').waitFor();
    assert.ok(Number(await page.locator('#seek').inputValue()) >= end - .005);
    await btn('Loop').click();
    await page.locator('#speed').selectOption('1');
    await btn('Restart').click();
  });

  await check('repertoire, three-voice canon and expanded view', async () => {
    await page.locator('[data-preset="frere-jacques"]').click();
    assert.equal(await page.locator('#scene-title').innerText(), 'Frère Jacques');
    assert.equal(await page.locator('#piece-planets').innerText(), '3');
    assert.equal(await page.locator('#piece-strings').innerText(), '16');
    await btn('Expand instrument').click();
    await btn('Exit expanded view').waitFor();
    assert.equal(await page.locator('.workbench.expanded').count(), 1);
    assert.ok(await page.locator('.workbench.expanded #garland').isVisible());
    await btn('Exit expanded view').click();
    await btn('Expand instrument').waitFor();
    assert.equal(await page.locator('.workbench.expanded').count(), 0);
    for (const id of ['canon-in-d', 'sakura', 'ode-to-joy', 'first-light']) {
      await page.locator('[data-preset="' + id + '"]').click();
      assert.equal(await page.locator('[data-preset="' + id + '"]').getAttribute('aria-pressed'), 'true');
      assert.ok(Number(await page.locator('#piece-strings').innerText()) > 0);
    }
  });

  await check('all 41 Christmas pieces are reachable, playable scores', async () => {
    const list = page.locator('.preset');
    const range = page.locator('#repertoire-range');
    const previous = btn('Previous pieces');
    const next = btn('Next pieces');
    await btn('Christmas').press('Enter');
    assert.equal(await btn('Christmas').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#scene-title').innerText(), 'First Light');
    assert.ok(await previous.isDisabled());
    const ids = new Set();
    for (let start = 1; start <= 41; start += 5) {
      assert.equal(await range.innerText(), start === 41 ? '41 of 41' : start + '–' + (start + 4) + ' of 41');
      assert.equal(await list.count(), start === 41 ? 1 : 5);
      for (const item of await list.all()) {
        ids.add(await item.getAttribute('data-preset'));
        const name = await item.locator('.preset-name').innerText();
        await item.click();
        assert.equal(await page.locator('#scene-title').innerText(), name);
        assert.equal(await item.getAttribute('aria-pressed'), 'true');
        assert.ok(Number(await page.locator('#piece-strings').innerText()) > 0);
      }
      if (start < 41) await next.press('Enter');
    }
    assert.equal(ids.size, 41);
    assert.ok(await next.isDisabled());
    await previous.press('Enter');
    assert.equal(await range.innerText(), '36–40 of 41');
    await btn('All year').click();
    assert.ok(await range.isHidden());
    assert.equal(await page.locator('#scene-title').innerText(), 'Away in a Manger');
    await page.locator('[data-preset="first-light"]').click();
  });

  await check('Christmas link, loop seam, source credit and mobile reflow', async () => {
    const seasonalContext = await browser.newContext({ viewport: base });
    try {
      const seasonal = await seasonalContext.newPage();
      seasonal.on('pageerror', error => errors.push(error.message));
      seasonal.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
      await seasonal.goto(url + '?collection=christmas');
      await waitText(seasonal, '#scene-title', 'Shchedryk');
      assert.ok(await seasonal.locator('[data-preset="shchedryk"][aria-pressed="true"]').isVisible());
      assert.equal(await seasonal.locator('#piece-orbits').innerText(), '4');
      assert.equal(await seasonal.locator('#piece-strings').innerText(), '26');
      await testAxe(seasonal, 'Christmas collection');
      await shot(seasonal, 'christmas');
      const seek = seasonal.locator('#seek');
      const end = Number(await seek.getAttribute('max'));
      await seek.fill(String(end - .25));
      await btn('Play', seasonal).click();
      await seasonal.waitForFunction(() => document.getElementById('seek').valueAsNumber < .35
        && document.getElementById('now-playing').textContent.includes('C5'));
      await btn('All year', seasonal).click();
      assert.ok(await btn('Pause', seasonal).isVisible());
      assert.match(await seasonal.locator('#scene-title').innerText(), /Shchedryk/);
      await btn('Christmas', seasonal).click();
      await btn('Pause', seasonal).click();
      await seasonal.locator('.model-link').click();
      const source = seasonal.locator('#seasonal-score-source a');
      assert.match(await source.getAttribute('href'), /Leontovych/);
      await seasonal.locator('[data-preset="hallelujah-chorus"]').click();
      assert.match(await source.getAttribute('href'), /mutopiaproject/);
      assert.equal(await seasonal.locator('#piece-parts').innerText(), '4');
      assert.match(await seasonal.locator('#piece-reuse').innerText(), /142 plucks.*23 strings shared/);
      await shot(seasonal, 'hallelujah');
      await btn('Next pieces', seasonal).click();
      await seasonal.locator('[data-preset="christmas-is-coming"]').click();
      assert.equal(await seasonal.locator('#piece-planets').innerText(), '4');
      await shot(seasonal, 'christmas-round');
      await seasonal.waitForFunction(() => JSON.parse(localStorage.getItem('gravitational-harp/project/v1'))?.builtScore?.preset
        === 'christmas-is-coming');
      await seasonal.reload();
      assert.equal(await seasonal.locator('#repertoire-range').innerText(), '6–10 of 41');
      assert.ok(await seasonal.locator('[data-preset="christmas-is-coming"][aria-pressed="true"]').isVisible());
      await seasonal.setViewportSize({ width: 320, height: 670 });
      assert.equal(await seasonal.evaluate(() => document.documentElement.scrollWidth), 320);
      await testAxe(seasonal, 'Christmas mobile collection');
      await shot(seasonal, 'christmas-mobile');
      await tab('Orbits', seasonal).click();
      await btn('Orbit study', seasonal).click();
      assert.match(await seasonal.locator('#scene-title').innerText(), /Free orbits/);
      assert.ok(await source.isHidden());
    } finally {
      await seasonalContext.close();
    }
  });

  await check('the 24-piece party set is playable, browsable and separate from Christmas', async () => {
    const partyContext = await browser.newContext({ viewport: base, acceptDownloads: true });
    try {
      const party = await partyContext.newPage();
      party.on('pageerror', error => errors.push(error.message));
      party.on('response', res => { if (res.status() >= 400) errors.push(res.status() + ' ' + res.url()); });
      await party.goto(url + '?collection=party');
      await waitText(party, '#scene-title', 'Jingle Bells Swing');
      await testAxe(party, 'Party collection');
      await shot(party, 'party');
      await btn('Play', party).click();
      await party.waitForFunction(() => document.getElementById('seek').valueAsNumber > .25);
      await btn('Christmas', party).click();
      assert.equal(await party.locator('#repertoire-range').innerText(), '1–5 of 41');
      assert.ok(await btn('Pause', party).isVisible());
      assert.equal(await party.locator('#scene-title').innerText(), 'Jingle Bells Swing');
      await btn('Pause', party).click();
      await btn('Christmas party', party).press('Space');
      assert.equal(await btn('Christmas party', party).getAttribute('aria-pressed'), 'true');
      await party.locator('[data-preset="chiron-beta-prime"]').click();
      assert.equal(await party.locator('#scene-title').innerText(), 'Chiron Beta Prime');
      assert.equal(await party.locator('#piece-orbits').innerText(), '6');
      await party.locator('.model-link').click();
      assert.match(await party.locator('#seasonal-score-source a').getAttribute('href'), /jonathancoulton/);
      assert.equal(await party.locator('#seasonal-licence a').innerText(), 'CC BY-NC 3.0');
      const [licensed] = await Promise.all([party.waitForEvent('download'), btn('Save', party).click()]);
      const licensedBytes = await readFile(await licensed.path(), 'utf8');
      assert.equal(JSON.parse(licensedBytes).musicAttribution.licence, 'https://creativecommons.org/licenses/by-nc/3.0/');
      assert.equal(readProject(licensedBytes).builtScore.title, 'Chiron Beta Prime');
      await btn('Play', party).click();
      await party.waitForFunction(() => document.getElementById('seek').valueAsNumber > .30);
      await btn('Pause', party).click();
      await shot(party, 'party-chiron');
      await party.locator('[data-preset="carol-of-the-bells-funk"]').click();
      assert.equal(await party.locator('#piece-orbits').innerText(), '3');
      assert.equal(await party.locator('#piece-strings').innerText(), '26');
      await btn('Play', party).click();
      await party.waitForFunction(() => document.getElementById('seek').valueAsNumber > .30);
      await btn('Pause', party).click();
      await shot(party, 'party-electro-funk');
      const ids = new Set();
      for (let start = 1; start <= 24; start += 5) {
        const end = Math.min(24, start + 4);
        assert.equal(await party.locator('#repertoire-range').innerText(), start + '–' + end + ' of 24');
        for (const item of await party.locator('.preset').all()) {
          ids.add(await item.getAttribute('data-preset'));
          const title = await item.locator('.preset-name').innerText();
          await item.click();
          assert.equal(await party.locator('#scene-title').innerText(), title);
          assert.equal(await item.getAttribute('aria-pressed'), 'true');
        }
        if (end < 24) await btn('Next pieces', party).press('Enter');
      }
      assert.equal(ids.size, 24);
      assert.ok(await btn('Next pieces', party).isDisabled());
      await party.waitForFunction(() => JSON.parse(localStorage.getItem('gravitational-harp/project/v1'))?.builtScore?.preset
        === 'reindeer-polka');
      await party.goto(url);
      assert.equal(await btn('Christmas party', party).getAttribute('aria-pressed'), 'true');
      assert.ok(await party.locator('[data-preset="reindeer-polka"][aria-pressed="true"]').isVisible());
      const [file] = await Promise.all([party.waitForEvent('download'), btn('Save', party).click()]);
      const bytes = await readFile(await file.path());
      await btn('Christmas', party).click();
      await party.locator('#project-file').setInputFiles({ name: 'reindeer.harp.json', mimeType: 'application/json', buffer: bytes });
      await waitText(party, '#status', 'Opened');
      assert.equal(await party.locator('#repertoire-range').innerText(), '21–24 of 24');
      assert.ok(await party.locator('[data-preset="reindeer-polka"][aria-pressed="true"]').isVisible());
      for (const [width, height] of [[1366, 680], [820, 1080], [390, 844], [320, 640]]) {
        await party.setViewportSize({ width, height });
        assert.equal(await party.evaluate(() => document.documentElement.scrollWidth), width);
        assert.ok(await btn('Christmas party', party).isVisible());
        await shot(party, 'party-' + width);
      }
      await testAxe(party, 'Party at 320 pixels');
    } finally {
      await partyContext.close();
    }
  });

  await check('orbital study, numeric controls, planet dragging and undo/redo', async () => {
    await tab('Orbits').click();
    await btn('Orbit study').click();
    const scene = orbitStudy();
    assert.equal(await page.locator('#planet-kind').inputValue(), 'ellipse');
    const canvas = await page.locator('#sky').boundingBox();
    const point = orbitPosition(elements(scene.planets[0], scene.star), 0);
    const radii = [...scene.planets.map(p => p.kind === 'ellipse' ? p.a * (1 + p.e) : p.a),
      ...scene.strings.flatMap(s => [Math.hypot(s.a.x, s.a.y), Math.hypot(s.b.x, s.b.y)])];
    const scale = Math.min(canvas.width * .5 - 31, canvas.height * .51 - 39, canvas.height * .49 - 30) / (Math.max(...radii) * 1.045);
    const x = canvas.x + canvas.width * .5 + point.x * scale;
    const y = canvas.y + canvas.height * .51 - point.y * scale;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 29, y + 16, { steps: 5 });
    await page.mouse.up();
    assert.notEqual(Number(await page.locator('#planet-phase').inputValue()), scene.planets[0].phase);
    await btn('Undo').click();
    assert.equal(Number(await page.locator('#planet-phase').inputValue()), scene.planets[0].phase);
    await btn('Redo').click();
    assert.notEqual(Number(await page.locator('#planet-phase').inputValue()), scene.planets[0].phase);
    await btn('Add planet').click();
    await assign('planet-name', 'Test planet');
    await page.locator('#planet-kind').selectOption('spiral');
    await assign('planet-drift', 0.024);
    assert.equal(await page.locator('#planet-drift').inputValue(), '0.024');
    await btn('Remove planet').click();
    assert.equal(await page.locator('#pick-planet option').count(), 3);
    await testAxe(page, 'Orbits');
    await shot(page, 'study');
  });

  await check('string tuning, anchor controls, retuning and manual project round trip', async () => {
    await btn('Strings').click();
    await btn('Add string').click();
    await assign('string-note', 'A4');
    await waitText(page, '#orbit-editor .measures', '440 Hz');
    await page.getByText('Anchors and material', { exact: true }).click();
    await assign('anchor-b-x', '.64');
    await page.waitForFunction(() => document.getElementById('anchor-b-x').valueAsNumber === .64);
    assert.match(await page.locator('#orbit-editor .measures').innerText(), /440 Hz/);
    await page.getByLabel('Keep pitch when the length changes').uncheck();
    await assign('anchor-b-x', '1.12');
    await page.waitForFunction(() => !document.querySelector('#orbit-editor .measures').textContent.includes('440 Hz'));
    await btn('Pluck string').click();
    const [saved] = await Promise.all([page.waitForEvent('download'), btn('Save').click()]);
    const manual = readProject(await readFile(await saved.path(), 'utf8'));
    assert.equal(manual.builtScore, null);
    assert.equal(manual.scene.strings.length, 9);
    await btn('Remove string').click();
    await page.locator('#project-file').setInputFiles({ name: 'study.harp.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(manual)) });
    await waitText(page, '#status', 'Opened');
    await btn('Strings').click();
    assert.equal(await page.locator('#pick-string option').count(), 9);
  });

  await check('keyboard composition, chords, second voice, build, valid and invalid files', async () => {
    await tab('Score').click();
    await btn('New score').click();
    await page.locator('#score-title').fill('Browser test round');
    await page.locator('#score-tempo').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'score-tempo');
    await page.locator('#score-meter').selectOption('6/8');
    await assign('score-bars', 2);
    const root = page.locator('#roll-grid');
    const first = root.locator('[data-midi="69"][data-offset="0"]');
    await first.focus();
    await first.press('Enter');
    assert.equal(await first.getAttribute('aria-pressed'), 'true');
    await first.press('ArrowUp');
    await page.keyboard.press('Space');
    assert.equal(await root.locator('[data-midi="70"][data-offset="0"]').getAttribute('aria-pressed'), 'true');
    await btn('Add part').click();
    await assign('part-name', 'Second voice');
    await page.locator('#part-sound').selectOption('felt');
    await root.locator('[data-midi="63"][data-offset="2"]').click();
    await testAxe(page, 'Score');
    await page.locator('#score-tempo').fill('114');
    await btn('Build orbits').click();
    assert.equal(await page.locator('#scene-title').innerText(), 'Browser test round');
    await waitText(page, '#status', '3 plucks verified');
    const [saved] = await Promise.all([page.waitForEvent('download'), btn('Save').click()]);
    const data = readProject(await readFile(await saved.path(), 'utf8'));
    assert.equal(data.builtScore.meter, '6/8');
    assert.equal(data.builtScore.bpm, 114);
    assert.deepEqual(data.builtScore.parts.map(p => p.notes.map(n => n.midi)), [[69,70],[63]]);
    assert.equal(data.scene.voices[1].name, 'Second voice');
    await page.locator('#project-file').setInputFiles({ name: 'invalid.harp.json', mimeType: 'application/json', buffer: Buffer.from('{') });
    await waitText(page, '#status', 'not valid JSON');
    assert.equal(await page.locator('#scene-title').innerText(), 'Browser test round');
    await page.locator('#project-file').setInputFiles({ name: 'round.harp.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await waitText(page, '#status', 'Opened');
    assert.equal(await page.locator('#scene-title').innerText(), 'Browser test round');
    await page.reload();
    await waitText(page, '#scene-title', 'Browser test round');
    await page.goto(url + '?collection=christmas');
    await waitText(page, '#scene-title', 'Browser test round');
    assert.equal(await btn('Christmas').getAttribute('aria-pressed'), 'true');
    await page.goto(url + '?collection=party');
    await waitText(page, '#scene-title', 'Browser test round');
    assert.equal(await btn('Christmas party').getAttribute('aria-pressed'), 'true');
    await btn('All year').click();
  });

  await check('small viewports, reflow and reduced-motion playback', async () => {
    await page.locator('[data-preset="first-light"]').click();
    for (const [width, height] of [[1366, 680], [820, 1080], [390, 844], [320, 640]]) await testReflow(page, width, height);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await btn('Play').click();
    await page.waitForFunction(() => document.getElementById('seek').valueAsNumber > .42);
    await btn('Pause').click();
    await testAxe(page, 'Mobile');
    await page.setViewportSize(base);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  if (engine === 'chromium') {
    await check('touch drags a planet and scrolls over unoccupied sky', async () => {
      const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      try {
        const p = await mobile.newPage();
        await p.goto(url);
        await p.locator('.preset').first().waitFor();
        await tab('Orbits', p).tap();
        await btn('Orbit study', p).tap();
        await p.evaluate(() => window.scrollTo(0, 0));
        const canvas = await p.locator('#sky').boundingBox();
        const study = orbitStudy();
        const orbit = orbitPosition(elements(study.planets[0], study.star), 0);
        const radii = [...study.planets.map(planet => planet.kind === 'ellipse' ? planet.a * (1 + planet.e) : planet.a),
          ...study.strings.flatMap(s => [Math.hypot(s.a.x, s.a.y), Math.hypot(s.b.x, s.b.y)])];
        const span = Math.min(canvas.width * .5 - 31, canvas.height * .515 - 39, canvas.height * .485 - 30);
        const scale = span / (Math.max(...radii) * 1.045);
        const x = canvas.x + canvas.width * .5 + orbit.x * scale;
        const y = canvas.y + canvas.height * .515 - orbit.y * scale;
        const cdp = await mobile.newCDPSession(p);
        const gesture = async (x, y, dx, dy) => {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (let i = 1; i <= 7; i++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
              touchPoints: [{ x: x + dx * i / 7, y: y + dy * i / 7 }] });
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        };
        await gesture(x, y, 22, 33);
        assert.notEqual(Number(await p.locator('#planet-phase').inputValue()), 305);
        const before = await p.evaluate(() => scrollY);
        await gesture(canvas.x + 10, canvas.y + canvas.height * .60, 0, -120);
        await p.waitForFunction(before => scrollY > before + 20, before, { timeout: 1800 });
      } finally {
        await mobile.close();
      }
    });
  }

  await check('Web Audio oscillator pitch, onset, harmonic balance and headroom', async () => {
    const result = await page.evaluate(async () => {
      const { HarpAudio } = await import('./src/audio.js');
      const sample = 48000;
      const render = async (frequencies, sound, position = .31) => {
        const instrument = new HarpAudio();
        instrument.context = new OfflineAudioContext(2, sample * 2, sample);
        instrument.input = instrument.context.destination;
        for (const freq of frequencies) instrument.note({ frequency: freq, position, sound, strength: .85, pan: 0 }, .095);
        return (await instrument.context.startRendering()).getChannelData(0);
      };
      const spectrum = (data, freq) => {
        let real = 0;
        let imaginary = 0;
        const size = 19200;
        const angular = 2 * Math.PI * freq / sample;
        for (let i = 0; i < size; i++) {
          const x = data[5500 + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / size));
          real += x * Math.cos(angular * i);
          imaginary += x * Math.sin(angular * i);
        }
        return Math.hypot(real, imaginary);
      };
      const data = await render([440], 'harp');
      let dominant = 437;
      let power = 0;
      for (let frequency = 437; frequency <= 443; frequency += .125) {
        const amplitude = spectrum(data, frequency);
        if (amplitude > power) { dominant = frequency; power = amplitude; }
      }
      const chord = await render([261.625565, 329.627557, 391.995436], 'music box');
      const chordPeak = chord.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
      return { dominant, firstSample: data.findIndex(x => Math.abs(x) > 1e-5), chordPeak,
        fundamentals: [261.625565, 329.627557, 391.995436].map(f => spectrum(chord, f)), body: power };
    });
    assert.ok(Math.abs(result.dominant - 440) <= .25, JSON.stringify(result));
    assert.ok(result.firstSample >= 4559 && result.firstSample < 4632, JSON.stringify(result));
    assert.ok(result.chordPeak < .88 && result.chordPeak > .05);
    assert.ok(result.fundamentals.every(x => x > 5));
    console.log('Audio measurement', JSON.stringify(result));
  });

  await check('recorded plucks decode, stay in tune and retain distinct attacks and tails', async () => {
    const result = await page.evaluate(async () => {
      const { HarpAudio } = await import('./src/audio.js');
      const { midiFrequency } = await import('./src/music.js');
      const { BANK_RATE, PLUCK_BANK } = await import('./src/pluck-bank.js');
      const rate = 48000;
      const source = new HarpAudio();
      source.context = new OfflineAudioContext(1, 1, rate);
      const bank = await source.loadBank();
      if (!bank) return { decoded: false };
      const render = async (pitches, sound, position = .32, strength = .72, master = false) => {
        const context = new OfflineAudioContext(2, 2 * rate, rate);
        const instrument = new HarpAudio(master ? context : null);
        if (!master) {
          instrument.context = context;
          instrument.input = context.destination;
        }
        instrument.bank = bank;
        for (const pitch of pitches) instrument.note({ frequency: midiFrequency(pitch), sound, position, strength }, .10);
        return (await context.startRendering()).getChannelData(0);
      };
      const rms = (signal, lo, hi) => {
        const section = signal.subarray(lo * rate, hi * rate);
        return Math.sqrt(section.reduce((s, x) => s + x * x, 0) / section.length);
      };
      const amplitude = (signal, frequency) => {
        const offset = Math.round(.14 * rate);
        const length = Math.round(.42 * rate);
        const omega = 2 * Math.PI * frequency / rate;
        let sin = 0;
        let cos = 0;
        for (let n = 0; n < length; n++) {
          const sample = .5 * (1 - Math.cos(2 * Math.PI * n / length)) * signal[offset + n];
          sin += sample * Math.sin(n * omega);
          cos += sample * Math.cos(n * omega);
        }
        return Math.hypot(sin, cos) / length;
      };
      const rows = [];
      for (const [pitch, sound, position] of [
        [45, 'harp', .32], [69, 'harp', .32], [79, 'harp', .32], [79, 'harp', .08],
        [79, 'felt', .32], [79, 'music box', .32], [81, 'music box', .32],
      ]) {
        const frequency = midiFrequency(pitch);
        const data = await render([pitch], sound, position);
        let best = -Infinity;
        let cents;
        for (let deviation = -12; deviation <= 12; deviation++) {
          const level = amplitude(data, frequency * 2 ** (deviation / 1200));
          if (level > best) { best = level; cents = deviation; }
        }
        const high = amplitude(data, frequency * 4) + amplitude(data, frequency * 5) + amplitude(data, frequency * 6);
        rows.push({ cents, high, tail: rms(data, 1.00, 1.22), onset: data.findIndex(x => Math.abs(x) > 1e-4) / rate });
      }
      const chord = [50, 57, 66, 74, 81];
      const mixed = await render(chord, 'harp', .32, .57, true);
      const samples = bank.buffer.getChannelData(0);
      const guard = Math.max(...Object.values(PLUCK_BANK).flat().map(([, , start, frames]) => {
        const end = (start + frames) / BANK_RATE + bank.offset;
        return rms(samples, end + .016, end + .032);
      }));
      return { decoded: true, duration: bank.buffer.duration, offset: bank.offset, rows,
        peak: mixed.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0),
        chord: chord.map(pitch => amplitude(mixed, midiFrequency(pitch))), guard };
    });
    assert.ok(result.decoded && result.duration > 40, JSON.stringify(result));
    assert.ok(result.rows.every(row => Math.abs(row.cents) <= 5 && row.onset >= .0999 && row.onset < .108), JSON.stringify(result));
    const [, harpA4, harpG5, nearEnd, felt, comb] = result.rows;
    assert.ok(harpA4.tail > .001 && comb.tail > .001, JSON.stringify(result));
    assert.ok(harpG5.tail > felt.tail * 2, JSON.stringify(result));
    assert.ok(nearEnd.high > harpG5.high * 1.2, JSON.stringify(result));
    assert.ok(result.peak < .88 && result.peak > .05 && result.chord.every(amp => amp > .0008), JSON.stringify(result));
    assert.ok(result.guard < .00003, JSON.stringify(result));
    console.log('Recorded audio measurement', JSON.stringify(result));
  });

  await check('512 closely spaced plucks stay below clipping at maximum volume', async () => {
    const peaks = await page.evaluate(async () => {
      const { HarpAudio } = await import('./src/audio.js');
      const { compileScore } = await import('./src/compiler.js');
      const { emptyScore } = await import('./src/presets.js');
      const { Transport } = await import('./src/transport.js');
      const score = { ...emptyScore(), bars: 4, bpm: 240, meter: '4/4', division: 4 };
      const notes = Array.from({ length: 64 }, (_, step) => [{ step, midi: 47 }, { step, midi: 54 }]).flat();
      score.parts = Array.from({ length: 4 }, (_, i) => ({ id: 'stress-' + i, name: 'Part ' + (i + 1),
        volume: 1, muted: false, sound: 'harp', notes }));
      const plan = compileScore(score);
      const render = async recorded => {
        const context = new OfflineAudioContext(2, 48000 * 4, 48000);
        const instrument = new HarpAudio(context);
        instrument.volume(1);
        if (recorded && !await instrument.loadBank()) throw new Error('Could not decode the stress-test sample bank');
        const transport = new Transport(instrument, () => {});
        transport.setSystem(plan.scene, score, plan);
        const hits = plan.events;
        for (let from = 0; from < hits.length;) {
          let to = from + 1;
          while (to < hits.length && hits[to].time === hits[from].time) to++;
          transport.soundGroup(hits, from, to, .052 + hits[from].time / 2);
          from = to;
        }
        const output = await context.startRendering();
        return Math.max(...[0, 1].map(ch => output.getChannelData(ch).reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)));
      };
      return { count: plan.events.length, recorded: await render(true), synthesised: await render(false) };
    });
    assert.equal(peaks.count, 512);
    assert.ok([peaks.recorded, peaks.synthesised].every(peak => peak > .1 && peak < .98), JSON.stringify(peaks));
    console.log('Dense audio measurement', JSON.stringify(peaks));
  });

  await check('animation timing during a three-part performance', async () => {
    await page.locator('[data-preset="frere-jacques"]').click();
    await btn('Restart').click();
    await btn('Play').click();
    const frames = await page.evaluate(async () => {
      const stamps = [];
      const t0 = performance.now();
      await new Promise(resolve => {
        const next = time => { stamps.push(time); if (time - t0 < 1800) requestAnimationFrame(next); else resolve(); };
        requestAnimationFrame(next);
      });
      const intervals = stamps.slice(1).map((t, i) => t - stamps[i]).sort((a, b) => a - b);
      return { count: stamps.length, p95: intervals[Math.floor(intervals.length * .95)], elapsed: stamps.at(-1) - stamps[0] };
    });
    await btn('Pause').click();
    assert.ok(frames.count >= 35, JSON.stringify(frames));
    console.log('Frame measurement', JSON.stringify(frames));
  });

  await check('methodology, console and asset integrity', async () => {
    await page.locator('.model-link').click();
    assert.equal(await page.locator('#model').getAttribute('open'), '');
    await testAxe(page, 'Methodology');
    assert.deepEqual(errors, []);
  });

  if (process.env.HARP_STANDALONE) {
    await check('single-file release works over file://, including sound and saving', async () => {
      const local = await browser.newPage({ viewport: base, acceptDownloads: true });
      const external = [];
      local.on('request', req => { if (req.url().startsWith('http')) external.push(req.url()); });
      await local.addInitScript(() => {
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.buffer?.duration > 40) window.recordedPlucks = (window.recordedPlucks ?? 0) + 1;
          return start.apply(this, args);
        };
      });
      await local.goto(pathToFileURL(resolve(process.env.HARP_STANDALONE)).href);
      await local.locator('.preset').first().waitFor();
      await btn('Play', local).click();
      await local.waitForFunction(() => document.getElementById('seek').valueAsNumber > .2);
      await local.waitForFunction(() => window.recordedPlucks > 0);
      await btn('Pause', local).click();
      const [file] = await Promise.all([local.waitForEvent('download'), btn('Save', local).click()]);
      assert.equal(readProject(await readFile(await file.path(), 'utf8')).builtScore.title, 'First Light');
      assert.deepEqual(external, []);
      await local.close();
    });
  }
  console.log(checks + ' browser checks passed');
} finally {
  await browser.close();
  server.close();
}
