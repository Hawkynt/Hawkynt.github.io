'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = {};
require('../formula-engine.js');
const engine = window.SpreadsheetApp.FormulaEngine;
const cells = { A2: 6, A3: 'abc', A4: '2' };
engine.init({
  S: () => ({ namedRanges: {} }),
  parseKey: key => ({ col: key.charCodeAt(0) - 65, row: Number(key.slice(1)) - 1 }),
  getCellValue: (col, row) => cells[String.fromCharCode(65 + col) + (row + 1)] ?? ''
});

function check(expr, value, error, deps = []) {
  assert.deepEqual(engine.evaluateFormula(expr, 'B1'), { value, error, deps });
}

test('invalid numeric domains are marked as numeric errors', () => {
  check('SQRT(-1)', '#NUM!', true);
  check('POWER(-1,0.5)', '#NUM!', true);
  check('LOG(-2)', '#NUM!', true);
  check('ABS(SQRT(-1))', '#NUM!', true);
});

test('non-numeric operands are marked as value errors', () => {
  check('A2*"abc"', '#VALUE!', true, ['A2']);
  check('A2*A3', '#VALUE!', true, ['A2', 'A3']);
  check('SQRT("abc")', '#VALUE!', true);
  check('ABS(A3)', '#VALUE!', true, ['A3']);
});

test('valid arithmetic, text and dependencies are unchanged', () => {
  check('SQRT(9)', 3, false);
  check('POWER(2,3)', 8, false);
  check('A2*A4', 12, false, ['A2', 'A4']);
  check('A2*A5', 0, false, ['A2', 'A5']);
  check('A2*"2"', 12, false, ['A2']);
  check('"NaN"', 'NaN', false);
  check('SUM(A2,A3)', 6, false, ['A2', 'A3']);
});

test('error inspection and fallbacks recognize invalid math', () => {
  check('ISERROR(SQRT(-1))', true, false);
  check('ISERROR(A2*"abc")', true, false, ['A2']);
  check('IFERROR(SQRT(-1),42)', 42, false);
  check('IFERROR(A2*"abc",42)', 42, false, ['A2']);
  check('IFERROR(SQRT(9),42)', 3, false);
});
