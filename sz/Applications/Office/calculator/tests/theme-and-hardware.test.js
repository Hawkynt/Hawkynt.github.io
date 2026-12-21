'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const D = require('../../../Games/e2e/driver');

function parseRgb(str) {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(str || '');
  return m ? [+m[1], +m[2], +m[3]] : null;
}

function luminance([r, g, b]) {
  const f = v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('Calculator hardware LCD, indicators, and >= 4.5:1 light/dark contrast (#250, #251)', { timeout: 90000 }, async () => {
  const { server, url } = await D.serve();
  let browser;
  try {
    browser = await D.launch({ width: 780, height: 700 });
    const { page } = browser;
    await page.viewport(340, 470);
    await page.goto(url + '/sz/Applications/Office/calculator/index.html?standalone=1',
      'document.body.classList.contains("mode-standard") && !!document.querySelector("#button-area button")');

    const click = async selector => {
      const point = await page.eval(sel => {
        const el = document.querySelector(sel);
        if (!el) throw new Error('Missing ' + sel);
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, selector);
      await page.click(point.x, point.y);
    };
    const mode = async (name, w, h) => {
      await page.viewport(w, h);
      await click('.menu-item[data-menu="view"]');
      await click('[data-action="mode-' + name + '"]');
      await page.waitFor('document.body.classList.contains("mode-' + name + '")');
    };
    const key = (action, value) => click('#button-area button[data-action="' + action + '"]' +
      (value === undefined ? '' : '[data-value="' + value + '"]'));

    // 0. Brand bar stays SynthelicZ-native (no third-party TI-82 name, no solar strip)
    assert.equal(await page.eval('document.querySelector(".calc-solar")'), null);
    assert.equal(await page.eval('/ti-?82/i.test(document.body.textContent)'), false);

    // 1. Expression line & memory indicator (#251)
    assert.equal(await page.eval('document.getElementById("ind-mode").textContent'), 'STD');
    assert.equal(await page.eval('document.getElementById("ind-memory").classList.contains("hidden")'), true);

    await key('digit', '1');
    await key('digit', '2');
    await key('operator', '+');
    assert.equal(await page.eval('document.getElementById("display-expr").textContent'), '12 +');
    await key('digit', '3');
    await key('equals');
    assert.equal(await page.eval('document.getElementById("display").textContent'), '15');
    assert.equal(await page.eval('document.getElementById("display-expr").textContent'), '12 + 3 =');

    await key('memory-store');
    assert.equal(await page.eval('document.getElementById("ind-memory").classList.contains("hidden")'), false);
    await key('memory-clear');
    assert.equal(await page.eval('document.getElementById("ind-memory").classList.contains("hidden")'), true);

    // 2. Check all 3 modes in both light and dark themes for >= 4.5:1 WCAG AA contrast & zero clipping
    async function verifyContrastAndLayout(themeName, modeName) {
      const report = await page.eval(() => {
        const vp = { w: window.innerWidth, h: window.innerHeight };
        const lcd = document.getElementById('lcd-frame');
        const disp = document.getElementById('display');
        const expr = document.getElementById('display-expr');
        const buttons = Array.from(document.querySelectorAll('#button-area button, #memory-slots button'));
        const pills = Array.from(document.querySelectorAll('.selector-group:not(.hidden), .angle-pill'))
          .filter(el => el.offsetParent !== null)
          .map(el => {
            const label = el.querySelector('.radio-label');
            return {
              cls: el.className || el.id,
              bg: getComputedStyle(el).backgroundColor,
              fg: getComputedStyle(label || el).color
            };
          });
        return {
          vp,
          overflowY: document.documentElement.scrollHeight > window.innerHeight + 1,
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
          lcdBg: getComputedStyle(lcd).backgroundColor,
          dispFg: getComputedStyle(disp).color,
          dispFontSize: parseFloat(getComputedStyle(disp).fontSize),
          exprFg: getComputedStyle(expr).color,
          pills,
          buttons: buttons.filter(b => b.offsetParent !== null).map(b => {
            const r = b.getBoundingClientRect();
            const cs = getComputedStyle(b);
            return {
              label: b.textContent.trim(),
              cls: b.className,
              action: b.dataset.action || b.dataset.slotAction || (b.dataset.slot ? 'slot' : ''),
              disabled: b.disabled,
              fg: cs.color,
              bg: cs.backgroundColor,
              inView: r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= vp.w + 1 && r.bottom <= vp.h + 1
            };
          })
        };
      });

      assert.equal(report.overflowX, false, `${themeName}/${modeName} horizontal overflow`);
      assert.equal(report.overflowY, false, `${themeName}/${modeName} vertical overflow`);

      const lcdBg = parseRgb(report.lcdBg);
      const dispRatio = contrastRatio(parseRgb(report.dispFg), lcdBg);
      const exprRatio = contrastRatio(parseRgb(report.exprFg), lcdBg);
      assert.ok(dispRatio >= 4.5, `${themeName}/${modeName} LCD display contrast ${dispRatio.toFixed(2)} < 4.5`);
      assert.ok(exprRatio >= 4.5, `${themeName}/${modeName} LCD expr contrast ${exprRatio.toFixed(2)} < 4.5`);
      assert.ok(report.dispFontSize >= 28, `${themeName}/${modeName} display font too small: ${report.dispFontSize}px`);

      for (const p of report.pills) {
        const ratio = contrastRatio(parseRgb(p.fg), parseRgb(p.bg));
        assert.ok(ratio >= 4.5, `${themeName}/${modeName} selector pill "${p.cls}" contrast ${ratio.toFixed(2)} < 4.5 (${p.fg} on ${p.bg})`);
      }

      for (const b of report.buttons) {
        assert.ok(b.inView, `${themeName}/${modeName} button "${b.label}" clipped outside viewport`);
        if (!b.disabled) {
          const ratio = contrastRatio(parseRgb(b.fg), parseRgb(b.bg));
          assert.ok(ratio >= 4.5, `${themeName}/${modeName} button "${b.label}" (${b.cls}) contrast ${ratio.toFixed(2)} < 4.5 (${b.fg} on ${b.bg})`);
        }
      }

      const bgByLabel = new Map(report.buttons.map(b => [b.label, b.bg]));
      if (modeName === 'standard') {
        const distinct = new Set([bgByLabel.get('7'), bgByLabel.get('+'), bgByLabel.get('MS'), bgByLabel.get('C'), bgByLabel.get('='), bgByLabel.get('\u221A')]);
        assert.equal(distinct.size, 6, `${themeName}/standard categories must have distinct tints: ${JSON.stringify([...distinct])}`);
      } else if (modeName === 'scientific') {
        const sciKeypadLabels = report.buttons.filter(b => b.action !== 'slot' && b.action !== 'sto').map(b => b.label);
        assert.equal(new Set(sciKeypadLabels).size, sciKeypadLabels.length, `${themeName}/scientific has duplicate button labels`);
        assert.equal(report.buttons.some(b => b.disabled), false, `${themeName}/scientific should have no dead disabled buttons`);
        const distinct = new Set([bgByLabel.get('7'), bgByLabel.get('+'), bgByLabel.get('MS'), bgByLabel.get('C'), bgByLabel.get('='), bgByLabel.get('sin'), bgByLabel.get('asin'), bgByLabel.get('sinh'), bgByLabel.get('arsinh'), bgByLabel.get('ln'), bgByLabel.get('(')]);
        assert.equal(distinct.size, 11, `${themeName}/scientific categories must have distinct tints: ${JSON.stringify([...distinct])}`);
        assert.equal(bgByLabel.get('sin'), bgByLabel.get('cot'), `${themeName}/scientific sin and cot share trig tint`);
        assert.equal(bgByLabel.get('cos'), bgByLabel.get('sec'), `${themeName}/scientific cos and sec share trig tint`);
        assert.equal(bgByLabel.get('log'), bgByLabel.get('e'), `${themeName}/scientific powers/logs/radix/Euler share category tint`);
      } else if (modeName === 'programmer') {
        const distinct = new Set([bgByLabel.get('7'), bgByLabel.get('+'), bgByLabel.get('CE'), bgByLabel.get('='), bgByLabel.get('A'), bgByLabel.get('AND'), bgByLabel.get('POPCNT')]);
        assert.equal(distinct.size, 7, `${themeName}/programmer categories must have distinct tints: ${JSON.stringify([...distinct])}`);
      }
    }

    for (const [themeName, isDark] of [['light', false], ['dark', true]]) {
      await page.eval(dark => {
        document.documentElement.style.setProperty('--sz-color-button-face', dark ? '#1e1e1e' : '#ece9d8');
        document.body.classList.toggle('calc-dark', dark);
      }, isDark);

      await mode('standard', 340, 470);
      assert.equal(await page.eval('document.body.classList.contains("calc-dark")'), isDark);
      await verifyContrastAndLayout(themeName, 'standard');

      await mode('scientific', 740, 540);
      assert.equal(await page.eval('document.getElementById("ind-angle").textContent'), 'DEG');
      await verifyContrastAndLayout(themeName, 'scientific');

      await mode('programmer', 660, 660);
      // Enable hex digits too so we verify hex-digit button contrast in both themes
      await click('input[name="base"][value="16"]');
      assert.equal(await page.eval('document.getElementById("ind-base").textContent'), 'HEX');
      await verifyContrastAndLayout(themeName, 'programmer');
      await click('input[name="base"][value="10"]');
    }

    assert.deepEqual(page.errors, []);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
