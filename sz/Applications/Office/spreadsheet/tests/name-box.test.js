'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

// Run from the repository root after installing sz's development dependencies
// and Playwright's Chromium: node --test sz/Applications/Office/spreadsheet/tests/name-box.test.js
const appUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href + '?standalone=1';

async function withSheet(run) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(appUrl);
    await page.locator('#grid-scroll[tabindex="0"]').waitFor();
    await run(page, page.locator('#cell-ref'));
  } finally {
    await browser.close();
  }
}

async function assertActive(page, col, row) {
  const active = page.locator('#grid-scroll td.selected[data-col]');
  assert.equal(await active.count(), 1);
  assert.equal(await active.getAttribute('data-col'), String(col));
  assert.equal(await active.locator('..').getAttribute('data-row'), String(row));
}

test('Given a name box containing E5, when Enter is pressed, then E5 is selected exactly once', async () => {
  await withSheet(async (page, nameBox) => {
    await nameBox.fill('E5');
    await nameBox.press('Enter');
    assert.equal(await nameBox.inputValue(), 'E5');
    await assertActive(page, 4, 4);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'grid-scroll');

    // A subsequent Enter in the grid still moves down normally.
    await page.keyboard.press('Enter');
    assert.equal(await nameBox.inputValue(), 'E6');
    await assertActive(page, 4, 5);
  });
});

test('Given a focused name box, when an address is typed, then only the name box is edited', async () => {
  await withSheet(async (page, nameBox) => {
    await nameBox.click();
    await nameBox.press('Control+a');
    await nameBox.pressSequentially('C3');
    assert.equal(await nameBox.inputValue(), 'C3');
    assert.equal(await page.locator('.cell-editor').count(), 0);
    await assertActive(page, 0, 0);

    await nameBox.press('Enter');
    await assertActive(page, 2, 2);
    assert.equal(await page.locator('#formula-input').inputValue(), '');
  });
});

test('Given a range in the name box, when Enter is pressed, then the range is retained', async () => {
  await withSheet(async (page, nameBox) => {
    await nameBox.fill('B2:C3');
    await nameBox.press('Enter');
    await assertActive(page, 1, 1);
    assert.equal(await page.locator('#grid-scroll td.in-range[data-col]').count(), 3);
    assert.equal(await page.locator('#grid-scroll tr[data-row="2"] td[data-col="2"].in-range').count(), 1);
  });
});
