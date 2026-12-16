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

test('Function Plotter shared ribbon UI, Quick Insert, layout, and dark mode (#249)', { timeout: 90000 }, async () => {
  const { server, url } = await D.serve();
  let browser;
  try {
    browser = await D.launch({ width: 700, height: 500 });
    const { page } = browser;

    for (const [w, h] of [[700, 500], [680, 450]]) {
      await page.viewport(w, h);
      await page.goto(url + '/sz/Applications/Office/function-plotter/index.html?standalone=1',
        'document.querySelectorAll(".expr-input").length === 2 && !!document.getElementById("ribbonHost")');

      const geom = await page.eval(() => {
        const ribbon = document.getElementById('ribbonHost').getBoundingClientRect();
        const home = document.getElementById('ribbon-home');
        const sidebar = document.querySelector('.sidebar').getBoundingClientRect();
        const graph = document.getElementById('canvasHost').getBoundingClientRect();
        const editors = [...document.querySelectorAll('.expr-input')].map(el => el.getBoundingClientRect());
        return {
          ribbonOverflow: home.scrollWidth > home.clientWidth + 1,
          ribbonBottom: ribbon.bottom,
          sidebarTop: sidebar.top,
          sidebarBottom: sidebar.bottom,
          graphWidth: graph.width,
          graphHeight: graph.height,
          sidebarScrollTop: document.querySelector('.sidebar').scrollTop,
          largeButtons: document.querySelectorAll('#ribbon-home .rb-btn-lg').length,
          editorsVisible: editors.every(r => r.height > 0 && r.top >= sidebar.top - 1 && r.bottom <= sidebar.bottom + 1)
        };
      });
      assert.equal(geom.ribbonOverflow, false, `Home ribbon overflows at ${w}x${h}`);
      assert.ok(geom.largeButtons >= 4, `Expected large icon ribbon buttons in Home tab, got ${geom.largeButtons}`);
      assert.equal(geom.sidebarScrollTop, 0, `Sidebar scrolled unexpectedly at ${w}x${h}`);
      assert.ok(geom.graphWidth >= 180 && geom.graphHeight >= 120, `Graph too small at ${w}x${h}: ${JSON.stringify(geom)}`);
      assert.equal(geom.editorsVisible, true, `Default editors clipped at ${w}x${h}: ${JSON.stringify(geom)}`);
    }

    // Narrow 420x500 stacked layout keeps Home ribbon free of horizontal overflow
    await page.viewport(420, 500);
    const narrowOverflow = await page.eval(() => {
      const home = document.getElementById('ribbon-home');
      return { scrollWidth: home.scrollWidth, clientWidth: home.clientWidth };
    });
    assert.ok(narrowOverflow.scrollWidth <= narrowOverflow.clientWidth + 1,
      `Home ribbon overflows at 420x500: ${JSON.stringify(narrowOverflow)}`);
    await page.viewport(700, 500);

    // Quick Insert category-tinted chips have >= 4.5:1 contrast in light mode
    const lightChips = await page.eval(() =>
      [...document.querySelectorAll('#ribbon-home [data-insert]')].map(el => ({
        text: el.textContent.trim(),
        fg: getComputedStyle(el).color,
        bg: getComputedStyle(el).backgroundColor
      }))
    );
    for (const chip of lightChips) {
      const ratio = contrastRatio(parseRgb(chip.fg), parseRgb(chip.bg));
      assert.ok(ratio >= 4.5, `Light Quick Insert chip "${chip.text}" contrast ${ratio.toFixed(2)} < 4.5`);
    }

    // Quick Insert inserts into active expression editor at caret
    await page.viewport(700, 500);
    await page.eval(() => {
      const input = document.querySelector('.expr-input');
      input.value = '';
      input.focus();
      input.setSelectionRange(0, 0);
    });
    const sinPt = await page.eval(() => {
      const r = document.querySelector('#ribbon-home [data-insert="sin()"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(sinPt.x, sinPt.y);
    assert.equal(await page.eval('document.querySelector(".expr-input").value'), 'sin()');

    // Dedicated Trig & Hyp and Math tabs expose grouped functions (Trig & Co, Arcus, Hyperbolic, Area Hyp, Logs, Euler & Powers, etc.)
    const switchTab = async tab => {
      const pt = await page.eval(name => {
        const r = document.querySelector(`.ribbon-tab[data-tab="${name}"]`).getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, tab);
      await page.click(pt.x, pt.y);
      assert.equal(await page.eval(`document.getElementById("ribbon-${tab}").classList.contains("active")`), true);
    };

    const verifyActiveTabChips = async label => {
      const chips = await page.eval(() =>
        [...document.querySelectorAll('.ribbon-panel.active [data-insert]')].map(el => ({
          text: el.textContent.trim(),
          fg: getComputedStyle(el).color,
          bg: getComputedStyle(el).backgroundColor
        }))
      );
      assert.ok(chips.length >= 10, `${label}: expected math chips`);
      for (const chip of chips) {
        const ratio = contrastRatio(parseRgb(chip.fg), parseRgb(chip.bg));
        assert.ok(ratio >= 4.5, `${label} chip "${chip.text}" contrast ${ratio.toFixed(2)} < 4.5`);
      }
    };

    await switchTab('trig');
    assert.deepEqual(
      await page.eval('[...document.querySelectorAll("#ribbon-trig .ribbon-group-label")].map(el => el.textContent.trim())'),
      ['Trig & Co', 'Arcus', 'Hyperbolic', 'Area Hyp']
    );
    await verifyActiveTabChips('Light Trig & Hyp');
    const arsinhPt = await page.eval(() => {
      const r = document.querySelector('#ribbon-trig [data-insert="arsinh()"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(arsinhPt.x, arsinhPt.y);
    assert.equal(await page.eval('document.querySelector(".expr-input").value'), 'sin(arsinh())');

    await switchTab('math');
    assert.deepEqual(
      await page.eval('[...document.querySelectorAll("#ribbon-math .ribbon-group-label")].map(el => el.textContent.trim())'),
      ['Logs', 'Euler & Powers', 'Roots & Norm', 'Rounding & Const']
    );
    await verifyActiveTabChips('Light Math');
    const log2Pt = await page.eval(() => {
      const r = document.querySelector('#ribbon-math [data-insert="log2()"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(log2Pt.x, log2Pt.y);
    assert.equal(await page.eval('document.querySelector(".expr-input").value'), 'sin(arsinh(log2()))');

    // View tab & Display toggles (Grid, Dark Mode)
    const viewTabPt = await page.eval(() => {
      const r = document.querySelector('.ribbon-tab[data-tab="view"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(viewTabPt.x, viewTabPt.y);
    assert.equal(await page.eval('document.getElementById("ribbon-view").classList.contains("active")'), true);

    const darkBtnPt = await page.eval(() => {
      const r = document.querySelector('#ribbon-view [data-action="toggle-dark"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(darkBtnPt.x, darkBtnPt.y);
    assert.equal(await page.eval('document.body.classList.contains("dark")'), true);
    assert.equal(await page.eval('document.querySelector("#ribbon-home [data-action=toggle-dark]").getAttribute("aria-pressed")'), 'true');

    // Dark mode ribbon button contrast >= 4.5:1
    const darkColors = await page.eval(() => {
      const panel = document.getElementById('ribbon-view');
      const btn = panel.querySelector('.rb-btn:not(.active)');
      const activeBtn = panel.querySelector('.rb-btn.active');
      return {
        panelBg: getComputedStyle(panel).backgroundColor,
        btnFg: getComputedStyle(btn).color,
        activeBg: getComputedStyle(activeBtn).backgroundColor,
        activeFg: getComputedStyle(activeBtn).color
      };
    });
    assert.ok(contrastRatio(parseRgb(darkColors.btnFg), parseRgb(darkColors.panelBg)) >= 4.5,
      'Dark ribbon button contrast too low: ' + JSON.stringify(darkColors));
    assert.ok(contrastRatio(parseRgb(darkColors.activeFg), parseRgb(darkColors.activeBg)) >= 4.5,
      'Dark ribbon active button contrast too low: ' + JSON.stringify(darkColors));

    // Switch back to Home tab in dark mode and verify Quick Insert chip contrast >= 4.5:1
    const homeTabPt = await page.eval(() => {
      const r = document.querySelector('.ribbon-tab[data-tab="home"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(homeTabPt.x, homeTabPt.y);
    const darkChips = await page.eval(() =>
      [...document.querySelectorAll('#ribbon-home [data-insert]')].map(el => ({
        text: el.textContent.trim(),
        fg: getComputedStyle(el).color,
        bg: getComputedStyle(el).backgroundColor
      }))
    );
    for (const chip of darkChips) {
      const ratio = contrastRatio(parseRgb(chip.fg), parseRgb(chip.bg));
      assert.ok(ratio >= 4.5, `Dark Quick Insert chip "${chip.text}" contrast ${ratio.toFixed(2)} < 4.5`);
    }

    await switchTab('trig');
    await verifyActiveTabChips('Dark Trig & Hyp');
    await switchTab('math');
    await verifyActiveTabChips('Dark Math');

    // Categorized f_x reference popup groups functions cleanly
    const fxPt = await page.eval(() => {
      const r = document.querySelector('.expr-ref-btn').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(fxPt.x, fxPt.y);
    const refGroups = await page.eval('[...document.querySelectorAll(".ref-popup-group")].length');
    assert.equal(refGroups, 7, 'Expected 7 categorized groups in f_x popup');

    // File backstage opens and exposes Shortcuts / About
    const filePt = await page.eval(() => {
      const r = document.getElementById('ribbon-file-btn').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.click(filePt.x, filePt.y);
    assert.equal(await page.eval('document.getElementById("backstage").classList.contains("visible")'), true);

    assert.deepEqual(page.errors, []);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
