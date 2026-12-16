'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

// Load the controller's actual math code without starting the desktop UI.
const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');
const boundary = source.indexOf('// Section 5: Color Utilities');
assert.ok(boundary > 0, 'Math section boundary must exist');
const { compile, MATH_LIBRARY, trySymbolicPolynomial } = vm.runInNewContext(
  source.slice(0, boundary) + '\nreturn { compile, MATH_LIBRARY, trySymbolicPolynomial };\n})();',
  { window: {} }
);

const cases = [
  ['-x^2', 2, -4],
  ['-x^2', -2, -4],
  ['-2^x', 3, -8],
  ['-sin(x)^2', Math.PI / 2, -1],
  ['-(x^2)', 2, -4],
  ['0-x^2', 2, -4],
  ['(-x)^2', 2, 4],
  ['-x**2', 2, -4],
  ['+x^2', 2, 4],
  ['2^-x', 2, 0.25],
  ['2^-x^2', 2, 0.0625],
  ['-2^2^3', 2, -256],
  ['2^2^3', 2, 256],
  ['2*-x^2', 2, -8],
  ['2/-x^2', 2, -0.5],
  ['-2x^2', 2, -8],
  ['3-x^2', 2, -1],
  ['3--x^2', 2, 7],
  ['--x^2', 2, 4],
  ['-(x+1)^2', 2, -9],
  ['pow(2,-x^2)', 2, 0.0625],
  ['-pow(x,2)^2', 2, -16],
  ['-t^2+x', 2, -7, 3],
  ['-x^0', 0, -1],
  ['-x^2', 0, -0],
];

for (const [expression, x, expected, t = 0] of cases)
  test(`Given ${expression}, when evaluated at x=${x}, then it yields ${expected}`, () => {
    const result = compile(expression);
    assert.ok(result.ok, result.error);
    assert.equal(result.fn(x, t, MATH_LIBRARY), expected);
    // The analysis worker consumes the same emitted JavaScript.
    assert.equal(new Function('x', 't', 'MX', `return (${result.jsCode});`)(x, t, MATH_LIBRARY), expected);
    assert.equal(result.hasParameter, expression.includes('t'));
  });

for (const [expression, coefficients, derivative] of [
  ['-x^2', [0, 0, -1], [0, -2]],
  ['-x**2', [0, 0, -1], [0, -2]],
  ['(-x)^2', [0, 0, 1], [0, 2]],
  ['-2^2^3', [-256], [0]],
  ['2*-x^2', [0, 0, -2], [0, -4]],
  ['-x^2+3x', [0, 3, -1], [3, -2]],
  ['x^+2', [0, 0, 1], [0, 2]],
])
  test(`Given ${expression}, when analyzed symbolically, then its polynomial matches the plot`, () => {
    const result = trySymbolicPolynomial(expression);
    assert.ok(result);
    assert.deepEqual(Array.from(result.poly), coefficients);
    assert.deepEqual(Array.from(result.der), derivative);
  });

for (const expression of ['-x^', '-^2', '-(x^2', '2^^-x', '-unknown(x)^2'])
  test(`Given malformed ${expression}, when compiled, then it reports an error`, () => {
    const result = compile(expression);
    assert.ok(result.error);
    assert.equal(result.ok, undefined);
  });
