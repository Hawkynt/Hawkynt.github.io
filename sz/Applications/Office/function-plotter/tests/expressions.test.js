'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

// Load the controller's pure sections and capture the actual analysis worker.
const source = fs.readFileSync(path.join(__dirname, '../controller.js'), 'utf8');
const main = source.indexOf('// Section 9: Main Application');
assert.ok(main >= 0);
let workerSource;
const context = vm.createContext({
  window: {},
  Blob: class { constructor(parts) { workerSource = parts.join(''); } },
  URL: { createObjectURL: () => 'worker', revokeObjectURL() {} },
  Worker: class {}
});
vm.runInContext(source.slice(0, main) + '\nreturnValue = { compile, MATH_LIBRARY, syntaxHighlight, trySymbolicPolynomial };\ncreateAnalysisWorker();\n})();', Object.assign(context, { returnValue: null }));
const { compile, MATH_LIBRARY, syntaxHighlight, trySymbolicPolynomial } = context.returnValue;
const worker = vm.createContext({ onmessage: null, postMessage() {} });
vm.runInContext(workerSource, worker);
const workerLibrary = vm.runInContext('MathFunctions', worker);

function evaluate(expression, x, t = 0) {
  const result = compile(expression);
  assert.ok(result.ok, expression + ': ' + result.error);
  const a = result.fn(x, t, MATH_LIBRARY);
  const b = result.fn(x, t, workerLibrary);
  assert.ok(Object.is(a, b), expression + ': worker differs from plot');
  return a;
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 1e-11 * Math.max(1, Math.abs(expected)), actual + ' != ' + expected);
}

test('given ln, it behaves like the existing natural log', () => {
  near(evaluate('ln(x)', Math.E), 1);
  near(evaluate('LN(x)', 2), Math.log(2));
  assert.ok(Number.isNaN(evaluate('ln(x)', -1)));
  assert.equal(evaluate('ln(x)', 0), -Infinity);
  assert.match(syntaxHighlight('ln(x)'), /fn-token/);
});

test('given mod, it has divisor-sign semantics and multiplicative precedence', () => {
  near(evaluate('x mod 2', 5.5), 1.5);
  near(evaluate('x MOD 2', -5.5), 0.5);
  near(evaluate('x mod (-2)', 5.5), -0.5);
  near(evaluate('1 + 8 mod 3 * 2', 0), 5);
  near(evaluate('8 mod 3 mod 2', 0), 0);
  near(evaluate('x mod 2', -4), 0);
  assert.ok(Number.isNaN(evaluate('x mod 0', 5)));
  assert.match(syntaxHighlight('x mod 2'), /op-token[^>]*>mod</);
});

test('given bars, they group nested expressions and support implicit multiplication', () => {
  near(evaluate('|x|', -3), 3);
  near(evaluate('2|x+|t||', -5, -2), 6);
  near(evaluate('|x||t|', -3, -2), 6);
  near(evaluate('|x|(x+1)', -3), -6);
  near(evaluate('pow(|x|,2)', -3), 9);
  assert.equal(compile('|x+t|').hasParameter, true);
  assert.match(syntaxHighlight('|x|'), /op-token/);
});

test('given factorial, integer and Gamma values agree with known values', () => {
  near(evaluate('x!', 0), 1);
  near(evaluate('x!', 5), 120);
  near(evaluate('x!', 0.5), Math.sqrt(Math.PI) / 2);
  near(evaluate('x!', -0.5), Math.sqrt(Math.PI));
  near(evaluate('x!', -1.5), -2 * Math.sqrt(Math.PI));
  near(evaluate('x!', -2.5), 4 * Math.sqrt(Math.PI) / 3);
  near(evaluate('2^3!', 0), 64);
  near(evaluate('-3!^2', 0), -36);
  near(evaluate('(x+1)!', 3), 24);
  near(evaluate('3!!', 0), 720);
  near(evaluate('x!t', 3, 2), 12);
  near(evaluate('|x|!', -4), 24);
  assert.ok(Number.isNaN(evaluate('x!', -1)));
  assert.ok(Number.isFinite(evaluate('x!', 170)));
  assert.equal(evaluate('x!', 171), Infinity);
});

test('malformed new syntax is rejected, ordinary expressions remain valid', () => {
  for (const expression of ['|x', 'x|', '||', '|x+|', '(|x)', '!x', 'x mod', 'mod x', 'x != 2'])
    assert.ok(compile(expression).error, expression);
  near(evaluate('2x + sin(pi/2) + log(e) + pow(2,3)', 2), 14);
  near(evaluate('2^3^2', 0), 512);
  near(evaluate('ceiling(x)', 1.1), 2);
  assert.equal(trySymbolicPolynomial('x!'), null);
  assert.equal(trySymbolicPolynomial('x mod 2'), null);
  assert.equal(trySymbolicPolynomial('|x|'), null);
  assert.deepEqual(Array.from(trySymbolicPolynomial('2x+1').poly), [1, 2]);
  near(evaluate('-x^2', 3), -9);
  assert.deepEqual(Array.from(trySymbolicPolynomial('-x^2').poly), [0, 0, -1]);
  assert.deepEqual(Array.from(trySymbolicPolynomial('x**2').poly), [0, 0, 1]);
});

test('signed multiplicative operands retain symbolic polynomial analysis', () => {
  for (const [expression, expected] of [
    ['x * -2', [0, -2]],
    ['x / -2', [0, -0.5]],
    ['x * +2', [0, 2]],
    ['x * -2^2', [0, -4]],
    ['x / -2^2', [0, -0.25]]
  ]) {
    const symbolic = trySymbolicPolynomial(expression);
    assert.ok(symbolic, expression);
    // IEEE-754 signed zeros represent the same polynomial coefficient.
    assert.deepEqual(Array.from(symbolic.poly, value => value === 0 ? 0 : value), expected);
    near(evaluate(expression, 3), expected[1] * 3);
  }
});

test('the real analysis worker processes the compiled notation', () => {
  let response;
  worker.postMessage = value => { response = value; };
  const expression = 'ln(e)+|x|+(x mod 2)+(x+2)!';
  const result = compile(expression);
  assert.ok(result.ok, result.error);
  worker.onmessage({ data: { id: 1, j: result.jsCode, x0: -0.5, x1: 0.5, paramT: 0 } });
  assert.equal(response.id, 1);
  near(response.y0, 3);
});
