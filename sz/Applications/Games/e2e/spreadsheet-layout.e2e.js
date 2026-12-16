'use strict';

/* Given a normal desktop and a fresh spreadsheet, count complete data rows
   within the actual scroll viewport, not the virtual renderer's buffer. */
exports.ns = null;
exports.game = 'spreadsheet-layout';

exports.run = async (t) => {
  const page = t.page;
  await page.viewport(1280, 800);
  try {
    await t.openDesktop();
    await page.waitFor('!!window.SZ?.os?.appLauncher');
    await page.eval('SZ.os.appLauncher.launch("spreadsheet").then(() => true)');
    await page.waitFor('Array.from(document.querySelectorAll("iframe")).some(f => /Office\\/spreadsheet\\//.test(f.src) && f.contentDocument?.querySelector("#grid-body tr[data-row]"))', 15000);
    await t.wait(400);

    const layout = await page.eval(() => {
      const frame = Array.from(document.querySelectorAll('iframe')).find(f => /Office\/spreadsheet\//.test(f.src));
      const doc = frame.contentDocument;
      const frameRect = frame.getBoundingClientRect();
      const grid = doc.getElementById('grid-scroll');
      const rect = grid.getBoundingClientRect();
      const header = doc.getElementById('grid-head').getBoundingClientRect();
      const top = Math.max(rect.top, header.bottom, -frameRect.top);
      const bottom = Math.min(rect.top + grid.clientHeight, frame.clientHeight, innerHeight - frameRect.top);
      const rows = Array.from(doc.querySelectorAll('#grid-body tr[data-row]')).filter(row => {
        const r = row.getBoundingClientRect();
        return r.height > 0 && r.top >= top - 0.5 && r.bottom <= bottom + 0.5;
      });
      const visible = selector => {
        const r = doc.querySelector(selector).getBoundingClientRect();
        return r.height > 0 && r.top >= 0 && r.bottom <= frame.clientHeight + 0.5 &&
          frameRect.top + r.bottom <= innerHeight + 0.5;
      };
      return {
        defaultHeight: SZ.manifest.applications.find(app => app.id === 'spreadsheet').height,
        rows: rows.length,
        firstRow: rows[0]?.dataset.row,
        gridHeight: grid.clientHeight,
        ribbon: visible('.ribbon-panel.active'),
        formula: visible('.formula-bar'),
        status: visible('.bottom-bar'),
      };
    });

    t.check('Spreadsheet requests the specified default window height', layout.defaultHeight === 680, layout);
    t.check('at least 15 complete worksheet rows visible without scrolling', layout.rows >= 15 && layout.firstRow === '0', layout);
    t.check('ribbon, formula bar and sheet/status bar stay visible', layout.ribbon && layout.formula && layout.status, layout);
  } finally {
    await page.send('Emulation.clearDeviceMetricsOverride');
  }
};
