'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../formula-engine.js');
const engine = window.SpreadsheetApp.FormulaEngine;
const cells = {};
engine.init({
  S: () => ({ namedRanges: {} }),
  parseKey: key => ({ col: key[0], row: Number(key.slice(1)) }),
  getCellValue: (col, row) => cells[col + row] ?? '',
});
const evaluate = expr => {
  const result = engine.evaluateFormula(expr, 'Z99');
  assert.equal(result.error, false, expr);
  return result.value;
};

test('Given a calendar date, when evaluated, then it is a numeric Excel serial', () => {
  assert.equal(evaluate('DATE(1900,1,1)'), 1);
  assert.equal(evaluate('DATE(1900,2,28)'), 59);
  assert.equal(evaluate('DATE(1900,3,1)'), 61);
  assert.equal(evaluate('DATE(1970,1,1)'), 25569);
  assert.equal(evaluate('DATE(2025,1,1)'), 45658);
  assert.equal(evaluate('DATE(2026,12,13)'), 46369);
  assert.equal(evaluate('DATE(2024,2,29)-DATE(2024,2,28)'), 1);
  assert.equal(evaluate('DATE(2026,3,30)-DATE(2026,3,28)'), 2);
});

test('Given nested or referenced dates, date parts and arithmetic remain numeric', () => {
  cells.A1 = evaluate('DATE(2026,12,13)');
  assert.equal(evaluate('YEAR(DATE(2026,12,13))'), 2026);
  assert.equal(evaluate('MONTH(A1)'), 12);
  assert.equal(evaluate('DAY(A1)'), 13);
  assert.equal(evaluate('A1+1'), 46370);
  assert.equal(evaluate('DATEDIF(A1,DATE(2026,12,15),"D")'), 2);
  assert.equal(evaluate('DAY(EOMONTH(A1,0))'), 31);
  assert.equal(evaluate('MONTH(EDATE(A1,1))'), 1);
  assert.equal(evaluate('WEEKDAY(A1)'), 1);
  assert.equal(evaluate('NETWORKDAYS(A1,DATE(2026,12,15))'), 2);
  assert.equal(evaluate('DAY(WORKDAY(A1,1))'), 14);
  const workdayErr = engine.evaluateFormula('WORKDAY(60,1)', 'Z99');
  assert.equal(workdayErr.value, '#NUM!');
  assert.equal(workdayErr.error, true);
  assert.equal(evaluate('DATEVALUE("2026-12-13")'), 46369);
});

test('Given the local clock, TODAY returns the civil date and NOW includes time', () => {
  const before = new Date();
  const today = evaluate('TODAY()');
  const now = evaluate('NOW()');
  const after = new Date();
  const serial = d => evaluate('DATE(' + d.getFullYear() + ',' + (d.getMonth() + 1) + ',' + d.getDate() + ')');
  assert.ok(today === serial(before) || today === serial(after));
  assert.ok(Math.floor(now) === serial(before) || Math.floor(now) === serial(after));
  assert.equal(evaluate('TIME(12,0,0)'), 0.5);
  assert.equal(evaluate('TIMEVALUE("12:30:00")'), 45000 / 86400);
  assert.equal(evaluate('HOUR(TIME(12,34,56))'), 12);
  assert.equal(evaluate('MINUTE(TIME(12,34,56))'), 34);
  assert.equal(evaluate('SECOND(TIME(12,34,56))'), 56);
});

test('Given a standalone date formula, its default display format is date, not a raw serial', () => {
  for (const raw of ['=TODAY()', '=date(2026,12,13)', '=DATE(YEAR(A1),12,13)']) {
    assert.equal(engine.getEffectiveFormat(raw, {}).numberFmt, 'date');
    const serial = evaluate(raw.slice(1));
    const date = engine.serialToDate(serial);
    assert.ok(Number.isFinite(date.getTime()));
    assert.equal(engine.formatSerialDisplay(serial, engine.getEffectiveFormat(raw, {}).numberFmt), date.toLocaleDateString(undefined, { timeZone: 'UTC' }));
  }
  assert.equal(engine.getEffectiveFormat('=NOW()', {}).numberFmt, 'datetime');
  assert.equal(engine.getEffectiveFormat('=TIME(12,0,0)', {}).numberFmt, 'time');
  for (const raw of ['=YEAR(DATE(2026,12,13))', '=DATE(2026,12,13)-DATE(2026,12,12)', '=TODAY()+1', '=46369'])
    assert.equal(engine.getEffectiveFormat(raw, {}).numberFmt, undefined);
  assert.equal(engine.getEffectiveFormat('=TODAY()', { numberFmt: 'number' }).numberFmt, 'number');
  assert.equal(engine.getEffectiveFormat('=TODAY()', { numberFmt: 'general' }).numberFmt, 'general');
  assert.deepEqual(engine.getEffectiveFormat('=TODAY()', { customFormat: 'yyyy-mm-dd' }), { customFormat: 'yyyy-mm-dd' });
  assert.equal(engine.formatSerialDisplay(46369, 'date'), new Date(Date.UTC(2026, 11, 13)).toLocaleDateString(undefined, { timeZone: 'UTC' }));
  assert.equal(engine.formatSerialDisplay(0.5, 'time'), new Date(Date.UTC(1899, 11, 31, 12)).toLocaleTimeString(undefined, { timeZone: 'UTC' }));
  assert.equal(engine.formatSerialDisplay('plain text', 'date'), 'plain text');
  assert.equal(engine.formatNumberCustom(46369, 'yyyy-mm-dd'), '2026-12-13');
  assert.equal(engine.formatNumberCustom(evaluate('TIME(12,34,56)'), 'hh:mm:ss'), '12:34:56');
});
