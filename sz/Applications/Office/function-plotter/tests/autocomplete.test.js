'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const appUrl = pathToFileURL(path.resolve(__dirname, '../index.html')).href + '?standalone=1';

async function withPlotter(width, run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height: 600 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(appUrl);
    await page.locator('.expr-input').first().waitFor();
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

async function assertAnchored(page, input) {
  const popup = page.locator('#autocomplete');
  await popup.waitFor({ state: 'visible' });
  const anchor = await input.boundingBox();
  const box = await popup.boundingBox();
  assert.ok(Math.abs(box.x - anchor.x - 4) <= 1, 'popup left follows expression input');
  assert.ok(Math.abs(box.y - anchor.y - anchor.height - 2) <= 1, 'popup opens just below expression input');
  assert.ok(await popup.locator('[data-item="exp"]').evaluate(item => {
    const rect = item.getBoundingClientRect();
    return item.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  }), 'suggestion is above surrounding panels and clickable');
  assert.equal(await popup.evaluate(el => !!el.closest('.canvas-host')), false,
    'expression suggestions are independent of the graph container');
}

for (const width of [800, 1100]) {
  test('autocomplete follows the active expression at width ' + width, async () => {
    await withPlotter(width, async page => {
      const first = page.locator('.expr-input').first();
      await first.fill('e');
      await assertAnchored(page, first);
      await first.press('Escape');
      assert.equal(await page.locator('#autocomplete').isVisible(), false);

      const second = page.locator('.expr-input').nth(1);
      await second.fill('e');
      await assertAnchored(page, second);
      await page.locator('#autocomplete [data-item="exp"]').click();
      assert.equal(await second.inputValue(), 'exp()');
      assert.equal(await page.locator('#autocomplete').isVisible(), false);

      await first.fill('ex');
      await assertAnchored(page, first);
      await first.press('Enter');
      assert.equal(await first.inputValue(), 'exp()');
      assert.equal(await page.locator('#autocomplete').isVisible(), false);
    });
  });
}

test('autocomplete is dismissed when its anchor moves or another control is clicked', async () => {
  await withPlotter(800, async page => {
    const first = page.locator('.expr-input').first();
    const popup = page.locator('#autocomplete');
    await first.fill('e');
    await assertAnchored(page, first);
    await page.setViewportSize({ width: 1100, height: 600 });
    await popup.waitFor({ state: 'hidden' });

    await first.fill('ex');
    await assertAnchored(page, first);
    await page.locator('.function-list').evaluate(el => {
      el.dispatchEvent(new Event('scroll'));
    });
    await popup.waitFor({ state: 'hidden' });

    await first.fill('e');
    await assertAnchored(page, first);
    await page.locator('#btnAddFunction').click();
    await popup.waitFor({ state: 'hidden' });
  });
});
