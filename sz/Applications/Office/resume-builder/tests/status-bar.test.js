'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const { chromium } = require('playwright');

test('Wizard status omits Markdown line counts while Form retains them', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const url = pathToFileURL(path.join(__dirname, '..', 'index.html'));
    url.searchParams.set('standalone', '1');
    await page.goto(url.href);

    const lines = page.locator('#status-lines');
    const completeness = page.locator('#status-completeness');
    const warnings = page.locator('#status-warnings');
    const assertWizardStatus = async () => {
      assert.equal(await lines.isVisible(), false, 'Wizard must hide the line counter');
      assert.equal(await lines.textContent(), '', 'Wizard must clear the line counter');
      assert.ok(await completeness.isVisible());
      assert.match(await completeness.innerText(), /^Completeness: \d+%$/);
      assert.ok(await warnings.isVisible());
      assert.match(await warnings.innerText(), /^\d+ warnings?$/);
    };

    // Given a newly opened resume in Wizard mode.
    await assertWizardStatus();

    // When the user advances and edits the resume, the preview refreshes.
    await page.locator('#wizard-next').click();
    await page.locator('#wizard-panel input[placeholder="Name"]').fill('Ada Example');
    await assertWizardStatus();

    // When switching to Form mode, the documented Markdown metric returns.
    await page.locator('#btn-form').click();
    assert.ok(await lines.isVisible());
    assert.match(await lines.innerText(), /^Ln \d+$/);
    const previous = await lines.innerText();

    // When switching back with the preview hidden, no stale count remains.
    await page.locator('.menu-item[data-menu="view"]').click();
    await page.locator('#menu-toggle-preview').click();
    await page.locator('#btn-wizard').click();
    await assertWizardStatus();

    // Form mode restores the current count even with the preview hidden.
    await page.locator('#btn-form').click();
    assert.ok(await lines.isVisible());
    assert.equal(await lines.innerText(), previous);

    // Re-enabling the preview in Wizard mode must not resurrect the counter.
    await page.locator('#btn-wizard').click();
    await page.locator('.menu-item[data-menu="view"]').click();
    await page.locator('#menu-toggle-preview').click();
    await assertWizardStatus();
  } finally {
    await browser.close();
  }
});
