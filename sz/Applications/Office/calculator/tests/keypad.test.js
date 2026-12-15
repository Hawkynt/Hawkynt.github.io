'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const D = require('../../../Games/e2e/driver');

test('Programmer keypad has no dead buttons and keeps its working keys aligned', { timeout: 90000 }, async () => {
  const { server, url } = await D.serve();
  let browser;
  try {
    browser = await D.launch({ width: 800, height: 700 });
    const { page } = browser;
    await page.viewport(550, 540);
    await page.goto(url + '/sz/Applications/Office/calculator/index.html?standalone=1',
      'document.body.classList.contains("mode-standard") && !!document.querySelector("#button-area button")');

    const click = async selector => {
      const point = await page.eval(selector => {
        const el = document.querySelector(selector);
        if (!el) throw new Error('Missing ' + selector);
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, selector);
      await page.click(point.x, point.y);
    };
    const mode = async name => {
      await click('.menu-item[data-menu="view"]');
      await click('[data-action="mode-' + name + '"]');
      await page.waitFor('document.body.classList.contains("mode-' + name + '")');
    };
    const key = (action, value) => click('#button-area button[data-action="' + action + '"]' +
      (value === undefined ? '' : '[data-value="' + value + '"]'));
    const readDisplay = () => page.eval('document.getElementById("display").textContent');

    // Given Programmer mode, all button elements have a label and an action.
    const checkKeypad = async () => {
      const layout = await page.eval(() => {
        const area = document.getElementById('button-area');
        const buttons = Array.from(area.querySelectorAll('button'));
        const box = selector => {
          const r = area.querySelector(selector).getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width };
        };
        return {
          count: buttons.length,
          dead: buttons.filter(b => !b.textContent.trim() || !b.dataset.action ||
            b.dataset.action === 'none').map(b => b.outerHTML),
          spacers: Array.from(area.children).filter(el => el.tagName !== 'BUTTON').map(el => ({
            hidden: el.getAttribute('aria-hidden') === 'true',
            invisible: getComputedStyle(el).visibility === 'hidden',
            focusable: el.tabIndex >= 0
          })),
          a: box('[data-value="A"]'),
          seven: box('[data-value="7"]'),
          four: box('[data-value="4"]'),
          one: box('[data-value="1"]'),
          zero: box('[data-value="0"]'),
          decimal: box('[data-action="decimal"]'),
          nine: box('[data-value="9"]')
        };
      });
      assert.deepEqual(layout.dead, [], 'unused slots must not be buttons');
      assert.equal(layout.count, 38, 'all existing real controls are retained');
      assert.equal(layout.spacers.length, 17);
      assert.ok(layout.spacers.every(s => s.hidden && s.invisible && !s.focusable));
      for (const digit of [layout.seven, layout.four, layout.one, layout.zero])
        assert.equal(digit.x, layout.a.x, 'digit columns stay aligned');
      assert.ok(layout.seven.y < layout.four.y && layout.four.y < layout.one.y && layout.one.y < layout.zero.y);
      assert.equal(layout.decimal.x, layout.nine.x);
      assert.ok(layout.zero.width > layout.one.width * 2, 'zero spans two columns and the grid gap');
    };

    await mode('programmer');
    await checkKeypad();

    // When the base changes, only its valid digits are enabled; disabled keys keep their labels.
    for (const [base, digits] of [[16, '0123456789ABCDEF'], [8, '01234567'], [2, '01'], [10, '0123456789']]) {
      await click('input[name="base"][value="' + base + '"]');
      const states = await page.eval(() => Array.from(document.querySelectorAll('#button-area button')).map(b => ({
        action: b.dataset.action, value: b.dataset.value || '', label: b.textContent.trim(),
        disabled: b.disabled, visible: getComputedStyle(b).visibility === 'visible' && b.getBoundingClientRect().width > 0
      })));
      const keys = states.filter(b => b.action === 'digit');
      assert.equal(keys.length, 16);
      for (const b of keys) {
        assert.equal(b.disabled, !digits.includes(b.value), 'base ' + base + ', digit ' + b.value);
        assert.equal(b.label, b.value);
        assert.ok(b.visible);
      }
      for (const action of ['decimal', 'percent']) {
        const b = states.find(b => b.action === action);
        assert.ok(b && b.disabled && b.label && b.visible);
      }
      for (const b of states.filter(b => !['digit', 'decimal', 'percent'].includes(b.action)))
        assert.ok(!b.disabled && b.visible && b.label);
    }

    // Enabled keys still perform their actions.
    await key('clear');
    await key('digit', '6');
    await key('bitwise-binary', 'AND');
    await key('digit', '3');
    await key('equals');
    assert.equal(await readDisplay(), '2');

    await mode('scientific');
    await mode('standard');
    await mode('programmer');
    await checkKeypad();
    await key('clear');
    await key('digit', '7');
    await key('operator', '+');
    await key('digit', '2');
    await key('equals');
    assert.equal(await readDisplay(), '9');
    assert.deepEqual(page.errors, []);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
