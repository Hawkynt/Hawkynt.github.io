'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = {};
require('../formula-engine.js');
const { FormulaEngine } = window.SpreadsheetApp;

function colName(col) {
  let name = '';
  for (++col; col > 0; col = Math.floor((col - 1) / 26))
    name = String.fromCharCode(65 + (col - 1) % 26) + name;
  return name;
}

function colIndex(name) {
  let col = 0;
  for (const ch of name) col = col * 26 + ch.charCodeAt(0) - 64;
  return col - 1;
}

function cellKey(col, row) { return colName(col) + (row + 1); }

function parseKey(key) {
  const match = key.match(/^([A-Z]+)(\d+)$/);
  return match ? { col: colIndex(match[1]), row: Number(match[2]) - 1 } : null;
}

function sheetWith(values) {
  const sheet = { cellData: {}, namedRanges: {}, depGraph: {} };
  const set = (key, value) => { sheet.cellData[key] = { raw: String(value), value }; };
  for (const [key, value] of Object.entries(values)) set(key, value);
  FormulaEngine.init({
    S: () => sheet, cellKey, parseKey, colName, colIndex,
    getCellRaw: (col, row) => sheet.cellData[cellKey(col, row)]?.raw ?? '',
    getCellValue: (col, row) => sheet.cellData[cellKey(col, row)]?.value ?? '',
    getSheets: () => [sheet], getActiveSheetIdx: () => 0, setActiveSheetIdx: () => {},
  });
  const evaluate = (expr, key = 'D1') => FormulaEngine.evaluateFormula(expr, key);
  return { sheet, set, evaluate };
}

test('given numbers in A1:A3, SUM(A:A) returns their sum', () => {
  const { evaluate } = sheetWith({ A1: 2, A2: 3, A3: 5, B1: 100 });
  assert.equal(evaluate('SUM(A:A)').value, 10);
  assert.equal(evaluate('SUM(A1:A3)').value, 10);
});

test('whole-column aggregates ignore text and blanks, including distant rows', () => {
  const { evaluate } = sheetWith({ A1: 'header', A3: -2, A101: 8, A250: '', B1: 100 });
  assert.equal(evaluate('SUM(a:a)').value, 6);
  assert.equal(evaluate('AVERAGE(A:A)').value, 3);
  assert.equal(evaluate('COUNT(A:A)').value, 2);
  assert.equal(evaluate('SUM(C:C)').value, 0);
  assert.equal(evaluate('COUNT(C:C)').value, 0);
  assert.equal(evaluate('SUM(A:A, 4, B1:B1)').value, 110);
});

test('multiple, reversed and absolute column endpoints share the range readers', () => {
  const { evaluate } = sheetWith({ A1: 2, B1: 3, A3: 5, B3: 7, C1: 100, AA2: 11 });
  assert.equal(evaluate('SUM(B:A)').value, 17);
  assert.equal(evaluate('SUM($A:$B)').value, 17);
  assert.equal(evaluate('SUM(AA:AA)').value, 11);
  assert.equal(evaluate('INDEX(A:B,3,2)').value, 7);
  assert.equal(evaluate('INDEX(A:B,2,2)').value, 0);
  assert.equal(evaluate('VLOOKUP(5,A:B,2,FALSE)').value, 7);
  assert.equal(evaluate('COUNTBLANK(A:B)').value, 2);
});

test('whole-column dependencies cover edits, clearing, and rows added beyond the used extent', () => {
  const { sheet, set, evaluate } = sheetWith({});
  const initial = evaluate('SUM(A:A)');
  assert.equal(initial.value, 0);
  for (const dep of initial.deps) sheet.depGraph[dep] = new Set(['D1']);
  assert.deepEqual([...FormulaEngine.getDependents(sheet.depGraph, 'A200')], ['D1']);
  assert.equal(FormulaEngine.getDependents(sheet.depGraph, 'B200').size, 0);
  set('A200', 9);
  const updated = evaluate('SUM(A:A)');
  assert.equal(updated.value, 9);
  for (const dep of updated.deps) sheet.depGraph[dep] = new Set(['D1']);
  assert.deepEqual([...FormulaEngine.getDependents(sheet.depGraph, 'A200')], ['D1']);
  assert.deepEqual([...FormulaEngine.getDependents(sheet.depGraph, 'A201')], ['D1']);
  set('A200', 4);
  assert.equal(evaluate('SUM(A:A)').value, 4);
  set('A200', '');
  assert.equal(evaluate('SUM(A:A)').value, 0);
});

test('a formula inside its own whole-column range is circular', () => {
  const { evaluate } = sheetWith({ A1: 2, A2: 3 });
  const result = evaluate('SUM(A:A)', 'A2');
  assert.equal(result.value, '#CIRC!');
  assert.equal(result.error, true);
});
