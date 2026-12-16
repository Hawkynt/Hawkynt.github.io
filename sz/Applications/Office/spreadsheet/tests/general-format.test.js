'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({ window: {} });
const load = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
vm.runInContext(load('formula-engine.js'), context);
const engine = context.window.SpreadsheetApp.FormulaEngine;
const cells = {};
engine.init({
  S: () => ({ namedRanges: {} }),
  parseKey: key => ({ col: key.charCodeAt(0) - 65, row: Number(key.slice(1)) - 1 }),
  getCellValue: (col, row) => cells[String.fromCharCode(65 + col) + (row + 1)],
});

// The controller's pure formatting section does not require the desktop DOM.
const controller = load('controller.js');
const start = controller.indexOf('  function formatDisplayValue(');
const end = controller.indexOf('  // ── Undo / Redo', start);
assert.ok(start >= 0 && end > start, 'controller formatting section exists');
const display = vm.runInContext('(function(FormulaEngine) {\n' +
  controller.slice(start, end) + '\nreturn formatDisplayValue;\n})(window.SpreadsheetApp.FormulaEngine)', context);

test('given a General formula cell, display rounds binary noise without changing its value', () => {
  const result = engine.evaluateFormula('0.1+0.2', 'A1');
  assert.equal(result.error, false);
  assert.equal(result.value, 0.1 + 0.2);
  assert.equal(display(result.value), '0.3');
  assert.equal(display(result.value, { numberFmt: 'general' }), '0.3');
  assert.equal(result.value, 0.30000000000000004);
  cells.A1 = result.value;
  const dependent = engine.evaluateFormula('A1-0.3', 'B1');
  assert.equal(dependent.error, false);
  assert.equal(dependent.value, (0.1 + 0.2) - 0.3);
});

test('General rounds to significant digits, not fixed decimal places', () => {
  for (const [value, expected] of [
    [-0.1 - 0.2, '-0.3'],
    [1 / 3, '0.333333333333333'],
    [123.45678901234567, '123.456789012346'],
    [1234567890123456, '1234567890123460'],
    [0.00000000012345678901234567, '1.23456789012346e-10'],
    [42, '42'],
    [0, '0'],
    [-0, '0'],
    [Number.MIN_VALUE, '5e-324'],
    [Number.MAX_VALUE, '1.79769313486232e+308'],
  ]) {
    assert.equal(display(value), expected);
    assert.equal(display(value, { numberFmt: 'custom', customFormat: 'General' }), expected);
    assert.equal(engine.formatNumberCustom(value, 'general'), expected);
  }
});

test('General preserves strings, blanks and non-finite results', () => {
  for (const value of ['0.30000000000000004', '00123', '#ERROR!', '', 'abc', Infinity, -Infinity, NaN, true])
    assert.equal(display(value), String(value));
  assert.equal(display(null), '');
  assert.equal(display(undefined), '');
});

test('explicit numeric formats retain their own precision', () => {
  const value = 0.1 + 0.2;
  assert.equal(display(value, { numberFmt: 'number', decimals: 17 }), '0.30000000000000004');
  assert.equal(display(value, { numberFmt: 'number', decimals: 2 }), '0.30');
  assert.equal(display(value, { numberFmt: 'percent', decimals: 2 }), '30.00%');
  assert.equal(display(value, { numberFmt: 'text' }), String(value));
  assert.equal(display(value, { numberFmt: 'custom', customFormat: '0.00' }), '0.30');
});
