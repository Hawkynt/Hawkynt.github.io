'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

global.window = {};
require('../formula-engine.js');

const engine = window.SpreadsheetApp.FormulaEngine;
engine.init({ S: () => ({ namedRanges: {} }) });

// The controller strips the leading equals sign before evaluating a formula.
function evaluate(formula) {
  const { value, error } = engine.evaluateFormula(formula.slice(1), 'A1');
  return { value, error };
}

for (const formula of [
  '=NOTAFUNC(1)',
  '=notafunc()',
  '=No.Such.Function(1,2)',
  '=NOTAFUNC(SUM(1,2))',
  '=SUM(1,NOTAFUNC(2))',
  '=1+NOTAFUNC(2)',
  '=IFNA(NOTAFUNC(1),42)',
]) {
  test('given ' + formula + ', evaluation reports a name error', () => {
    assert.deepEqual(evaluate(formula), { value: '#NAME?', error: true });
  });
}

for (const [formula, value] of [
  ['=SUM(1,2)', 3],
  ['=sUm(1,2)', 3],
  ['=ABS(SUM(-1,-2))', 3],
  ['=SUM(0)', 0],
  ['="NOTAFUNC(1)"', 'NOTAFUNC(1)'],
  ['=LEN("NOTAFUNC(1)")', 11],
  ['="#NAME?"', '#NAME?'],
  ['=IFERROR(NOTAFUNC(1),42)', 42],
  ['=IFERROR(1+NOTAFUNC(1),42)', 42],
  ['=ISERROR(NOTAFUNC(1))', true],
  ['=ERROR.TYPE(NOTAFUNC(1))', 5],
]) {
  test('given ' + formula + ', evaluation returns ' + value, () => {
    assert.deepEqual(evaluate(formula), { value, error: false });
  });
}

test('correcting a misspelled function clears the error', () => {
  assert.deepEqual(evaluate('=SMM(1,2)'), { value: '#NAME?', error: true });
  assert.deepEqual(evaluate('=SUM(1,2)'), { value: 3, error: false });
});
