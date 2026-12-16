'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const appUrl = pathToFileURL(resolve(__dirname, '../index.html')).href + '?standalone=1';

async function bounds(locator) {
  const box = await locator.boundingBox();
  assert.ok(box, 'element has a rendered box');
  return box;
}

function contains(outer, inner, label) {
  const tolerance = 1;
  assert.ok(inner.width > 0 && inner.height > 0, label + ' has a usable size');
  assert.ok(inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance,
  label + ' is not clipped: ' + JSON.stringify({ outer, inner }));
}

async function checkGraph(page, stacked) {
  const viewport = { x: 0, y: 0, ...page.viewportSize() };
  const sidebar = await bounds(page.locator('.sidebar'));
  const graph = await bounds(page.locator('#canvasHost'));
  const canvas = await bounds(page.locator('#plotCanvas'));
  const status = await bounds(page.locator('#statusBar'));
  const ribbon = await bounds(page.locator('#ribbonHost'));
  contains(viewport, ribbon, 'ribbon');
  assert.ok(await page.locator('#ribbon-home').evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Home ribbon fits without horizontal overflow');
  contains(viewport, sidebar, 'sidebar');
  contains(viewport, graph, 'graph');
  contains(graph, canvas, 'canvas');
  contains(viewport, status, 'status bar');
  assert.ok(graph.width >= 180 && graph.height >= 120, 'graph has room to plot');
  assert.ok(graph.y + graph.height <= status.y + 1, 'graph does not cover status bar');
  if (stacked)
    assert.ok(sidebar.y + sidebar.height <= graph.y + 1, 'narrow layout stacks the panels');
  else {
    assert.ok(sidebar.x + sidebar.width <= graph.x + 1, 'sidebar is beside the graph');
    assert.ok(Math.abs(sidebar.y - graph.y) <= 1, 'panels start at the same height');
  }
  assert.ok(Math.abs(canvas.width - graph.width) <= 1 &&
    Math.abs(canvas.height - graph.height) <= 1, 'canvas fills the graph');
}

async function checkEditors(page) {
  const sidebar = await bounds(page.locator('.sidebar'));
  const list = await bounds(page.locator('#functionList'));
  const editors = page.locator('.expr-input');
  assert.equal(await editors.count(), 2);
  assert.deepEqual(await editors.evaluateAll(nodes => nodes.map(node => node.value)), ['sin(x)', 'x^2 - 4']);
  for (const editor of await editors.all()) {
    const box = await bounds(editor);
    contains(sidebar, box, 'default expression editor');
    contains(list, box, 'default expression editor in function list');
    contains(await bounds(editor.locator('..')), box, 'expression editor in its wrapper');
  }
  assert.equal(await page.locator('.sidebar').evaluate(node => node.scrollTop), 0);
}

async function checkParameters(page) {
  const editor = page.locator('.expr-input').nth(1);
  await editor.fill('t*x');
  const panel = page.locator('.function-card').nth(1).locator('.family-panel');
  await panel.waitFor({ state: 'visible' });
  assert.equal(await panel.locator('.family-label, .family-header span').textContent(), 'Parameter t');
  await panel.scrollIntoViewIfNeeded();
  const sidebar = await bounds(page.locator('.sidebar'));
  contains(sidebar, await bounds(panel.locator('.family-header')), 'parameter heading');
  for (const input of await panel.locator('input[type=number]').all())
    contains(sidebar, await bounds(input), 'parameter input');
}

test('Function Plotter layout at default and resized window sizes', async t => {
  const browser = await chromium.launch();
  try {
    for (const viewport of [{ width: 700, height: 500 }, { width: 680, height: 450 }]) {
      await t.test('both initial editors and graph fit at ' + viewport.width + 'x' + viewport.height, async () => {
        const page = await browser.newPage({ viewport });
        try {
          await page.goto(appUrl);
          await page.locator('.expr-input').nth(1).waitFor();
          await checkGraph(page, false);
          await checkEditors(page);
          await checkParameters(page);
          await checkGraph(page, false);
        } finally {
          await page.close();
        }
      });
    }

    await t.test('narrow and expanded windows keep the graph and controls reachable', async () => {
      const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
      try {
        await page.goto(appUrl);
        await page.locator('.expr-input').nth(1).waitFor();
        await checkGraph(page, false);
        await checkEditors(page);
        await page.setViewportSize({ width: 420, height: 500 });
        await page.waitForFunction(() => Math.abs(document.getElementById('plotCanvas').getBoundingClientRect().width -
          document.getElementById('canvasHost').getBoundingClientRect().width) <= 1);
        await checkGraph(page, true);
        await checkParameters(page);
        for (let i = 0; i < 6; ++i)
          await page.locator('#btnAddFunction').click();
        const last = page.locator('.expr-input').last();
        await last.scrollIntoViewIfNeeded();
        contains(await bounds(page.locator('.sidebar')), await bounds(last), 'last function editor');
        await checkGraph(page, true);
        await page.setViewportSize({ width: 700, height: 500 });
        await page.waitForFunction(() => Math.abs(document.getElementById('plotCanvas').getBoundingClientRect().width -
          document.getElementById('canvasHost').getBoundingClientRect().width) <= 1);
        await checkGraph(page, false);
        await last.scrollIntoViewIfNeeded();
        contains(await bounds(page.locator('.sidebar')), await bounds(last), 'last function after resize');
      } finally {
        await page.close();
      }
    });
  } finally {
    await browser.close();
  }
});
