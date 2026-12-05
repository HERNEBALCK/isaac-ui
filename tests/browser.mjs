import assert from 'node:assert/strict';
const { chromium } = await import(process.env.ISAAC_PLAYWRIGHT_MODULE || 'playwright');

const base = process.env.ISAAC_TEST_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ channel: process.env.ISAAC_BROWSER_CHANNEL || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await context.grantPermissions(['clipboard-read', 'clipboard-write']);
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {
  if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
});
try {
  await page.goto(base);
  await page.locator('.home-art .iu-sprite').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => document.fonts.check('16px "Fusion Pixel"', '以撒')));
  const github = 'https://github.com/HERNEBALCK/isaac-ui';
  const sourceArchive = github + '/releases/download/v0.1.0/isaac-ui-0.1.0-source.zip';
  assert.deepEqual(await page.getByRole('link', { name: 'GitHub', exact: true }).evaluateAll(links => links.map(link => link.href)),
    [github, github]);
  assert.equal(await page.getByRole('link', { name: '下载 UI 源码包', exact: true }).getAttribute('href'), sourceArchive);
  await page.locator('.actions a[href="#install"]').click();
  assert.match(await page.locator('#install-view').innerText(), /ISAAC_GAME_DIR/);
  assert.equal(await page.getByRole('link', { name: '下载 UI 源码包', exact: true }).getAttribute('href'), sourceArchive);
  await page.locator('#install-view a[href="#collectibles"]').click();
  await page.locator('.tile').first().waitFor();
  assert.equal(await page.locator('#category-nav a').count(), 22);
  assert.deepEqual(await page.locator('#category-nav .nav-group:first-child > a').allTextContents(),
    ['按钮', '开关', '纸片', '边框', '弹窗', '字体', '颜色']);
  assert.deepEqual(await page.locator('#category-nav .nav-group > h2').allTextContents(), ['通用', '原版组件']);
  for (const [hash, name] of [['banners', '横幅'], ['paper', '背景'], ['difficulty', '难度']]) {
    assert.equal(await page.locator(`#category-nav a[href="#${hash}"]`).innerText(), name);
  }
  assert.equal(await page.locator('.tile').count(), 48);
  const galleryImages = await page.locator('.tile .iu-sprite').evaluateAll(async sprites => {
    return Promise.all(sprites.map(async sprite => {
      const url = sprite.style.backgroundImage.slice(5, -2);
      const image = new Image();
      image.src = url;
      await image.decode();
      return image.naturalWidth > 0;
    }));
  });
  assert.equal(galleryImages.filter(Boolean).length, 48);
  await page.getByRole('button', { name: '下一批' }).click();
  assert.match(await page.locator('.pager').innerText(), /2 \/ 16/);
  const query = page.getByRole('searchbox');
  await query.fill('悲伤洋葱');
  assert.equal(await page.locator('.tile').count(), 1);
  await query.fill('1');
  assert.equal(await page.locator('.tile').count(), 1);

  const links = await page.locator('#category-nav a').evaluateAll(nodes => nodes.map(node => node.hash));
  const samples = [];
  for (const hash of links) {
    await page.locator('#category-nav a[href="' + hash + '"]').click();
    await page.locator('#category-nav a[href="' + hash + '"][aria-current]').waitFor({ state: 'attached' });
    assert.ok(await page.locator('#category-body :is(.iu-sprite, .iu-color-swatch)').count(), hash);
    assert.equal(await page.locator('#category-body .iu-missing').count(), 0, hash);
    const sample = await page.locator('#example').innerText();
    assert.ok(sample.includes('catalog, "' + hash.slice(1) + '"'), hash);
    const isCommon = await page.locator('.nav-group:first-child > a[href="' + hash + '"]').count();
    if (isCommon) {
      await page.locator('#style-example > summary').click();
      assert.match(await page.locator('#style-code').innerText(), /\.iu-[\w-]+[^{}]*\{/, hash);
    } else {
      assert.ok(await page.locator('#style-example').isHidden(), hash);
    }
    samples.push(sample);
  }
  const go = async hash => {
    await page.evaluate(hash => { location.hash = hash; }, hash);
    await page.locator('#category-nav a[href="' + hash + '"][aria-current]').waitFor({ state: 'attached' });
  };
  const catalog = await (await context.request.get(base + '/catalog.json')).json();
  await go('#buttons');
  const gold = page.getByRole('button', { name: '金钥匙', exact: true });
  await page.evaluate(() => document.addEventListener('isaac-change', event => { window.lastChange = event.detail; }));
  await gold.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.lastChange), 'gold-key');
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => window.lastChange), 'gold-key');

  await go('#button');
  await page.locator('#style-example > summary').click();
  await page.getByRole('button', { name: '复制 CSS' }).click();
  const cssClipboard = await page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n'));
  assert.equal(cssClipboard, await page.locator('#style-code').innerText());
  const confirmButton = page.getByRole('button', { name: '确认', exact: true });
  assert.ok(await page.getByRole('button', { name: '暂不可用' }).isDisabled());
  for (const button of [confirmButton, page.getByRole('button', { name: '暂不可用' })]) {
    const [horizontal, vertical] = await button.evaluate(element => {
      const art = element.querySelector('.iu-surface-art').getBoundingClientRect();
      const text = element.querySelector('.iu-menu-button-text').getBoundingClientRect();
      return [text.left + text.width / 2 - art.left - art.width / 2, text.top + text.height / 2 - art.top - art.height * .39];
    });
    assert.ok(Math.abs(horizontal) < 1 && Math.abs(vertical) < 1, 'Button text is centered over the visible paper');
  }
  await confirmButton.evaluate(button => button.addEventListener('click', () => { window.activatedButton = true; }));
  await confirmButton.focus();
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => window.activatedButton), true);
  assert.equal(await page.locator('.component-status').innerText(), '已确认');
  await go('#dialog');
  const trigger = page.getByRole('button', { name: '打开对话框' });
  assert.equal(await trigger.locator('.iu-surface-art').count(), 0);
  const modal = page.getByRole('dialog', { name: '重新开始？' });
  await trigger.click();
  await modal.waitFor();
  const popupImage = await modal.locator('.iu-surface-art').evaluate(async sprite => {
    const image = new Image();
    image.src = sprite.style.backgroundImage.slice(5, -2);
    await image.decode();
    return new URL(image.src).pathname;
  });
  assert.equal(popupImage, '/game/' + catalog.popup.file + '.png');
  assert.ok(await modal.getByRole('button', { name: '取消' }).evaluate(button => document.activeElement === button));
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => window.lastChange === 'cancel');
  assert.ok(await trigger.evaluate(button => document.activeElement === button));
  await trigger.click();
  await modal.getByRole('button', { name: '确认' }).click();
  await page.waitForFunction(() => window.lastChange === 'confirm');

  await go('#card');
  const cardArt = await page.locator('.iu-card .iu-surface-art').evaluate(sprite => sprite.style.backgroundImage);
  await page.getByRole('button', { name: '标签页', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: '标签页', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[role="tabpanel"]:visible .iu-surface-art').evaluate(sprite => sprite.style.backgroundImage), cardArt);
  samples.push(await page.locator('#example').innerText());
  const tabs = page.getByRole('tablist');
  await tabs.getByRole('tab', { name: '道具' }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tabs.getByRole('tab', { name: '饰品' }).getAttribute('aria-selected'), 'true');
  assert.match(await page.getByRole('tabpanel').innerText(), /吞下的硬币/);
  assert.equal(await page.evaluate(() => window.lastChange), 'trinkets');
  await page.keyboard.press('Home');
  assert.match(await page.getByRole('tabpanel').innerText(), /悲伤洋葱/);
  await page.getByRole('button', { name: '卡片', exact: true }).click();
  assert.equal(await page.getByRole('tablist').count(), 0);

  await go('#border');
  assert.equal(await page.locator('.iu-inventory-border .iu-border-corner').count(), 4);
  await go('#font');
  const fontInput = page.getByRole('textbox', { name: '试写英文' });
  await fontInput.fill('A Z9!');
  const fontGlyphs = page.getByRole('img', { name: 'A Z9!', exact: true });
  assert.equal(await fontGlyphs.locator('.iu-sprite').count(), 4);
  const fontAtlas = await fontGlyphs.locator('.iu-sprite').first().evaluate(sprite => sprite.style.maskImage);
  assert.ok(fontAtlas.includes('/game/' + catalog.challengeFont.chars.A.frame.file + '.png'));
  assert.match(await page.locator('#example').innerText(), /"text": "A Z9!"/);
  await fontInput.fill('</script>');
  assert.ok((await page.locator('#example').innerText()).includes('\\u003c/script>'));
  await fontInput.fill('中文');
  assert.equal(await page.locator('.iu-font-glyphs').innerText(), '中文');
  assert.equal(await page.locator('.iu-font-glyphs .iu-sprite').count(), 0);
  await fontInput.fill('Dark Conception');
  await go('#colors');
  assert.equal(await page.locator('.iu-color-swatch').count(), catalog.palette.length);
  await page.locator('#style-example > summary').click();
  for (const color of catalog.palette) {
    assert.ok((await page.locator('#style-code').innerText()).includes('--isaac-' + color.id + ': ' + color.hex));
  }

  await go('#switch');
  const mapSwitch = page.getByRole('switch', { name: '显示地图' });
  assert.equal(await mapSwitch.getAttribute('aria-checked'), 'true');
  const indicatorPosition = () => mapSwitch.locator('.iu-sprite').evaluate(sprite => sprite.style.backgroundPositionY);
  const filterFrames = catalog.options.find(option => option.id === 'Filter').states;
  assert.equal(await indicatorPosition(), -2 * filterFrames[0].rect[1] + 'px');
  await mapSwitch.focus();
  await page.keyboard.press('Space');
  assert.equal(await mapSwitch.getAttribute('aria-checked'), 'false');
  assert.equal(await page.evaluate(() => window.lastChange), false);
  assert.equal(await indicatorPosition(), -2 * filterFrames[1].rect[1] + 'px');

  await go('#difficulty');
  const hard = page.getByRole('radio', { name: '困难', exact: true });
  await hard.focus();
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.getByRole('radio', { name: '贪婪', exact: true }).isChecked());
  await page.getByRole('radio', { name: '困难贪婪' }).locator('..').click();
  assert.ok(await page.getByRole('radio', { name: '困难贪婪' }).isChecked());

  await go('#portraits');
  await page.getByRole('button', { name: '堕化人物', exact: true }).click();
  assert.equal(await page.locator('.tile').count(), 17);
  assert.match(await page.locator('.tile').first().innerText(), /21/);
  await go('#stats');
  assert.ok(await page.getByRole('img', { name: '1.36', exact: true }).count());
  assert.ok(await page.getByRole('img', { name: '5.25', exact: true }).count());
  await go('#completion');
  const scrollbar = 'rgb(49, 38, 40) rgb(215, 200, 177)';
  assert.equal(await page.locator('#category-nav').evaluate(nav => getComputedStyle(nav).scrollbarColor), scrollbar);
  const markSelect = page.getByRole('combobox', { name: '通关目标' });
  const stateSelect = page.getByRole('combobox', { name: '通关状态' });
  assert.equal(await page.locator('select').count(), 2);
  for (const select of [markSelect, stateSelect]) {
    const paper = await select.locator('..').locator('.iu-surface-art').evaluate(art => art.style.backgroundImage);
    assert.match(paper, new RegExp('/game/' + catalog.banners.button.file + '\\.png'));
    const offset = await select.evaluate(element => {
      const style = getComputedStyle(element);
      return (parseFloat(style.paddingBlockStart) - parseFloat(style.paddingBlockEnd)) / 2;
    });
    assert.equal(offset, -5);
    if (await select.evaluate(() => CSS.supports('appearance: base-select'))) {
      await select.click();
      assert.ok(await select.evaluate(element => element.matches(':open')));
      const picker = await select.evaluate(element => {
        const style = getComputedStyle(element, '::picker(select)');
        return { appearance: style.appearance, color: style.backgroundColor, scrollbar: style.scrollbarColor };
      });
      assert.deepEqual(picker, { appearance: 'base-select', color: 'rgb(242, 232, 220)', scrollbar });
      await page.keyboard.press('Escape');
      assert.ok(await select.evaluate(element => !element.matches(':open') && document.activeElement === element));
    }
  }
  await markSelect.selectOption('Heart');
  await stateSelect.selectOption('none');
  assert.equal(await page.locator('.iu-layers > .iu-sprite').count(), 3);
  await stateSelect.selectOption('hard');
  assert.equal(await page.locator('.iu-layers > .iu-sprite').count(), 4);
  await go('#options');
  const filterOption = page.getByRole('button', { name: '滤镜 1', exact: true });
  const isRotated = option => option.locator('.iu-option-state .iu-sprite').evaluate(sprite => {
    const matrix = new DOMMatrix(getComputedStyle(sprite).transform);
    return matrix.b === 1 && matrix.c === -1;
  });
  assert.ok(await isRotated(filterOption));
  await filterOption.click();
  assert.ok(await isRotated(page.getByRole('button', { name: '滤镜 0', exact: true })));
  await page.getByRole('button', { name: '音乐 6', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await page.getByRole('button', { name: '音乐 7', exact: true }).count());
  await go('#pickups');
  await page.getByRole('button', { name: '口袋物品' }).click();
  await page.getByRole('searchbox').fill('pill:2049');
  assert.equal(await page.locator('.tile').count(), 1);
  await go('#collectibles');
  await page.getByRole('button', { name: '复制 HTML' }).click();
  assert.equal(await page.evaluate(async () => (await navigator.clipboard.readText()).replace(/\r\n/g, '\n')), samples[links.indexOf('#collectibles')]);

  const snippet = await context.newPage();
  snippet.on('pageerror', error => errors.push(error.message));
  let html;
  await snippet.route('**/__example-test?component=*', route => route.fulfill({ contentType: 'text/html', body: html }));
  for (const [index, sample] of samples.entries()) {
    html = sample;
    await snippet.goto(base + '/__example-test?component=' + index);
    if (links[index] === '#dialog') {
      await snippet.getByRole('button', { name: '打开对话框' }).click();
    }
    await snippet.locator('#preview :is(.iu-sprite, .iu-color-swatch):visible').first().waitFor({ timeout: 8000 }).catch(error => {
      throw new Error('Example failed for ' + (links[index] ?? '#tabs'), { cause: error });
    });
  }
  await snippet.close();

  await page.setViewportSize({ width: 320, height: 760 });
  for (const hash of ['#home', '#install', ...links]) {
    await page.goto(base + '/' + hash);
    if (links.includes(hash)) {
      await page.locator('#category-nav a[href="' + hash + '"][aria-current]').waitFor({ state: 'attached' });
      await page.locator('#category-body :is(.iu-sprite, .iu-color-swatch)').first().waitFor({ state: 'attached' });
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), hash + ' overflows');
  }
  await go('#font');
  await fontInput.fill('Black and White, Gluttony, and Dark Conception');
  assert.ok(await page.locator('.iu-font-line').evaluate(line => line.scrollWidth > line.clientWidth));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.sidebar-toggle').click();
  await page.locator('#category-nav a[href="#paper"]').click();
  await page.waitForURL('**/#paper');
  await page.locator('#category-nav a[href="#paper"][aria-current]').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#category-title').innerText(), '背景');
  assert.equal(await page.locator('.sidebar-toggle').getAttribute('aria-expanded'), 'false');
  await go('#dialog');
  await trigger.click();
  assert.ok(await modal.evaluate(element => element.getBoundingClientRect().width <= innerWidth));
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('22 previews and 23 HTML examples passed, including the challenge font, fallback text, and 320px layout.');
} finally {
  await browser.close();
}
