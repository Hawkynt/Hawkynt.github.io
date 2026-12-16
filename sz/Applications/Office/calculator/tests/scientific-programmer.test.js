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
      classList: { toggle() {} }, clientWidth: 400, scrollWidth: 0,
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
    slot(name) {
      const slots = document.getElementById('memory-slots');
      const target = name === 'STO'
        ? { dataset: { slotAction: 'sto' }, closest() { return this; } }
        : { dataset: { slot: name }, closest() { return this; } };
      slots.listeners.pointerdown({ target, preventDefault() {} });
    },
    angle(unit) {
      document.getElementById('angle-toggle').listeners.change({ target: { name: 'angle', value: unit } });
    },
    wordSize(bits) {
      document.getElementById('programmer-selectors').listeners.change({ target: { name: 'wordsize', value: String(bits) } });
    },
    base(radix) {
      document.getElementById('programmer-selectors').listeners.change({ target: { name: 'base', value: String(radix) } });
    },
    buttons() { return document.getElementById('button-area').children; },
    mode(mode) { menuAction('mode-' + mode); },
    display() { return document.getElementById('display').textContent; }
  };
}

test('Scientific mode has no duplicate 1/x or sqrt keys and no dead disabled keys', () => {
  const c = calculator();
  c.mode('scientific');
  const btns = c.buttons();
  const labels = btns.map(b => b.textContent);
  assert.equal(labels.filter(l => l === '1/x').length, 1, 'exactly one 1/x button');
  assert.equal(labels.filter(l => l === '\u221Ax' || l === '\u221A').length, 1, 'exactly one sqrt button');
  assert.equal(new Set(labels).size, labels.length, 'all scientific button labels are unique');
  assert.equal(btns.some(b => b.disabled), false, 'no dead disabled buttons in scientific mode');
});

test('Scientific hyperbolic, area-hyperbolic, log2, 2^x, log_y(x), and GRAD work', () => {
  const c = calculator();
  c.mode('scientific');

  // sinh(0) = 0, cosh(0) = 1, tanh(0) = 0
  c.keys('0');
  c.button('scientific', 'sinh');
  assert.equal(c.display(), '0');
  c.button('scientific', 'cosh');
  assert.equal(c.display(), '1');
  c.keys(['Escape', '0']);
  c.button('scientific', 'tanh');
  assert.equal(c.display(), '0');

  // arsinh(sinh(1.5)) == 1.5, arcosh(cosh(2)) == 2, artanh(tanh(0.5)) == 0.5
  c.keys(['Escape', ...'1.5']);
  c.button('scientific', 'sinh');
  c.button('scientific', 'asinh');
  assert.ok(Math.abs(Number(c.display()) - 1.5) < 1e-12);

  c.keys(['Escape', '2']);
  c.button('scientific', 'cosh');
  c.button('scientific', 'acosh');
  assert.ok(Math.abs(Number(c.display()) - 2) < 1e-12);

  c.keys(['Escape', ...'0.5']);
  c.button('scientific', 'tanh');
  c.button('scientific', 'atanh');
  assert.ok(Math.abs(Number(c.display()) - 0.5) < 1e-12);

  // Domain errors: acosh(0.5) -> Error, atanh(1) -> Error
  c.keys(['Escape', ...'0.5']);
  c.button('scientific', 'acosh');
  assert.equal(c.display(), 'Error');

  c.keys(['Escape', '1']);
  c.button('scientific', 'atanh');
  assert.equal(c.display(), 'Error');

  // log2(8) = 3, 2^5 = 32, log_3(81) = 4
  c.keys(['Escape', '8']);
  c.button('scientific', 'log2');
  assert.equal(c.display(), '3');

  c.keys(['Escape', '5']);
  c.button('scientific', '2x');
  assert.equal(c.display(), '32');

  c.keys(['Escape', ...'81']);
  c.button('operator', 'logbase');
  c.keys('3=');
  assert.equal(c.display(), '4');

  // GRAD angle unit: sin(100 grad) = 1
  c.angle('grad');
  c.keys(['Escape', ...'100']);
  c.button('scientific', 'sin');
  assert.equal(c.display(), '1');
});

test('Scientific cotangent, secant, cosecant and their arcus, hyperbolic, and area-hyperbolic counterparts', () => {
  const c = calculator();
  c.mode('scientific');

  // cot(45 deg) = 1, cot(90 deg) = 0, cot(0 deg) = Error
  c.keys('45');
  c.button('scientific', 'cot');
  assert.ok(Math.abs(Number(c.display()) - 1) < 1e-12);

  c.keys(['Escape', ...'90']);
  c.button('scientific', 'cot');
  assert.equal(c.display(), '0');

  c.keys(['Escape', '0']);
  c.button('scientific', 'cot');
  assert.equal(c.display(), 'Error');

  // sec(60 deg) = 2, sec(0 deg) = 1, sec(90 deg) = Error
  c.keys(['Escape', ...'60']);
  c.button('scientific', 'sec');
  assert.ok(Math.abs(Number(c.display()) - 2) < 1e-12);

  c.keys(['Escape', ...'90']);
  c.button('scientific', 'sec');
  assert.equal(c.display(), 'Error');

  // csc(30 deg) = 2, csc(0 deg) = Error
  c.keys(['Escape', ...'30']);
  c.button('scientific', 'csc');
  assert.ok(Math.abs(Number(c.display()) - 2) < 1e-12);

  c.keys(['Escape', '0']);
  c.button('scientific', 'csc');
  assert.equal(c.display(), 'Error');

  // acot(1) = 45 deg, acot(0) = 90 deg, asec(2) = 60 deg, acsc(2) = 30 deg
  c.keys(['Escape', '1']);
  c.button('scientific', 'acot');
  assert.ok(Math.abs(Number(c.display()) - 45) < 1e-12);

  c.keys(['Escape', '0']);
  c.button('scientific', 'acot');
  assert.ok(Math.abs(Number(c.display()) - 90) < 1e-12);

  c.keys(['Escape', '2']);
  c.button('scientific', 'asec');
  assert.ok(Math.abs(Number(c.display()) - 60) < 1e-12);

  c.keys(['Escape', '2']);
  c.button('scientific', 'acsc');
  assert.ok(Math.abs(Number(c.display()) - 30) < 1e-12);

  // Domain errors: asec(0.5) = Error, acsc(0.5) = Error
  c.keys(['Escape', ...'0.5']);
  c.button('scientific', 'asec');
  assert.equal(c.display(), 'Error');

  // Hyperbolic & area-hyperbolic co-functions: sech(0)=1, coth(0)=Error, csch(0)=Error
  c.keys(['Escape', '0']);
  c.button('scientific', 'sech');
  assert.equal(c.display(), '1');

  c.keys(['Escape', '0']);
  c.button('scientific', 'coth');
  assert.equal(c.display(), 'Error');

  c.keys(['Escape', '0']);
  c.button('scientific', 'csch');
  assert.equal(c.display(), 'Error');

  // Round-trips: arcoth(coth(1.5)) == 1.5, arsech(sech(1.2)) == 1.2, arcsch(csch(1.3)) == 1.3
  c.keys(['Escape', ...'1.5']);
  c.button('scientific', 'coth');
  c.button('scientific', 'acoth');
  assert.ok(Math.abs(Number(c.display()) - 1.5) < 1e-12);

  c.keys(['Escape', ...'1.2']);
  c.button('scientific', 'sech');
  c.button('scientific', 'asech');
  assert.ok(Math.abs(Number(c.display()) - 1.2) < 1e-12);

  c.keys(['Escape', ...'1.3']);
  c.button('scientific', 'csch');
  c.button('scientific', 'acsch');
  assert.ok(Math.abs(Number(c.display()) - 1.3) < 1e-12);

  // Domain errors: acoth(1)=Error, asech(2)=Error, acsch(0)=Error
  c.keys(['Escape', '1']);
  c.button('scientific', 'acoth');
  assert.equal(c.display(), 'Error');

  c.keys(['Escape', '2']);
  c.button('scientific', 'asech');
  assert.equal(c.display(), 'Error');

  c.keys(['Escape', '0']);
  c.button('scientific', 'acsch');
  assert.equal(c.display(), 'Error');
});

test('Scientific memory registers A through F store, recall in expressions, and clear', () => {
  const c = calculator();
  c.mode('scientific');

  // Store 10 -> A, 20 -> B, 3 -> F
  c.keys('10');
  c.slot('STO');
  c.slot('A');

  c.keys(['Escape', ...'20']);
  c.slot('STO');
  c.slot('B');

  c.keys(['Escape', '3']);
  c.slot('STO');
  c.slot('F');

  // Evaluate A + B * F = 10 + 20 * 3 = 70
  c.keys(['Escape']);
  c.slot('A');
  c.keys('+');
  c.slot('B');
  c.keys('*');
  c.slot('F');
  c.keys('=');
  assert.equal(c.display(), '70');

  // STO + MC clears A-F registers
  c.slot('STO');
  c.button('memory-clear');
  c.slot('A');
  assert.equal(c.display(), '0');
  c.slot('F');
  assert.equal(c.display(), '0');
});

test('Programmer NXOR, ARSH, POPCNT, ZCNT, LZCNT, TZCNT, LOCNT, TOCNT, BITREV, BSWAP work across word sizes', () => {
  const c = calculator();
  c.mode('programmer');
  c.wordSize(8);
  c.base(16);

  // NXOR (8-bit): ~(0xF0 ^ 0xCC) & 0xFF = ~(0x3C) & 0xFF = 0xC3
  c.keys('F0');
  c.button('bitwise-binary', 'NXOR');
  c.keys('CC=');
  assert.equal(c.display(), 'C3');

  // ARSH vs RSH (8-bit): 0x80 ARSH 1 = 0xC0, 0x80 RSH 1 = 0x40
  c.keys(['Escape', ...'80']);
  c.button('bitwise-binary', 'ARSH');
  c.keys('1=');
  assert.equal(c.display(), 'C0');

  c.keys(['Escape', ...'80']);
  c.button('bitwise-binary', 'RSH');
  c.keys('1=');
  assert.equal(c.display(), '40');

  // 8-bit 0xE7 = 1110_0111: POPCNT=6, ZCNT=2, LZCNT=0, TZCNT=0, LOCNT=3, TOCNT=3
  c.base(10);
  c.keys(['Escape', ...'231']); // 0xE7
  c.button('bitwise-unary', 'POPCNT');
  assert.equal(c.display(), '6');

  c.keys(['Escape', ...'231']);
  c.button('bitwise-unary', 'ZCNT');
  assert.equal(c.display(), '2');

  c.keys(['Escape', ...'231']);
  c.button('bitwise-unary', 'LOCNT');
  assert.equal(c.display(), '3');

  c.keys(['Escape', ...'231']);
  c.button('bitwise-unary', 'TOCNT');
  assert.equal(c.display(), '3');

  // 8-bit 0x18 = 0001_1000: LZCNT=3, TZCNT=3, LOCNT=0, TOCNT=0
  c.keys(['Escape', ...'24']);
  c.button('bitwise-unary', 'LZCNT');
  assert.equal(c.display(), '3');

  c.keys(['Escape', ...'24']);
  c.button('bitwise-unary', 'TZCNT');
  assert.equal(c.display(), '3');

  // 8-bit 0 -> LZCNT=8, TZCNT=8, POPCNT=0, ZCNT=8
  c.keys(['Escape', '0']);
  c.button('bitwise-unary', 'LZCNT');
  assert.equal(c.display(), '8');
  c.keys(['Escape', '0']);
  c.button('bitwise-unary', 'TZCNT');
  assert.equal(c.display(), '8');

  // BITREV (8-bit): 0xB0 (1011_0000) -> 0x0D (0000_1101)
  c.base(16);
  c.keys(['Escape', ...'B0']);
  c.button('bitwise-unary', 'BITREV');
  assert.equal(c.display(), 'D');

  // BSWAP (32-bit): 0x12345678 -> 0x78563412
  c.wordSize(32);
  c.keys(['Escape', ...'12345678']);
  c.button('bitwise-unary', 'BSWAP');
  assert.equal(c.display(), '78563412');

  // 64-bit QWORD: 0x8000000000000001 -> POPCNT=2, LZCNT=0, TZCNT=0, LOCNT=1, TOCNT=1
  c.wordSize(64);
  c.keys(['Escape', ...'8000000000000001']);
  c.base(10);
  c.button('bitwise-unary', 'POPCNT');
  assert.equal(c.display(), '2');

  c.base(16);
  c.keys(['Escape', ...'8000000000000001']);
  c.button('bitwise-unary', 'BSWAP');
  assert.equal(c.display(), '100000000000080');
});
