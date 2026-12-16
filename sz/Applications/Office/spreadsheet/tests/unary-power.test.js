'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = {};
require('../formula-engine.js');
const engine = window.SpreadsheetApp.FormulaEngine;
const cells = { A2: 3, A3: -3, A4: '-3' };
engine.init({
  S: () => ({ namedRanges: {} }),
  parseKey: key => ({ col: key[0], row: key.slice(1) }),
  getCellValue: (col, row) => cells[col + row]
});

function expectFormula(expr, expected, deps = []) {
  assert.deepEqual(engine.evaluateFormula(expr, 'B1'), { value: expected, error: false, deps });
}

test('given a signed operand, when raised to a power, then the sign binds first', () => {
  for (const [expr, expected] of [
    ['-2^2', 4], ['+2^2', 4], ['- 2 ^ 2', 4], ['-2^3', -8],
    ['-(2+3)^2', 25], ['-(-2^2)^2', 16], ['-ABS(2)^2', 4],
    ['ROUND(-2^2,0)', 4], ['-1.5^2', 2.25], ['-1e-2^2', 0.0001],
    ['--2^2', 4], ['2^-2', 0.25], ['2^--2', 4]
  ]) expectFormula(expr, expected);
});

test('given cell references, when used as signed power bases, then values and dependencies are preserved', () => {
  expectFormula('-A2^2', 9, ['A2']);
  expectFormula('A3^2', 9, ['A3']);
  expectFormula('-A3^2', 9, ['A3']);
  expectFormula('A4^2', 9, ['A4']);
  expectFormula('5-A3^2', -4, ['A3']);
  expectFormula('2^-A3', 8, ['A3']);
});

test('given other arithmetic, when evaluating powers, then grouping and binary operators keep their meaning', () => {
  for (const [expr, expected] of [
    ['-(2^2)', -4], ['(-2)^2', 4], ['5-2^2', 1], ['5+-2^2', 9],
    ['5--2^2', 1], ['3*-2^2', 12], ['2^3^2', 512],
    ['-2^2+3*4', 16], ['5-2', 3], ['-2', -2],
    ['-ROUND(-2,0)^2', 4], ['"a^b"', 'a^b'], ['"a" & -2^2', 'a4']
  ]) expectFormula(expr, expected);
  assert.equal(engine.evaluateFormula('-2^', 'B1').error, true);
});
