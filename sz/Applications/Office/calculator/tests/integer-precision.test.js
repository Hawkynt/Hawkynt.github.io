'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');

// Exercise the actual keyboard and button handlers against a minimal DOM.
function calculator() {
  function element() {
    return {
      textContent: '', style: {}, dataset: {}, children: [], events: {},
      clientWidth: 250, scrollWidth: 0, classList: { toggle() {} },
      set innerHTML(value) { this.children = []; },
      appendChild(child) { this.children.push(child); },
      setAttribute() {},
      addEventListener(type, handler) { this.events[type] = handler; },
      querySelectorAll() { return this.children.filter(child => child.dataset.action === 'digit'); }
    };
  }
  const elements = new Map();
  const document = {
    ...element(), body: element(), createElement: element,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    querySelector() { return null; }
  };
  let menu;
  const SZ = {
    MenuBar: function(options) { menu = options.onAction; },
    Dialog: { wireAll() {} },
    Dlls: { User32: { EnableVisualStyles() {}, MoveWindow() {}, SetWindowText() {} } }
  };
  vm.runInNewContext(source, { document, SZ }, { filename: 'controller.js' });
  return {
    keys(sequence) {
      for (const key of sequence)
        document.events.keydown({ key, preventDefault() {} });
    },
    button(action, value) {
      const area = document.getElementById('button-area');
      const button = area.children.find(child => child.dataset.action === action &&
        (value === undefined || child.dataset.value === value));
      assert.ok(button, 'missing button: ' + action);
      area.events.pointerdown({ target: { closest() { return button; } }, preventDefault() {} });
    },
    mode(mode) { menu('mode-' + mode); },
    display() { return document.getElementById('display').textContent; }
  };
}

test('given two eight-digit integers, multiplying them shows every digit', () => {
  const c = calculator();
  c.keys('99999999*99999999=');
  assert.equal(c.display(), '9999999800000001');
});

test('negative and beyond-safe-integer operands retain their low digits', () => {
  const c = calculator();
  c.keys(['9', '9', '9', '9', '9', '9', '9', '9', 'F9', ...'*99999999=']);
  assert.equal(c.display(), '-9999999800000001');
  c.keys(['Escape', ...'9007199254740993*1=']);
  assert.equal(c.display(), '9007199254740993');
  c.keys(['Escape', ...'9007199254740993.0*1=']);
  assert.equal(c.display(), '9007199254740993');
});

test('chained integer operations and exact division retain the full product', () => {
  const c = calculator();
  c.keys('99999999*99999999-9999999800000000=');
  assert.equal(c.display(), '1');
  c.keys(['Escape', ...'99999999*99999999=/99999999=']);
  assert.equal(c.display(), '99999999');
});

test('large results round only their scientific display, including exponent carry', () => {
  const c = calculator();
  c.keys('999999999*999999999=');
  assert.equal(c.display(), '9.99999998e+17');
  c.keys('-999999998000000000=');
  assert.equal(c.display(), '1');
  c.keys(['Escape', ...'999999999999999999*1=']);
  assert.equal(c.display(), '1e+18');
});

test('memory, negation, and Standard/Scientific switching retain integer results', () => {
  const c = calculator();
  c.keys('999999999*999999999=');
  c.button('memory-store');
  c.keys(['Escape']);
  c.mode('scientific');
  c.button('memory-recall');
  c.keys(['F9', ...'+999999998000000000=']);
  assert.equal(c.display(), '-1');
  c.keys(['Escape', ...'99999999']);
  c.button('scientific', 'x2');
  c.mode('standard');
  assert.equal(c.display(), '9999999800000001');
});

test('fractions, errors, fresh entries and programmer arithmetic still work', () => {
  const c = calculator();
  c.keys('1.5*2=');
  assert.equal(c.display(), '3');
  c.keys(['Escape', ...'3/2=']);
  assert.equal(c.display(), '1.5');
  c.keys('/0=');
  assert.equal(c.display(), 'Error');
  c.keys('2*3=');
  assert.equal(c.display(), '6');
  c.keys(['Escape', ...'99999999*99999999=', 'Delete', ...'2*4=']);
  assert.equal(c.display(), '8');
  c.mode('programmer');
  c.keys(['Escape', ...'7/2=']);
  assert.equal(c.display(), '3');
});
