'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function workbook() {
  const sheets = ['Sheet1', 'Sheet2'].map(name => ({ name, cellData: {}, namedRanges: {}, depGraph: {} }));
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
    const { cellData, depGraph } = sheets[sheet];
    for (const dep of cellData[key]?.deps || []) depGraph[dep]?.delete(key);
    const result = typeof raw === 'string' && raw.startsWith('=')
      ? engine.evaluateFormula(raw.slice(1), key)
      : { value: raw, error: false, deps: [] };
    cellData[key] = { raw, ...result };
    for (const dep of result.deps) (depGraph[dep] ||= new Set()).add(key);
    return result;
  }
  function recalc(key, sheet = 0) { return set(key, sheets[sheet].cellData[key].raw, sheet); }
  function edit(key, raw, sheet = 0) {
    const result = set(key, raw, sheet);
    engine.recalculateDependents(sheet, key, dep => recalc(dep.key, dep.sheetIdx));
    active = sheet;
    return result;
  }
  return { set, recalc, edit, sheets, evaluate: engine.evaluateFormula, active: () => active };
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
  for (const raw of ['=SUM(B8:B10)', '=SUM($B$8:$B$10)', '=INDEX(B8:B10,2)', '=INDEX($B$8:$B$10,2)', '=OFFSET(B8,1,0)', '=INDIRECT("B9")', '=IFERROR(B9,0)', '=$B$9+1']) {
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
  assert.equal(w.set('E1', '="SUM(E1)"').value, 'SUM(E1)');
  assert.equal(w.set('E1', '=LEN("SUM(E1)")').value, 7);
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

test('recalculation updates all cycle members and restores them after an edit', () => {
  const w = workbook();
  w.edit('A1', '=B1+1');
  w.edit('B1', '=C1+1');
  w.edit('D1', '=A1+B1');
  w.edit('C1', '=A1+1');
  for (const key of ['A1', 'B1', 'C1', 'D1']) circular(w.sheets[0].cellData[key]);
  w.edit('C1', 4);
  for (const [key, expected] of [['A1', 6], ['B1', 5], ['D1', 11]]) {
    assert.equal(w.sheets[0].cellData[key].value, expected);
    assert.equal(w.sheets[0].cellData[key].error, false);
  }
});

test('unequal paths to a shared dependent recalculate in dependency order', () => {
  const w = workbook();
  w.edit('A1', 2);
  w.edit('B1', '=A1+1');
  w.edit('C1', '=B1+1');
  w.edit('D1', '=A1+C1');
  w.edit('A1', 10);
  assert.equal(w.sheets[0].cellData.D1.value, 22);
  assert.equal(w.sheets[0].cellData.D1.error, false);
});

test('editing a cross-sheet loop updates both sheets and clears the error', () => {
  const w = workbook();
  w.edit('A1', '=Sheet2!A1+1');
  w.edit('A1', '=Sheet1!A1+1', 1);
  circular(w.sheets[0].cellData.A1);
  circular(w.sheets[1].cellData.A1);
  w.edit('A1', 7, 1);
  assert.equal(w.sheets[0].cellData.A1.value, 8);
  assert.equal(w.sheets[0].cellData.A1.error, false);
});

test('a formatting expression reads its own cell without creating a formula dependency', () => {
  const w = workbook();
  w.set('B9', 5);
  const result = w.evaluate('B9>0', 'B9', false);
  assert.equal(result.value, true);
  assert.equal(result.error, false);
  assert.equal(w.evaluate('ROW()', 'B9', false).value, 9);
});

test('breaking a conditional cycle restores dependents even when the dependency order changes', () => {
  const w = workbook();
  w.edit('A1', 0);
  w.edit('B1', '=IF(A1,C1,1)');
  w.edit('C1', '=B1+1');
  w.edit('D1', '=A1+C1');
  w.edit('A1', 1);
  for (const key of ['B1', 'C1', 'D1']) circular(w.sheets[0].cellData[key]);
  w.edit('A1', 0);
  for (const [key, expected] of [['B1', 1], ['C1', 2], ['D1', 2]]) {
    assert.equal(w.sheets[0].cellData[key].value, expected);
    assert.equal(w.sheets[0].cellData[key].error, false);
  }
});
