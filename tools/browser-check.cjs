// Plays the real page in Chromium, on phone and on desktop sizes.
// Needs Playwright (not a dependency of the game):
//   node tools/browser-check.cjs [folder for screenshots] [part of a check's name]

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2];
const ONLY = process.argv[3] ?? '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const SMALL = { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true };
const DESKTOP = { viewport: { width: 1440, height: 900 } };

// Served under /morvelune/, like GitHub Pages, to catch absolute paths.
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost').pathname;
  const file = path.join(ROOT, url.replace(/^\/morvelune\//, '/').replace(/\/$/, '/index.html'));
  if (!url.startsWith('/morvelune/') || !file.startsWith(ROOT) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'text/plain' }).end(fs.readFileSync(file));
});

async function openPage(browser, address, options, prepare) {
  const context = await browser.newContext(options);
  if (prepare) await context.addInitScript(prepare);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.problems = [];
  page.on('console', (message) => { if (message.type() === 'error') page.problems.push(message.text()); });
  page.on('pageerror', (error) => page.problems.push(error.message));
  await page.goto(address);
  await page.waitForSelector('h1');
  return page;
}

const button = (page, name) => page.getByRole('button', { name });
const shot = (page, name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, `${name}.png`) }) : null);
const storyText = (page) => page.locator('.story').innerText();
const savedLife = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('morvelune.life')).life);

async function beBorn(page) {
  await button(page, 'Commencer une nouvelle vie').click();
  await button(page, 'Laisser le reste au hasard').click();
  await button(page, 'Naître').click();
}

async function assertFits(page) {
  // Mobile browsers zoom out to show content that is too wide, so compare with the real screen.
  const widest = await page.evaluate(() => Math.max(window.innerWidth, document.documentElement.scrollWidth));
  assert.equal(widest, page.viewportSize().width, 'the page is wider than the screen');
  const extra = await page.evaluate(() => {
    const boxes = [document.documentElement, ...document.querySelectorAll('.life-main, .panel, .choice, .button, .life-top')];
    return boxes.filter((box) => box.offsetParent !== null && box.scrollWidth > box.clientWidth + 1).map((box) => box.className || box.tagName);
  });
  assert.deepEqual(extra, [], 'something is wider than the screen');
}

// One step of a life: continue, or a random available choice.
async function step(page) {
  await page.waitForTimeout(260);
  const next = page.locator('[data-continue]');
  if (await next.count()) return next.click();
  const choices = page.locator('.story [data-choice]:not(:disabled)');
  return choices.nth(Math.floor(Math.random() * await choices.count())).click();
}

const checks = {
  async 'a whole life on a phone, from birth to epitaph'(browser, address) {
    const page = await openPage(browser, address, PHONE);
    await beBorn(page);
    let steps = 0;
    while (!await page.locator('.epitaph').count()) {
      assert.ok(steps < 300, 'this life never ends');
      await step(page);
      await assertFits(page);
      steps += 1;
      if (steps === 25) {
        const before = await storyText(page);
        await page.reload();
        await button(page, /Reprendre cette vie/).click();
        assert.equal(await storyText(page), before, 'reloading changed the story');
      }
    }
    await shot(page, 'phone-epitaph');
    await button(page, 'Relire cette vie').click();
    assert.ok(await page.locator('.year').count() > 5);
    await page.reload();
    await button(page, /Relire cette vie/).click();
    await page.waitForTimeout(260);
    await button(page, 'Commencer une nouvelle vie').click();
    await page.getByRole('heading', { name: 'Qui va naître ?' }).waitFor();
    return page;
  },

  async 'the smallest phone with the longest name'(browser, address) {
    const page = await openPage(browser, address, SMALL);
    await button(page, 'Commencer une nouvelle vie').click();
    await page.getByLabel('Nom').fill('Wilhelmine-Wulfhilde Wwwwwwwww');
    await button(page, 'Continuer').click();
    for (let i = 0; i < 4; i += 1) {
      await assertFits(page);
      await page.locator('.choice').first().click();
    }
    await button(page, 'Naître').click();
    for (let i = 0; i < 24; i += 1) {
      await step(page);
      await assertFits(page);
    }
    await page.waitForTimeout(300);
    await shot(page, 'small-phone');
    return page;
  },

  async 'export, import, and a warning before losing a life'(browser, address) {
    const page = await openPage(browser, address, PHONE);
    await beBorn(page);
    for (let i = 0; i < 12; i += 1) await step(page);
    await button(page, 'Menu').click();
    const [download] = await Promise.all([page.waitForEvent('download'), button(page, /Exporter cette vie/).click()]);
    assert.match(download.suggestedFilename(), /^morvelune-[a-z-]+-\d+-ans\.json$/);
    const file = { name: 'vie.json', mimeType: 'application/json', buffer: fs.readFileSync(await download.path()) };
    const life = await savedLife(page);

    const other = await openPage(browser, address, DESKTOP);
    const importInto = async (target, upload) => {
      const [chooser] = await Promise.all([target.waitForEvent('filechooser'), button(target, /Importer une vie/).click()]);
      await chooser.setFiles(upload);
    };
    await importInto(other, { ...file, buffer: Buffer.from('bonjour') });
    await other.getByText('n’est pas une vie de Morvelune').waitFor();
    await importInto(other, file);
    await other.locator('.life').waitFor();
    assert.deepEqual(await savedLife(other), life);

    await button(page, 'Commencer une nouvelle vie').click();
    await shot(page, 'phone-dialog');
    await button(page, 'Annuler').click();
    assert.deepEqual(await savedLife(page), life);
    await importInto(page, file);
    await page.getByRole('button', { name: 'Remplacer', exact: true }).click();
    assert.deepEqual(await savedLife(page), life);
    page.problems.push(...other.problems);
    return page;
  },

  async 'a damaged save and a browser without storage'(browser, address) {
    const damaged = await openPage(browser, address, PHONE, () => localStorage.setItem('morvelune.life', '{"game":'));
    await damaged.getByText('est abîmée').waitFor();
    const blocked = await openPage(browser, address, PHONE, () => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await beBorn(blocked);
    await blocked.getByText('refuse d’enregistrer').waitFor();
    await step(blocked);
    assert.ok(await blocked.locator('.choice').count());
    blocked.problems.push(...damaged.problems);
    return blocked;
  },

  async 'the keyboard on a desktop'(browser, address) {
    const page = await openPage(browser, address, DESKTOP);
    await beBorn(page);
    let previous = await savedLife(page);
    for (let i = 0; i < 20; i += 1) {
      await page.waitForTimeout(260);
      await page.keyboard.press(previous.phase === 'actions' ? '2' : '1');
      let life = await savedLife(page);
      if (JSON.stringify(life) === JSON.stringify(previous)) {
        await page.keyboard.press('3'); // the first choice cost too much
        life = await savedLife(page);
      }
      assert.notDeepEqual(life, previous);
      previous = life;
      await assertFits(page);
    }
    assert.ok(await page.locator('.sheet').isVisible() && await page.locator('.chronicle').isVisible());
    await button(page, 'Menu').click();
    await shot(page, 'desktop-menu');
    await button(page, 'Revenir à la vie').click();
    assert.ok(await page.locator('.story').isVisible());
    return page;
  },
};

(async () => {
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const address = `http://127.0.0.1:${server.address().port}/morvelune/`;
  const browser = await chromium.launch();
  const results = await Promise.all(Object.entries(checks).filter(([name]) => name.includes(ONLY)).map(async ([name, check]) => {
    try {
      const page = await check(browser, address);
      assert.deepEqual(page.problems, []);
      return `ok      ${name}`;
    } catch (error) {
      process.exitCode = 1;
      return `FAILED  ${name}\n        ${error.message}`;
    }
  }));
  console.log(results.join('\n'));
  await browser.close();
  server.close();
})();
