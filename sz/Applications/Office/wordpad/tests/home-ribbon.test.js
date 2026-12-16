'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const url = pathToFileURL(resolve(__dirname, '../index.html')).href + '?standalone=1';
const names = ['Clipboard', 'Font', 'Paragraph', 'Styles', 'Editing'];

async function assertGroupsFit(page) {
  const groups = await page.locator('#ribbon-home').evaluate(panel => {
    const bounds = panel.getBoundingClientRect();
    return [...panel.querySelectorAll('.ribbon-group')].map(group => {
      const label = group.querySelector('.ribbon-group-label').textContent.trim();
      const rect = group.getBoundingClientRect();
      return { label, fits: rect.width > 0 && rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 };
    });
  });
  assert.deepEqual(groups.map(group => group.label), names);
  assert.ok(groups.every(group => group.fits), JSON.stringify(groups));
  assert.ok(await page.locator('#ribbon-home').evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1));
}

test('Home ribbon fits, collapses and restores its original commands on resize', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 694, height: 494 } });
    await page.goto(url);
    await page.locator('#styles-gallery .style-tile').first().waitFor({ state: 'attached' });
    const panel = page.locator('#ribbon-home');
    const collapsed = panel.locator('button[aria-expanded]:visible');

    await assertGroupsFit(page);
    const defaultCount = await collapsed.count();
    assert.ok(defaultCount > 0 && defaultCount < names.length, 'default width uses a mixture of expanded and compact groups');

    await page.setViewportSize({ width: 400, height: 494 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok(await collapsed.count() >= defaultCount, 'shrinking must not reduce the number of compact groups');
    await assertGroupsFit(page);

    const styles = panel.getByRole('button', { name: 'Styles', exact: true });
    await styles.click();
    assert.equal(await styles.getAttribute('aria-expanded'), 'true');
    const gallery = panel.locator('#styles-gallery');
    assert.ok(await gallery.isVisible());
    const lastStyle = gallery.locator('.style-tile').last();
    await lastStyle.scrollIntoViewIfNeeded();
    assert.ok(await lastStyle.evaluate(tile => {
      const rect = tile.getBoundingClientRect();
      const gallery = tile.parentElement.getBoundingClientRect();
      return rect.left >= gallery.left - 1 && rect.right <= gallery.right + 1 && rect.top >= gallery.top - 1 && rect.bottom <= gallery.bottom + 1;
    }));
    await page.keyboard.press('Escape');
    assert.equal(await styles.getAttribute('aria-expanded'), 'false');

    await page.setViewportSize({ width: 260, height: 600 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await collapsed.count(), names.length, 'all groups collapse at a very narrow width');
    await assertGroupsFit(page);
    const editing = panel.getByRole('button', { name: 'Editing', exact: true });
    await editing.click();
    assert.equal(await editing.getAttribute('aria-expanded'), 'true');
    await panel.locator('[data-action="find"]').click();
    assert.ok(await page.locator('#find-panel').isVisible());

    await page.setViewportSize({ width: 2000, height: 600 });
    await page.waitForFunction(() => [...document.querySelectorAll('#ribbon-home button[aria-expanded]')].every(button => !button.getClientRects().length));
    await assertGroupsFit(page);
    assert.equal(await collapsed.count(), 0);
    for (const group of await panel.locator('.ribbon-group-content').all())
      assert.ok(await group.isVisible());

    await page.locator('.ribbon-tab[data-tab="home"]').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'paste');
  } finally {
    await browser.close();
  }
});
