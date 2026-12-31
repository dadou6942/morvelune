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
// Without animations, except where the animation itself is checked.
const STILL = { reducedMotion: 'reduce' };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ...STILL };
// What Safari leaves to a page on an iPhone 15, its own bars shown.
const SAFARI = { viewport: { width: 393, height: 645 }, hasTouch: true, isMobile: true, ...STILL };
const SMALL = { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, ...STILL };
const DESKTOP = { viewport: { width: 1440, height: 900 }, ...STILL };
const TABS = ['Famille', 'Fiche', 'Chronique', 'Menu', 'Vie'];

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
const openTab = (page, name) => page.getByRole('button', { name, exact: true }).click();
const shot = (page, name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, `${name}.png`) }) : null);
const storyText = (page) => page.locator('.story').textContent();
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
    const boxes = [document.documentElement, ...document.querySelectorAll('.life-main, .hud, .story, .panel, .choice, .button, .explain, .tabs, .card, .pop, .pop-body, .trade, .sign')];
    return boxes.filter((box) => box.offsetParent !== null && box.scrollWidth > box.clientWidth + 1).map((box) => box.className || box.tagName);
  });
  assert.deepEqual(extra, [], 'something is wider than the screen');
}

// Nothing below the edge of the screen: what is shown is all there is.
async function assertOneScreen(page, what = '') {
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.life-main, .family, .sheet, .pop-body, .is-notebook, .card')]
    .filter((box) => box.scrollHeight > box.clientHeight + 1)
    .map((box) => `${box.className} by ${box.scrollHeight - box.clientHeight}px: ${document.querySelector('.story h2')?.textContent}`));
  assert.deepEqual(hidden, [], `one has to scroll ${what}`);
}

// Reads the cards that tell what has just happened, and closes them.
async function readCards(page) {
  const card = page.locator('dialog.card[open]');
  const titles = [];
  while (await card.count()) {
    titles.push(await card.locator('h2').textContent());
    await assertFits(page);
    await page.waitForTimeout(260);
    await card.locator('button').click();
  }
  return titles;
}

// One step of a life: continue, or a random available choice.
async function step(page) {
  await readCards(page);
  await page.waitForTimeout(260);
  const next = page.locator('[data-continue]');
  if (await next.count()) {
    await next.click();
    return readCards(page);
  }
  const choices = page.locator('.story [data-choice]:not(:disabled)');
  await choices.nth(Math.floor(Math.random() * await choices.count())).click();
  await readCards(page); // a stage of the Pallor reached by the choice comes with the next page
  return null;
}

async function finishLife(page, { onStep } = {}) {
  for (let steps = 0; !await page.locator('.epitaph').count(); steps += 1) {
    assert.ok(steps < 500, 'this life never ends');
    await step(page);
    await assertFits(page);
    await onStep?.(steps);
  }
}

// A married adult with children of all ages, made by the rules of the game itself.
const familyLife = async (options) => {
  const { adult, content, withFamily } = await import('../tests/helpers.js');
  const { serializeLife } = await import('../js/engine/save.js');
  const life = withFamily(adult({ name: options.name ?? 'Aldric Morne' }), options.childAges);
  Object.assign(life, { age: options.age ?? 44 });
  life.stats.gold = 60;
  options.change?.(life, content);
  return serializeLife(life);
};

// The same person, in front of each foe of the game: { foe: save }.
const fightLives = async (change = () => {}) => {
  const { adult, content, situation, withFamily } = await import('../tests/helpers.js');
  const { chooseOption, withEvent } = await import('../js/engine/life.js');
  const { serializeLife } = await import('../js/engine/save.js');
  const saves = {};
  for (const event of content.events) {
    event.choices.forEach((choice, index) => {
      const foe = choice.outcome?.fight?.foe;
      if (!foe || saves[foe]) return;
      const life = withFamily(adult({ name: 'Wilhelmine Morne', gender: 'female' }), [8]);
      if (event.cast?.suitor) life.family.spouse = null;
      life.family.siblings[0].name = 'Wilhelmine';
      Object.assign(life, situation(event));
      life.gear.weapon = { id: 'axe', kills: 12, bearers: ['Aldric', 'Wilhelmine'] };
      change(life);
      saves[foe] = serializeLife(chooseOption(withEvent(life, content, event.id), content, index));
    });
  }
  return saves;
};

// Lives just before a great moment.
const greatDays = async () => {
  const { adult, content, withFamily } = await import('../tests/helpers.js');
  const { chooseOption, proceed, withEvent } = await import('../js/engine/life.js');
  const { serializeLife } = await import('../js/engine/save.js');
  const someone = (ages) => {
    const life = withFamily(adult({ name: 'Wilhelmine Morne', gender: 'female' }), ages);
    life.gear.weapon = { id: 'axe', kills: 12, bearers: ['Wilhelmine'] };
    return life;
  };
  const year = chooseOption(withEvent(someone([8]), content, 'dust_tax'), content, 0);
  const alone = someone([]);
  alone.family.spouse = null;
  const last = structuredClone(year);
  last.family.people[0].age = 19;
  last.result.fatal = { epitaph: 'Morte de froid.', pallor: false };
  return { year: serializeLife(year), wedding: serializeLife(withEvent(alone, content, 'matchmaking')), death: serializeLife(proceed(last, content)) };
};

const goOut = async (page) => {
  await page.waitForTimeout(260);
  await page.locator('[data-village]').click();
  await page.waitForTimeout(260);
};
const visit = async (page, place) => {
  await page.locator(`.is-${place} button`).click();
  await page.waitForTimeout(260);
};
const comeBack = async (page) => {
  await button(page, 'Revenir sur la place').click();
  await page.waitForTimeout(260);
};

const openWith = (browser, address, options, saved) => openPage(browser, address, {
  ...options, storageState: { origins: [{ origin: new URL(address).origin, localStorage: [{ name: 'morvelune.life', value: saved }] }] },
});

const checks = {
  async 'a whole life on a phone, from birth to epitaph'(browser, address) {
    const page = await openPage(browser, address, PHONE);
    await beBorn(page);
    await finishLife(page, { onStep: async (steps) => {
      if (steps !== 25) return;
      const before = await storyText(page);
      await page.reload();
      await button(page, /Reprendre cette vie/).click();
      await readCards(page);
      assert.equal(await storyText(page), before, 'reloading changed the story');
    } });
    await shot(page, 'phone-epitaph');
    await button(page, 'Relire cette vie').click();
    assert.ok(await page.locator('.year').count() > 2);
    await page.reload();
    await button(page, /Relire cette vie|Choisir un héritier/).click();
    await page.waitForTimeout(260);
    await page.locator('.epitaph').waitFor();
    return page;
  },

  async 'a match, a wedding and the family tab on a phone'(browser, address) {
    const page = await openWith(browser, address, PHONE, await familyLife({
      age: 24, childAges: [], change: (life) => { life.family.spouse = null; },
    }));
    await button(page, /Reprendre cette vie/).click();
    await openTab(page, 'Famille');
    await page.getByText('Une femme').click();
    await assertFits(page);
    await openTab(page, 'Vie');
    await readCards(page);
    await page.waitForTimeout(260);
    await button(page, /Chercher un parti/).click();
    await readCards(page);
    await page.waitForTimeout(300);
    assert.equal(await page.locator('.story .choice').count(), 4);
    await assertFits(page);
    await assertOneScreen(page);
    await shot(page, 'phone-matches');
    await page.locator('.story .choice').nth(2).click();
    await page.waitForTimeout(260);
    await shot(page, 'phone-wedding');
    const { spouse } = (await savedLife(page)).family;
    await openTab(page, 'Famille');
    await page.locator('.family').getByText(spouse.name, { exact: false }).first().waitFor();
    await page.getByText('Non', { exact: true }).click();
    assert.equal((await savedLife(page)).family.wish, false);
    assert.ok(await page.locator('.family').isVisible(), 'changing a wish stays on the family tab');
    await assertFits(page);
    return page;
  },

  async 'choosing an heir, on the smallest phone'(browser, address) {
    const saved = await familyLife({
      name: 'Wilhelmine-Wulfhilde Wwwwwwwww', childAges: [24, 16, 9, 3],
      change: (life) => { life.stats.health = 1; life.family.people[1].state = 'away'; },
    });
    const page = await openWith(browser, address, SMALL, saved);
    await button(page, /Reprendre cette vie/).click();
    for (const tab of TABS) { await openTab(page, tab); await assertFits(page); }
    await openTab(page, 'Famille');
    await shot(page, 'small-family');
    await openTab(page, 'Vie');
    await finishLife(page);
    await page.waitForTimeout(260);
    if (!await button(page, 'Choisir ton héritier').count()) return page;
    await page.reload();
    await button(page, /Choisir un héritier/).click();
    await page.waitForTimeout(260);
    await button(page, 'Choisir ton héritier').click();
    await page.waitForTimeout(300);
    await page.locator('.heirs .relative').last().click();
    await assertFits(page);
    await shot(page, 'small-heirs');
    const before = await savedLife(page);
    const chosen = await page.locator('.heirs .relative').last().textContent();
    await button(page, `Continuer avec ${chosen}`).click();
    const heir = await savedLife(page);
    assert.equal(heir.character.name.split(' ')[0], chosen);
    assert.equal(heir.lineage.generation, 2);
    assert.equal(heir.lineage.ancestors[0].name, before.character.name);
    await page.waitForTimeout(260);
    await shot(page, 'small-heir-start');
    for (const tab of TABS) { await openTab(page, tab); await assertFits(page); }
    for (let i = 0; i < 12; i += 1) { await step(page); await assertFits(page); }
    return page;
  },

  async 'a fight on a phone, round after round'(browser, address) {
    const { bandit } = await fightLives((life) => { life.stats.strength = 90; life.stats.health = 100; });
    const page = await openWith(browser, address, PHONE, bandit);
    await button(page, /Reprendre cette vie/).click();
    assert.equal(await page.locator('.fight-grid .choice:not(:disabled)').count(), 5);
    await page.waitForTimeout(300);
    await shot(page, 'phone-fight');
    for (let rounds = 0; !await page.getByText('te supplie').count(); rounds += 1) {
      assert.ok(rounds < 40, 'this fight never ends');
      await button(page, /^Frapper/).click();
      await assertFits(page);
      const { fight } = await savedLife(page);
      const told = await storyText(page);
      await page.reload();
      await button(page, /Reprendre cette vie/).click();
      assert.equal(await storyText(page), told, 'reloading changed the round');
      assert.deepEqual((await savedLife(page)).fight, fight);
      await page.waitForTimeout(260);
    }
    await shot(page, 'phone-mercy');
    await button(page, /^Le laisser partir/).click();
    await page.getByText(/^Victoire en \d+\stours?$/).waitFor();
    await assertFits(page);
    await page.waitForTimeout(260);
    await button(page, 'Année suivante').click();
    await readCards(page);
    await button(page, /Aller au village/).waitFor();
    return page;
  },

  async 'the blows of a fight, seen in the picture'(browser, address) {
    const { bandit } = await fightLives((life) => { life.stats.strength = 90; life.stats.health = 100; });
    const moving = (options) => ({ ...options, reducedMotion: 'no-preference' });
    const page = await openWith(browser, address, moving(SAFARI), bandit);
    await button(page, /Reprendre cette vie/).click();
    await page.waitForTimeout(400);
    assert.ok(!await page.locator('.hud').isVisible(), 'health is written over the picture');
    const picture = () => page.locator('.stage canvas').evaluate((canvas) => canvas.toDataURL().length + canvas.toDataURL().slice(-400));
    const plates = async () => (await page.locator('.plate-value').allTextContents()).map((text) => Number(text.match(/\d+/)[0]));
    const inSave = async () => { const { stats, fight } = await savedLife(page); return [stats.health, fight.vigor]; };
    for (const way of [/^Frapper/, /^Parer|^Te préparer/, /^Feinter/]) {
      if (!await button(page, way).count()) break; // the bandit has already given up
      const before = await picture();
      await button(page, way).click();
      const started = Date.now();
      await page.waitForTimeout(1100);
      assert.notEqual(await picture(), before, 'nothing moves');
      if (await page.locator('.hit').count()) assert.match(await page.locator('.hit').first().textContent(), /^(−\d+|Raté|Paré|Sans effet)$/);
      await page.locator('.story [data-choice]').first().waitFor();
      assert.ok(Date.now() - started < 4000, 'a round takes too long');
      assert.deepEqual(await plates(), await inSave());
      await assertOneScreen(page, 'in a fight');
      await page.waitForTimeout(300);
    }
    await shot(page, 'safari-blows');

    // One touch goes straight to the next round.
    await page.evaluate((text) => localStorage.setItem('morvelune.life', text), bandit);
    await page.reload();
    await button(page, /Reprendre cette vie/).click();
    await page.waitForTimeout(400);
    await button(page, /^Frapper/).click();
    await page.waitForTimeout(300);
    await page.locator('.stage').click();
    await page.locator('.story [data-choice]').first().waitFor({ timeout: 400 });
    assert.deepEqual(await plates(), await inSave());
    return page;
  },

  async 'a year goes by, a wedding and an heir, seen in the picture'(browser, address) {
    const { year, wedding, death } = await greatDays();
    const page = await openWith(browser, address, { ...SAFARI, reducedMotion: 'no-preference' }, year);
    const picture = () => page.locator('.stage canvas').evaluate((canvas) => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      return data.reduce((sum, value, index) => (index % 4 === 3 ? sum : sum + value), 0) / data.length;
    });
    const resume = async (text) => {
      await page.evaluate((save) => localStorage.setItem('morvelune.life', save), text);
      await page.reload();
      await button(page, /Reprendre cette vie|Choisir un héritier/).click();
      await page.waitForTimeout(300);
    };
    await button(page, /Reprendre cette vie/).click();
    await page.waitForTimeout(300);
    const day = await picture();
    const { age } = await savedLife(page);
    await page.locator('[data-continue]').click();
    await page.waitForTimeout(420);
    assert.ok(await picture() < day / 2, 'no night goes by');
    assert.match(await page.locator('.year-mark').textContent(), /^An \d+$/);
    assert.match(await page.locator('.life-age').textContent(), new RegExp(`^${age + 1}.ans`));
    assert.ok(await page.locator('.story [data-choice]').first().isVisible(), 'the words wait for the picture');
    await shot(page, 'safari-year');
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('.year-mark').count(), 0);
    const spring = await picture();
    assert.ok(spring > 10, 'the night stays');
    await assertOneScreen(page, 'after a year');

    // Nothing is played again when one comes back to a life.
    await page.reload();
    await button(page, /Reprendre cette vie/).click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.year-mark').count(), 0);
    assert.ok(Math.abs(await picture() - spring) < 6, 'a night goes by when one comes back');

    // One touch ends what is played, and presses no button.
    await resume(year);
    await page.locator('[data-continue]').click();
    await page.waitForTimeout(450);
    await page.locator('.stage').click();
    await page.waitForTimeout(160);
    assert.ok(await picture() > spring / 2, 'the night goes on');
    assert.equal(await page.locator('.year-mark').count(), 0);
    assert.equal((await savedLife(page)).phase, 'actions');

    await resume(wedding);
    await page.locator('.story [data-choice]').nth(1).click();
    await page.waitForTimeout(1300);
    await shot(page, 'safari-wedding');
    assert.equal((await savedLife(page)).result.from.moment, 'wedding');
    await page.waitForTimeout(900);
    await assertOneScreen(page, 'at a wedding');

    // The cards wait until the picture has been seen.
    await resume(death);
    await button(page, 'Choisir ton héritier').click();
    await page.waitForTimeout(300);
    await page.locator('.heirs .relative').first().click();
    await button(page, /^Continuer avec/).click();
    await page.waitForTimeout(900);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await shot(page, 'safari-heir');
    await page.locator('dialog[open]').waitFor({ timeout: 3000 });
    return page;
  },

  async 'every foe on the smallest phone'(browser, address) {
    const saves = Object.values(await fightLives((life) => { life.character.school = 'arms'; life.stats.health = 20; }));
    assert.ok(saves.length > 12);
    const page = await openWith(browser, address, SMALL, saves[0]);
    for (const save of saves) {
      await page.evaluate((text) => localStorage.setItem('morvelune.life', text), save);
      await page.reload();
      await button(page, /Reprendre cette vie/).click();
      await assertFits(page);
      for (let i = 0; i < 3; i += 1) { await step(page); await assertFits(page); }
    }
    return page;
  },

  async 'the village, on a phone and on a desktop'(browser, address) {
    const saved = await familyLife({ age: 30, childAges: [], change: (life) => {
      Object.assign(life.stats, { gold: 200, strength: 50 });
      life.job = { id: 'farmer', grade: 0, years: 1 };
    } });
    const page = await openWith(browser, address, PHONE, saved);
    await button(page, /Reprendre cette vie/).click();
    await goOut(page);
    await assertFits(page);
    await shot(page, 'phone-village');

    await visit(page, 'forge');
    const offers = page.locator('.smith .choice');
    assert.equal(await offers.count(), 3);
    const weapon = await offers.first().locator('.choice-name').innerText();
    await offers.first().click();
    assert.ok((await savedLife(page)).gear.weapon);
    assert.ok(await offers.first().isDisabled(), 'the smith still sells what one has just bought');
    await assertFits(page);
    await comeBack(page);

    await visit(page, 'shop');
    await button(page, /Acheter pour 80/).click();
    assert.deepEqual((await readCards(page)).length, 1);
    await page.getByRole('heading', { name: 'Chez Aldric' }).last().waitFor();
    assert.equal((await savedLife(page)).shop.level, 1);
    await assertFits(page);
    await shot(page, 'phone-shop');
    await comeBack(page);

    await visit(page, 'hall');
    await page.locator('[data-trade="scribe"]').click();
    await assertFits(page);
    await page.locator('[data-trade="smith"]').click();
    await page.getByText('Tu perds ton grade').waitFor();
    await shot(page, 'phone-trades');
    await button(page, 'Devenir forgeron').click();
    assert.deepEqual(await readCards(page), ['Apprenti']);
    assert.equal(await button(page, 'Devenir forgeron').count(), 0);
    const { job, age, stats } = await savedLife(page);
    assert.deepEqual([job, age], [{ id: 'smith', grade: 0, years: 0 }, 30]);
    assert.equal(await page.locator('.pop .purse').innerText(), `${stats.gold}\u00a0or`);
    await comeBack(page);
    await page.locator('.is-home button').click();
    await button(page, /Travailler à la forge/).waitFor();
    await openTab(page, 'Fiche');
    for (const name of [weapon, 'Apprenti', 'Échoppe']) {
      await page.locator('.slots').getByText(name, { exact: true }).click();
      await assertFits(page);
    }

    const wide = await openWith(browser, address, DESKTOP, saved);
    await button(wide, /Reprendre cette vie/).click();
    await goOut(wide);
    await assertFits(wide);
    await shot(wide, 'desktop-village');
    await wide.keyboard.press('5');
    await wide.waitForTimeout(260);
    await wide.locator('.smith .choice').nth(2).click();
    assert.ok((await savedLife(wide)).gear.armour);
    await assertFits(wide);
    await wide.keyboard.press('Escape');
    await wide.waitForTimeout(260);
    await wide.keyboard.press('6');
    assert.ok(await wide.locator('.story .choice').first().isVisible(), 'one cannot go home');
    page.problems.push(...wide.problems);
    return page;
  },

  async 'a journey, whatever the road brings'(browser, address) {
    const { content } = await import('../tests/helpers.js');
    const { openDeals, startJourney } = await import('../js/engine/life.js');
    const { parseSave, serializeLife } = await import('../js/engine/save.js');
    const { life } = parseSave(await familyLife({ age: 30, change: (one) => { one.stats.gold = 100; } }), content);
    // Sold at once, stopped on the road, or sold and then held up in town.
    const wanted = { outcome: null, event: null, town: null };
    for (let rng = 1; Object.values(wanted).includes(null); rng += 1) {
      const lucky = { ...life, rng };
      const next = startJourney(lucky, content, openDeals(lucky, content)[0].deal.id);
      wanted[next.current?.prelude?.sale ? 'town' : next.phase] ??= serializeLife(lucky);
    }
    const page = await openWith(browser, address, { ...PHONE, reducedMotion: 'no-preference' }, wanted.outcome);
    for (const [phase, save] of Object.entries(wanted)) {
      await page.evaluate((text) => localStorage.setItem('morvelune.life', text), save);
      await page.reload();
      await button(page, /Reprendre cette vie/).click();
      await goOut(page);
      await visit(page, 'market');
      assert.equal(await page.locator('.deal').count(), 3);
      await assertFits(page);
      await shot(page, 'phone-market');
      await page.locator('.deal').first().click();
      await page.locator('.roll-stakes').getByText('Tu arrives').waitFor();
      await assertFits(page);
      await page.locator('.roll-stakes').waitFor({ state: 'detached' });
      assert.equal((await savedLife(page)).phase, phase === 'town' ? 'event' : phase);
      assert.equal(await page.getByText('Voyage réussi').count(), phase === 'outcome' ? 1 : 0);
      await assertFits(page);
      await assertOneScreen(page, 'on the road');
      await shot(page, `phone-road-${phase}`);
      await page.waitForTimeout(300);
    }
    return page;
  },

  async 'the brotherhood, from the first day to the old registers'(browser, address) {
    const page = await openWith(browser, address, SAFARI, await familyLife({ age: 30, childAges: [], change: (life) => { life.stats.will = 40; } }));
    await button(page, /Reprendre cette vie/).click();
    await goOut(page);
    await visit(page, 'chapel');
    await assertFits(page);
    await assertOneScreen(page, 'at the chapel door');
    await shot(page, 'safari-chapel-door');
    await page.locator('[data-join]').click();
    await assertOneScreen(page, 'on becoming a gravedigger');
    assert.deepEqual(await readCards(page), ['Porteur']);
    assert.deepEqual((await savedLife(page)).guild, { rank: 0, missions: 0, refusals: 0 });
    await assertOneScreen(page, 'at the chapel');
    await shot(page, 'safari-chapel');
    const title = await page.locator('.mission h3').innerText();
    await page.locator('[data-mission]').click();
    await page.locator('.pop').waitFor({ state: 'detached' });
    await page.locator('.story').getByRole('heading', { name: title }).waitFor();
    await assertOneScreen(page, 'in a mission');
    assert.match((await savedLife(page)).current.eventId, /^mission_/);

    const high = await openWith(browser, address, SAFARI, await familyLife({ age: 30, childAges: [], change: (life) => {
      life.guild = { rank: 2, missions: 1, refusals: 1 };
    } }));
    await button(high, /Reprendre cette vie/).click();
    await goOut(high);
    await assertFits(high);
    await visit(high, 'chapel');
    await high.getByText('Au prochain refus').waitFor();
    await assertFits(high);
    await assertOneScreen(high, 'at the chapel of a watcher');
    await high.locator('[data-register]').click();
    assert.match((await savedLife(high)).current.eventId, /^archive_/);
    await assertOneScreen(high, 'among the registers');
    await openTab(high, 'Fiche');
    await high.locator('.slots').getByText('Veilleur', { exact: true }).click();
    await assertFits(high);
    await assertOneScreen(high, 'on the sheet of a watcher');
    page.problems.push(...high.problems);
    return page;
  },

  async 'the notebook, from the first clue to the last choice'(browser, address) {
    const { adult, content, withFamily } = await import('../tests/helpers.js');
    const { chooseInFight, chooseOption, currentEvent, fightOptions, listChoices, startSearch } = await import('../js/engine/life.js');
    const { serializeLife } = await import('../js/engine/save.js');
    const { clues, steps, endings } = content.quest;
    const lifeWith = (count, step) => {
      const life = withFamily(adult({ name: 'Wilhelmine Morne', gender: 'female' }), [12]);
      Object.assign(life, { age: 40 });
      Object.assign(life.stats, { strength: 90, will: 90, cunning: 90, health: 100, sanity: 90, gold: 200 });
      life.lineage.notebook = { clues: clues.slice(0, count).map(({ id }) => ({ id, by: 'Aldric', year: 320 })), step, ending: null };
      return life;
    };
    // The year of a step, played until something is written in the notebook.
    const played = (step, wanted) => {
      for (let rng = 1; rng < 400; rng += 1) {
        const start = startSearch({ ...lifeWith(clues.length, step), rng }, content);
        for (const { index } of listChoices(start, content, currentEvent(start, content))) {
          let life = chooseOption(start, content, index);
          for (let blow = 0; life.phase === 'fight' && blow < 40; blow += 1) life = chooseInFight(life, content, fightOptions(life, content).find(({ enabled }) => enabled).index);
          if (life.phase === 'outcome' && wanted(life)) return serializeLife(life);
        }
      }
      throw new Error(`step ${step} never ends`);
    };
    const reload = async (page, save) => {
      await page.evaluate((text) => localStorage.setItem('morvelune.life', text), save);
      await page.reload();
      await button(page, /Reprendre cette vie/).click();
    };

    const page = await openWith(browser, address, SAFARI, serializeLife(lifeWith(0, 0)));
    await button(page, /Reprendre cette vie/).click();
    await openTab(page, 'Chronique');
    await page.locator('[data-view="notebook"]').click();
    await page.getByText('aucun des 12 indices').waitFor();
    for (const index of [0, 11]) await page.locator('.clue').nth(index).click();
    await page.getByRole('heading', { name: 'Un indice manque ici' }).waitFor();
    assert.equal(await page.locator('[data-search]').count(), 0);
    await assertOneScreen(page, 'in an empty notebook');

    for (const [index, { needs, name, event }] of steps.entries()) {
      await reload(page, serializeLife(lifeWith(needs, index)));
      const tab = page.locator('.tab.has-news');
      await tab.click();
      await page.locator('[data-view="notebook"]').click();
      await page.getByRole('heading', { name }).waitFor();
      await assertFits(page);
      await assertOneScreen(page, `in the notebook, step ${index + 1}`);
      await shot(page, `safari-notebook-${index + 1}`);
      for (let clue = 0; clue < clues.length; clue += 1) {
        await page.locator('.clue').nth(clue).click();
        await assertOneScreen(page, `to read the clue ${clues[clue].id} at step ${index + 1}`);
      }
      await page.waitForTimeout(260);
      await page.locator('[data-search]').click();
      assert.equal((await savedLife(page)).current.eventId, event);
      await assertOneScreen(page, `in the scene of step ${index + 1}`);
      await shot(page, `safari-step-${index + 1}`);
      if (index === steps.length - 1) break;
      await reload(page, played(index, (life) => life.result.pages?.step === index + 1));
      await page.waitForTimeout(260);
      await button(page, 'Année suivante').click();
      await page.locator('dialog.card[open]').waitFor();
      await assertOneScreen(page, `in the discovery of step ${index + 1}`);
      await shot(page, `safari-found-${index + 1}`);
      const titles = await readCards(page);
      assert.equal(titles[0], name);
      assert.equal(titles.some((title) => title.startsWith('Qui a tué la lune')), index === steps.length - 2);
    }

    for (const { id, name } of endings) {
      await reload(page, played(steps.length - 1, (life) => life.lineage.notebook.ending?.id === id));
      await page.waitForTimeout(260);
      await button(page, 'Année suivante').click();
      await page.locator('dialog.card[open]').waitFor();
      await assertOneScreen(page, `in the ending ${id}`);
      assert.deepEqual((await readCards(page)).slice(0, 1), [name]);
      await openTab(page, 'Chronique');
      await page.locator('[data-view="notebook"]').click();
      await page.getByRole('heading', { name }).waitFor();
      assert.equal(await page.locator('.has-news').count(), 0);
      await assertOneScreen(page, `in the notebook after ${id}`);
      await openTab(page, 'Fiche');
      await page.locator('.marks').getByText(name).click();
      await assertFits(page);
    }

    const wide = await openWith(browser, address, DESKTOP, serializeLife(lifeWith(steps[0].needs, 0)));
    await button(wide, /Reprendre cette vie/).click();
    await wide.locator('[data-view="notebook"]').click();
    await assertFits(wide);
    await shot(wide, 'desktop-notebook');
    await wide.waitForTimeout(260);
    await wide.locator('[data-search]').click();
    assert.equal((await savedLife(wide)).current.eventId, steps[0].event);
    page.problems.push(...wide.problems);
    return page;
  },

  async 'the lives of the version before, on a phone'(browser, address) {
    const saves = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/v4-saves.json'), 'utf8')));
    const page = await openPage(browser, address, PHONE);
    for (const save of saves) {
      await page.evaluate((text) => localStorage.setItem('morvelune.life', text), typeof save === 'string' ? save : JSON.stringify(save));
      await page.reload();
      await button(page, /Reprendre cette vie|Choisir un héritier|Relire cette vie/).click();
      await readCards(page);
      await openTab(page, 'Chronique');
      await page.locator('[data-view="notebook"]').click();
      await page.getByText('aucun des 12 indices').waitFor();
      await openTab(page, 'Vie');
      await step(page);
      await assertFits(page);
    }
    return page;
  },

  async 'effects are told once, on a phone'(browser, address) {
    const { adult, content, withFamily } = await import('../tests/helpers.js');
    const { withEvent } = await import('../js/engine/life.js');
    const { serializeLife } = await import('../js/engine/save.js');
    const page = await openWith(browser, address, PHONE, serializeLife(withEvent(withFamily(adult()), content, 'birth')));
    await button(page, /Reprendre cette vie/).click();
    assert.equal((await storyText(page)).match(/Or −2/g).length, 1, 'the price of a birth is repeated');
    await assertFits(page);
    await shot(page, 'phone-birth');
    await page.waitForTimeout(260);
    await page.locator('.story .choice').first().click();
    assert.doesNotMatch(await storyText(page), /Or −2/, 'a certain effect is told again after the choice');
    await page.waitForTimeout(260);
    await button(page, 'Année suivante').click();
    return page;
  },

  async 'everything on one screen, on an iPhone 15'(browser, address) {
    const saved = await familyLife({ childAges: [19, 12, 4], age: 40, change: (life) => {
      life.stats.gold = 180; // enough to be taxed
      life.job = { id: 'gravedigger', grade: 2, years: 1 };
      life.shop = { level: 1, founder: 'Wilhelmine' };
    } });
    const page = await openWith(browser, address, SAFARI, saved);
    await button(page, /Reprendre cette vie/).click();
    await assertOneScreen(page, 'at the start of a year');
    await shot(page, 'safari-year');
    // The fullest square: no money, a trade to lose, one more journey than usual.
    const square = await openWith(browser, address, SAFARI, await familyLife({ childAges: [], age: 40, change: (life) => {
      Object.assign(life.stats, { gold: 4, strength: 60, will: 20 });
      life.job = { id: 'scribe', grade: 1, years: 1 };
    } }));
    await button(square, /Reprendre cette vie/).click();
    await goOut(square);
    await assertFits(square);
    await shot(square, 'safari-village');
    for (const place of ['shop', 'market', 'forge', 'hall']) {
      await visit(square, place);
      await assertFits(square);
      await assertOneScreen(square, place);
      await shot(square, `safari-${place}`);
      if (place !== 'hall') await comeBack(square);
    }
    for (const trade of await square.locator('.trade').all()) {
      await trade.click();
      await assertOneScreen(square, await trade.innerText());
    }
    // The fullest of all years: widowed with children, penniless, and about to die of anything.
    const worst = await familyLife({ childAges: [19, 12, 4], age: 58, change: (life) => {
      life.family.spouse = null;
      Object.assign(life.stats, { health: 2, gold: 0, corruption: 80 });
    } });
    const full = await openWith(browser, address, SAFARI, worst);
    await button(full, /Reprendre cette vie/).click();
    await assertOneScreen(full, 'at the start of the worst year');
    await shot(full, 'safari-worst-year');
    page.problems.push(...full.problems, ...square.problems);
    for (const tab of ['Famille', 'Fiche']) {
      await openTab(page, tab);
      await assertOneScreen(page, tab);
      const things = page.locator(tab === 'Famille' ? '.family .ask' : '.sheet .ask');
      for (let i = 0; i < await things.count(); i += 1) {
        await things.nth(i).click();
        await assertOneScreen(page, `${tab}, ${await things.nth(i).textContent()}`);
      }
      await shot(page, `safari-${tab}`);
    }
    await openTab(page, 'Vie');
    for (let i = 0; i < 70 && !await page.locator('.epitaph').count(); i += 1) {
      await step(page);
      await assertOneScreen(page, 'during a life');
    }
    return page;
  },

  async 'what has happened comes first, on cards'(browser, address) {
    const { adult, content } = await import('../tests/helpers.js');
    const { withEvent } = await import('../js/engine/life.js');
    const { serializeLife } = await import('../js/engine/save.js');
    const life = withEvent({ ...adult(), stats: { ...adult().stats, corruption: 51 } }, content, 'hanged_wood');
    const { name, text, at } = content.balance.pallorStages[1];
    life.current.prelude = { action: 'work', text: 'Tu creuses des fossés.', changes: [], notes: [], notices: [{ title: name, text, stage: at }] };
    const page = await openWith(browser, address, PHONE, serializeLife(life));
    await button(page, /Reprendre cette vie/).click();
    await page.getByRole('dialog', { name }).waitFor();
    await assertFits(page);
    await page.waitForTimeout(260);
    await shot(page, 'phone-card');
    await button(page, 'OK').click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await openTab(page, 'Famille');
    await openTab(page, 'Vie');
    assert.equal(await page.locator('dialog[open]').count(), 0, 'the same card is shown twice');
    assert.ok(await page.locator('.story .choice').count() >= 3);
    return page;
  },

  async 'the cursor of a draw'(browser, address) {
    const { adult, content } = await import('../tests/helpers.js');
    const { withEvent } = await import('../js/engine/life.js');
    const { serializeLife } = await import('../js/engine/save.js');
    const saved = serializeLife(withEvent(adult(), content, 'hanged_wood'));
    const page = await openWith(browser, address, { ...PHONE, reducedMotion: 'no-preference' }, saved);
    const choose = async () => {
      await button(page, /Reprendre cette vie/).click();
      await page.waitForTimeout(300);
      await page.locator('.story .choice').filter({ hasText: '%' }).last().click();
      await page.locator('.roll-mark').waitFor();
    };
    await choose();
    await assertFits(page);
    assert.equal(await page.locator('.story .choice').count(), 0, 'one could choose again during the draw');
    await shot(page, 'phone-draw');
    const told = await savedLife(page);
    await page.locator('.roll-stakes').waitFor({ state: 'detached' });
    assert.deepEqual(await savedLife(page), told);
    // A tap ends the draw at once, with the same result.
    await page.evaluate((text) => localStorage.setItem('morvelune.life', text), saved);
    await page.reload();
    await choose();
    await page.waitForTimeout(300);
    const start = Date.now();
    await page.locator('.roll').click();
    await page.locator('.roll-stakes').waitFor({ state: 'detached' });
    assert.ok(Date.now() - start < 700, 'a tap does not end the draw');
    assert.deepEqual(await savedLife(page), told);
    return page;
  },

  async 'the end of a lineage on a desktop'(browser, address) {
    const saved = await familyLife({
      childAges: [20], change: (life) => {
        life.family.people = [];
        life.family.spouse = null;
        life.stats.health = 1;
        life.lineage.ancestors = [{
          name: 'Ondine Morne', gender: 'female', race: 'human', born: 262, age: 51, epitaph: 'Morte dans un puits.', job: { id: 'scribe', grade: 2, years: 4 }, guild: 1,
          children: [{ name: 'Aldric', gender: 'male', age: 13, state: 'home', heir: true }, { name: 'Odon', gender: 'male', age: 4, state: 'dead', heir: false }],
        }];
        life.lineage.generation = 2;
      },
    });
    const page = await openWith(browser, address, DESKTOP, saved);
    await button(page, /Reprendre cette vie/).click();
    assert.ok(await page.locator('.story').isVisible() && await page.locator('.chronicle').isVisible());
    await openTab(page, 'Famille');
    await button(page, 'Voir ta lignée').click();
    await page.getByText('An 262 à an 313, archiviste, creuseuse de la confrérie. Morte dans un puits.').waitFor();
    await page.waitForTimeout(260);
    await button(page, 'Fermer').click();
    await shot(page, 'desktop-family');
    await openTab(page, 'Vie');
    await finishLife(page);
    if (await button(page, 'Choisir ton héritier').count()) return page;
    await page.getByRole('heading', { name: /^La lignée s.éteint$/ }).waitFor();
    await page.waitForTimeout(300);
    await shot(page, 'desktop-lineage-end');
    await button(page, 'Commencer une nouvelle vie').click();
    await page.getByRole('heading', { name: 'Qui va naître ?' }).waitFor();
    assert.equal(await page.getByText('Famille installée').count(), 0);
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
    for (let i = 0; i < 10; i += 1) await step(page);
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
    const closeCards = async () => {
      await page.waitForTimeout(260);
      while (await page.locator('dialog.card[open]').count()) {
        await page.keyboard.press('1');
        await page.waitForTimeout(260);
      }
    };
    for (let i = 0; i < 20; i += 1) {
      await closeCards();
      await page.keyboard.press(previous.phase === 'actions' ? '2' : '1');
      await closeCards(); // a stage of the Pallor is told before the next year begins
      let life = await savedLife(page);
      if (JSON.stringify(life) === JSON.stringify(previous)) {
        await page.keyboard.press('3'); // the first choice cost too much
        life = await savedLife(page);
      }
      assert.notDeepEqual(life, previous);
      previous = life;
      await assertFits(page);
    }
    await readCards(page);
    assert.ok(await page.locator('.stage').isVisible() && await page.locator('.chronicle').isVisible());
    await openTab(page, 'Menu');
    await shot(page, 'desktop-menu');
    await openTab(page, 'Vie');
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
