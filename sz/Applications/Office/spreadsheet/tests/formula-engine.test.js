'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../formula-engine.js');
const engine = window.SpreadsheetApp.FormulaEngine;
const cellKey = (col, row) => String.fromCharCode(65 + col) + (row + 1);
const parseKey = key => {
  const match = /^([A-Z])(\d+)$/.exec(key);
  return match ? { col: match[1].charCodeAt(0) - 65, row: Number(match[2]) - 1 } : null;
};
function workbook() {
  const sheets = [{ name: 'Sheet1', namedRanges: {}, cellData: {} }, { name: 'Sheet2', namedRanges: {}, cellData: {} }];
  let active = 0;
  const S = () => sheets[active];
  const entry = (col, row) => S().cellData[cellKey(col, row)];
  engine.init({
    S, cellKey, parseKey, colName: col => String.fromCharCode(65 + col),
    colIndex: name => name.charCodeAt(0) - 65,
    getCellRaw: (col, row) => entry(col, row)?.raw ?? '',
    getCellValue: (col, row) => entry(col, row)?.value ?? '',
    getCellError: (col, row) => entry(col, row)?.error ?? false,
    getSheets: () => sheets, getActiveSheetIdx: () => active,
    setActiveSheetIdx: index => { active = index; },
  });
  const put = (key, raw) => {
    const result = typeof raw === 'string' && raw.startsWith('=')
      ? engine.evaluateFormula(raw.slice(1), key)
      : { value: raw, error: false, deps: [] };
    S().cellData[key] = { raw, ...result };
    return result;
  };
  return { put, switchSheet: index => { active = index; }, activeSheet: () => active };
}
function divError(result) {
  assert.equal(result.value, '#DIV/0!');
  assert.equal(result.error, true);
}

test('given a zero-valued divisor, evaluation yields a spreadsheet error', () => {
  const { put } = workbook();
  put('A2', 8);
  put('A3', 0);
  for (const formula of ['=1/0', '=A2/0', '=0/0', '=-1/0', '=1/-0', '=1/A3', '=1/A4',
    '=1/(A2-8)', '=1/(2/0)', '=0*(1/0)', '=1/0>0', '=SUM(1/0,2)', '=1/0^2', '=1/SUM(A3)'])
    divError(put('B1', formula));
});

test('given an erroneous source, direct, arithmetic and range dependents retain the error and dependencies', () => {
  const { put } = workbook();
  put('A1', '=1/0');
  put('A2', 2);
  for (const formula of ['=A1', '=A1+A2', '=A1*2', '=SUM(A1,A2)', '=SUM(A1:A2)', '=ABS(A1)']) {
    const result = put('B1', formula);
    divError(result);
    assert.ok(result.deps.includes('A1'), formula);
  }
  assert.ok(put('B1', '=A1+A2').deps.includes('A2'));
  assert.ok(put('B1', '=SUM(A1:A2)').deps.includes('A2'));
  put('C1', '=B1+1');
  divError(put('D1', '=C1'));
  put('A1', '=8/2');
  assert.equal(put('B1', '=A1+A2').value, 6);
  assert.equal(put('C1', '=B1+1').value, 7);
  assert.equal(put('D1', '=C1').value, 7);
});

test('given a cross-sheet division error, evaluation propagates it and restores the active sheet', () => {
  const book = workbook();
  book.switchSheet(1);
  book.put('A1', '=1/0');
  book.switchSheet(0);
  divError(book.put('B1', '=Sheet2!A1+1'));
  assert.equal(book.activeSheet(), 0);
});

test('given error-handling functions, division errors can be inspected or recovered', () => {
  const { put } = workbook();
  put('A1', '=1/0');
  for (const [formula, expected] of [['=IFERROR(1/0,42)', 42], ['=IFERROR(A1+1,42)', 42],
    ['=IFERROR(SUM(A1),42)', 42], ['=ISERROR(A1)', true], ['=ISERROR(1/0)', true],
    ['=ERROR.TYPE(A1)', 2], ['=IF(1,5,1/0)', 5]]) {
    const result = put('B1', formula);
    assert.equal(result.value, expected, formula);
    assert.equal(result.error, false, formula);
  }
  divError(put('B1', '=IFNA(A1,42)'));
});

test('given nonzero division or slash-containing text, existing evaluation is unchanged', () => {
  const { put } = workbook();
  put('A1', 4);
  put('A2', '#DIV/0!');
  for (const [formula, expected] of [['=8/A1', 2], ['=8/2/2', 2], ['=8/2*2', 8],
    ['=8/2^2', 2], ['=8/(2+2)', 2], ['=8/-2', -4], ['=8/.5', 16],
    ['=8/2e0', 4], ['=0/2', 0], ['="1/0"', '1/0'], ['=A2', '#DIV/0!'],
    ['=SQRT(-1)', NaN]]) {
    const result = put('B1', formula);
    assert.equal(result.value, expected, formula);
    assert.equal(result.error, false, formula);
  }
});
