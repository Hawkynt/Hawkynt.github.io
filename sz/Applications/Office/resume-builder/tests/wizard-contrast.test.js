'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { join } = require('node:path');
const { chromium } = require('playwright');

// WCAG 2.2 relative luminance and contrast ratio for opaque sRGB colors.
function luminance(color) {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
  assert.ok(match, 'Expected opaque sRGB color: ' + color);
  const [r, g, b] = match.slice(1).map(value => {
    const channel = Number(value) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function assertReadable(locator) {
  const style = await locator.evaluate(element => {
    const css = getComputedStyle(element);
    let background = css.backgroundColor;
    for (let parent = element.parentElement; background === 'rgba(0, 0, 0, 0)' && parent; parent = parent.parentElement)
      background = getComputedStyle(parent).backgroundColor;
    return { foreground: css.color, background, image: css.backgroundImage, borderImage: css.borderImageSource };
  });
  assert.equal(style.image, 'none', 'Text background must not be obscured by a background image');
  assert.equal(style.borderImage, 'none', 'Text background must not be obscured by a filled border image');
  const ratio = contrast(style.foreground, style.background);
  assert.ok(ratio >= 4.5, 'Text contrast must be at least 4.5:1; got ' + ratio.toFixed(2));
}

test('given Wizard mode, the active toggle and step counter meet AA contrast under a skinned button', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    // Host the real app in a same-origin frame so the bootstrap receives theme
    // changes through the same message as it does on the desktop.
    await page.route('http://resume.test/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/host')
        return route.fulfill({ contentType: 'text/html', body: '<iframe style="width: 880px; height: 580px" src="/Applications/Office/resume-builder/index.html"></iframe>' });
      try {
        await route.fulfill({ path: join(__dirname, '../../../..', decodeURIComponent(path.slice(1))) });
      } catch (_) {
        await route.abort();
      }
    });
    await page.goto('http://resume.test/host');
    const app = page.frameLocator('iframe');
    const wizard = app.locator('#btn-wizard');
    const form = app.locator('#btn-form');
    const step = app.locator('.wizard-step-label');
    await step.waitFor({ state: 'visible' });

    async function applyTheme(css) {
      await page.evaluate(css => {
        document.querySelector('iframe').contentWindow.postMessage({ type: 'sz:themeCSS', css }, location.origin);
      }, css);
      await page.waitForFunction(css => document.querySelector('iframe').contentDocument.getElementById('sz-theme')?.textContent === css, css);
    }

    // LUNAX default palette, with a synthetic opaque button image reproducing
    // the theme engine's filled nine-slice layer (including hover/press).
    const defaultTheme = `
      :root {
        --sz-color-highlight: rgb(49, 106, 197);
        --sz-color-highlight-text: rgb(255, 255, 255);
        --sz-color-button-face: rgb(238, 237, 227);
        --sz-color-button-text: rgb(0, 0, 0);
        --sz-color-gray-text: rgb(202, 198, 175);
      }
      :where(button) { border: 2px solid; color: var(--sz-color-button-text); }
      :where(button), :where(button:hover), :where(button:active) {
        border-image: linear-gradient(#eee, #eee) 1 fill stretch;
      }
    `;
    await applyTheme(defaultTheme);

    assert.match(await step.textContent(), /^Step 1 of \d+$/);
    await assertReadable(step);
    assert.ok(await wizard.evaluate(element => element.classList.contains('active')));
    await assertReadable(wizard);
    await wizard.hover();
    await assertReadable(wizard);
    await page.mouse.down();
    try { await assertReadable(wizard); }
    finally { await page.mouse.up(); }

    await form.click();
    assert.ok(await form.evaluate(element => element.classList.contains('active')));
    await assertReadable(form);
    assert.notEqual(await wizard.evaluate(element => getComputedStyle(element).borderImageSource), 'none');
    assert.equal(await step.isVisible(), false);

    await wizard.click();
    await app.locator('#wizard-next').click();
    assert.match(await step.textContent(), /^Step 2 of \d+$/);
    await assertReadable(wizard);
    await assertReadable(step);

    // LUNAX olive has white text on a light highlight (below AA).
    // Also model a low-contrast button text/face pair from a custom skin.
    await applyTheme(defaultTheme
      .replace('rgb(49, 106, 197)', 'rgb(147, 160, 112)')
      .replace('--sz-color-button-text: rgb(0, 0, 0)', '--sz-color-button-text: rgb(202, 198, 175)'));
    await assertReadable(wizard);
    await assertReadable(step);
    assert.equal(await wizard.evaluate(element => getComputedStyle(element).color), 'rgb(0, 0, 0)');

    // Switching back must restore the theme's preferred accessible colors.
    await applyTheme(defaultTheme);
    await assertReadable(wizard);
    await assertReadable(step);
    assert.equal(await wizard.evaluate(element => getComputedStyle(element).color), 'rgb(255, 255, 255)');
  } finally {
    await browser.close();
  }
});
