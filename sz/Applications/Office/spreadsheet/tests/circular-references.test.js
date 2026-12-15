'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function workbook() {
  const sheets = ['Sheet1', 'Sheet2'].map(name => ({ name, cellData: {}, namedRanges: {} }));
  let active = 0;
  const colIndex = name => [...name].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const colName = col => String.fromCharCode(65 + col);
  const cellKey = (col, row) => colName(col) + (row + 1);
  const parseKey = key => {
    const m = key.match(/^\$?([A-Z]+)\$?(\d+)$/);
    return m ? { col: colIndex(m[1]), row: Number(m[2]) - 1 } : null;
  };
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../formula-engine.js'), 'utf8'), { window });
  const engine = window.SpreadsheetApp.FormulaEngine;
  engine.init({
    S: () => sheets[active], cellKey, parseKey, colName, colIndex,
    getCellRaw: (c, r) => sheets[active].cellData[cellKey(c, r)]?.raw ?? '',
    getCellValue: (c, r) => sheets[active].cellData[cellKey(c, r)]?.value ?? '',
    getSheets: () => sheets, getActiveSheetIdx: () => active, setActiveSheetIdx: n => { active = n; },
  });
  function set(key, raw, sheet = 0) {
    active = sheet;
    const result = typeof raw === 'string' && raw.startsWith('=')
      ? engine.evaluateFormula(raw.slice(1), key)
      : { value: raw, error: false, deps: [] };
    sheets[sheet].cellData[key] = { raw, ...result };
    return result;
  }
  function recalc(key, sheet = 0) { return set(key, sheets[sheet].cellData[key].raw, sheet); }
  return { set, recalc, sheets, active: () => active };
}

function circular(result) {
  assert.equal(result.value, '#CIRC!');
  assert.equal(result.error, true);
}

test('direct reference reports a circular error and retains its dependency', () => {
  const w = workbook();
  const result = w.set('B9', '=B9+1');
  circular(result);
  assert.ok(result.deps.includes('B9'));
  assert.equal(w.set('B9', '=1+2').value, 3);
});

test('ranges, lookup arrays, dynamic references and error handlers cannot hide a circular read', () => {
  for (const raw of ['=SUM(B8:B10)', '=INDEX(B8:B10,2)', '=OFFSET(B8,1,0)', '=INDIRECT("B9")', '=IFERROR(B9,0)', '=$B$9+1']) {
    const w = workbook();
    circular(w.set('B9', raw));
  }
});

test('indirect cycles and their dependents recover when the loop is broken', () => {
  const w = workbook();
  w.set('A1', '=B1+1');
  w.set('B1', '=C1+1');
  circular(w.set('C1', '=A1+1'));
  circular(w.recalc('A1'));
  circular(w.recalc('B1'));
  circular(w.set('D1', '=SUM(A1:C1)'));
  w.set('C1', 4);
  assert.equal(w.recalc('B1').value, 5);
  assert.equal(w.recalc('A1').value, 6);
  assert.equal(w.recalc('D1').value, 15);
});

test('a shared precedent and a quoted address do not form a cycle', () => {
  const w = workbook();
  w.set('A1', 2);
  w.set('B1', '=A1+1');
  w.set('C1', '=A1+2');
  const result = w.set('D1', '=B1+C1');
  assert.equal(result.value, 7);
  assert.equal(result.error, false);
  assert.equal(w.set('E1', '="E1"').value, 'E1');
  assert.equal(w.set('F1', '=ROW(F1)').value, 1);
});

test('sheet identity distinguishes equal addresses and detects a cross-sheet loop', () => {
  const w = workbook();
  w.set('A1', 5, 1);
  assert.equal(w.set('A1', '=Sheet2!A1+1').value, 6);
  circular(w.set('A1', '=Sheet1!A1+1', 1));
  assert.equal(w.active(), 1);
  circular(w.recalc('A1', 0));
  w.set('A1', 8, 1);
  assert.equal(w.recalc('A1', 0).value, 9);
});
