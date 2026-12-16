'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');

function calculator() {
  const elements = new Map();
  function element() {
    return {
      textContent: '', style: {}, dataset: {}, children: [], listeners: {},
      classList: { toggle() {} }, clientWidth: 250, scrollWidth: 0,
      set innerHTML(value) { this.children = []; },
      appendChild(child) { this.children.push(child); },
      setAttribute() {},
      addEventListener(type, handler) { this.listeners[type] = handler; },
      querySelectorAll() { return this.children.filter(child => child.dataset.action === 'digit'); }
    };
  }
  const document = {
    body: element(), listeners: {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    createElement: element,
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener(type, handler) { this.listeners[type] = handler; }
  };
  let menuAction;
  const SZ = {
    MenuBar: function(options) { menuAction = options.onAction; },
    Dialog: { wireAll() {} },
    Dlls: { User32: { EnableVisualStyles() {}, MoveWindow() {}, SetWindowText() {} } }
  };
  vm.runInNewContext(source, { document, SZ }, { filename: 'controller.js' });
  return {
    keys(sequence) {
      for (const key of sequence)
        document.listeners.keydown({ key, preventDefault() {} });
    },
    button(action, value) {
      const area = document.getElementById('button-area');
      const button = area.children.find(child => child.dataset.action === action &&
        (value === undefined || child.dataset.value === value));
      assert.ok(button, 'missing button: ' + action + ' ' + value);
      area.listeners.pointerdown({ target: { closest() { return button; } }, preventDefault() {} });
    },
    mode(mode) { menuAction('mode-' + mode); },
    display() { return document.getElementById('display').textContent; },
    expr() { return document.getElementById('display-expr').textContent; },
    parenInd() { return document.getElementById('ind-paren').textContent; }
  };
}

test('2+22*3 evaluates multiplication before addition in all modes', () => {
  for (const mode of ['standard', 'scientific', 'programmer']) {
    const c = calculator();
    c.mode(mode);
    c.keys('2+22*3=');
    assert.equal(c.display(), '68', `${mode} mode: expected 2+22*3 = 68`);
    assert.equal(c.expr(), '2 + 22 \u00D7 3 =', `${mode} mode: expression line`);
  }
});

test('chained mixed precedence and left-associative subtraction/division', () => {
  const c = calculator();
  c.keys('1+2*3+4=');
  assert.equal(c.display(), '11');

  c.keys(['Escape', ...'10-2*3-1=']);
  assert.equal(c.display(), '3');

  c.keys(['Escape', ...'20/4/2=']);
  assert.equal(c.display(), '2.5');

  c.keys(['Escape', ...'2+3*4-6/2=']);
  assert.equal(c.display(), '11');
});

test('scientific exponentiation precedence, right-associativity, and parentheses', () => {
  const c = calculator();
  c.mode('scientific');

  // 2 + 3 * 4^2 = 2 + 48 = 50
  c.keys('2+3*4');
  c.button('operator', 'pow');
  c.keys('2=');
  assert.equal(c.display(), '50');

  // 2^3^2 = 2^(3^2) = 512
  c.keys(['Escape', '2']);
  c.button('operator', 'pow');
  c.keys('3');
  c.button('operator', 'pow');
  c.keys('2=');
  assert.equal(c.display(), '512');

  // 2 + (3 + 4) * 5 = 37
  c.keys(['Escape', ...'2+(3+4)*5=']);
  assert.equal(c.display(), '37');
  assert.equal(c.expr(), '2 + (3 + 4) \u00D7 5 =');

  // Auto-closing unclosed parentheses on equals: 2 * (3 + 4 = 14
  c.keys(['Escape', ...'2*(3+4=']);
  assert.equal(c.display(), '14');
});

test('operator replacement and unary operands respect precedence', () => {
  const c = calculator();

  // Replace + with *: 2 + * 3 = 6
  c.keys('2+*3=');
  assert.equal(c.display(), '6');

  // Downgrade * to + after deferred +: 2 + 22 * + 3 = 27
  c.keys(['Escape', ...'2+22*+3=']);
  assert.equal(c.display(), '27');

  // Unary sqrt operand after + followed by *: 2 + sqrt(9) * 3 = 11
  c.keys(['Escape', ...'2+9']);
  c.button('sqrt');
  c.keys('*3=');
  assert.equal(c.display(), '11');
});

test('programmer bitwise and arithmetic precedence', () => {
  const c = calculator();
  c.mode('programmer');

  // 1 OR 2 * 3 = 1 | 6 = 7
  c.keys('1');
  c.button('bitwise-binary', 'OR');
  c.keys('2*3=');
  assert.equal(c.display(), '7');

  // 4 OR 3 AND 1 = 4 | (3 & 1) = 5
  c.keys(['Escape', '4']);
  c.button('bitwise-binary', 'OR');
  c.keys('3');
  c.button('bitwise-binary', 'AND');
  c.keys('1=');
  assert.equal(c.display(), '5');
});

test('multiple, nested, and implicit-multiplication brackets work across all modes', () => {
  for (const mode of ['standard', 'scientific', 'programmer']) {
    const c = calculator();
    c.mode(mode);

    // (2+22)*3 = 72
    c.keys('(2+22)*3=');
    assert.equal(c.display(), '72', `${mode}: (2+22)*3`);
    assert.equal(c.expr(), '(2 + 22) \u00D7 3 =');

    // Multiple sibling bracket groups: (2+3)*(4+5) = 45
    c.keys(['Escape', ...'(2+3)*(4+5)=']);
    assert.equal(c.display(), '45', `${mode}: (2+3)*(4+5)`);

    // Deeply nested brackets: (((1+2)*3)+4)*5 = 65
    c.keys(['Escape', ...'(((1+2)*3)+4)*5=']);
    assert.equal(c.display(), '65', `${mode}: (((1+2)*3)+4)*5`);

    // Deep nested RHS: 2*(3+(4*(5+6))) = 94
    c.keys(['Escape', ...'2*(3+(4*(5+6)))=']);
    assert.equal(c.display(), '94', `${mode}: 2*(3+(4*(5+6)))`);

    // Fully wrapped outer brackets finalize cleanly on =
    c.keys(['Escape', ...'((2+3)*(4+5))=']);
    assert.equal(c.display(), '45', `${mode}: ((2+3)*(4+5))`);
    assert.equal(c.expr(), '((2 + 3) \u00D7 (4 + 5)) =');

    // Implicit multiplication before ( and between )(
    c.keys(['Escape', ...'2(3+4)=']);
    assert.equal(c.display(), '14', `${mode}: 2(3+4)`);

    c.keys(['Escape', ...'(2+3)(4+5)=']);
    assert.equal(c.display(), '45', `${mode}: (2+3)(4+5)`);

    c.keys(['Escape', ...'2+3(4+5)=']);
    assert.equal(c.display(), '29', `${mode}: 2+3(4+5)`);

    // Square bracket key aliases [ and ]
    c.keys(['Escape', ...'[2+22]*3=']);
    assert.equal(c.display(), '72', `${mode}: [2+22]*3`);

    // Negative inside brackets: 2+(-3) = -1 (0xFFFFFFFF / 4294967295 in 32-bit programmer mode)
    c.keys(['Escape', ...'2+(-3)=']);
    assert.equal(c.display(), mode === 'programmer' ? '4294967295' : '-1', `${mode}: 2+(-3)`);
  }

  // LCD bracket nesting depth indicator updates live
  const c = calculator();
  c.keys('((');
  assert.equal(c.parenInd(), '(2');
  c.keys('1+2)');
  assert.equal(c.parenInd(), '(1');
  c.keys('*3)=');
  assert.equal(c.parenInd(), '');
  assert.equal(c.display(), '9');

  // Standard mode keypad includes clickable ( and ) buttons
  c.keys(['Escape']);
  c.button('scientific', 'paren-open');
  c.keys('2+22');
  c.button('scientific', 'paren-close');
  c.keys('*3=');
  assert.equal(c.display(), '72');
});
