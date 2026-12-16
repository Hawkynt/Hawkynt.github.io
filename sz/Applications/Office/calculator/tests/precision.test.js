'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');

// Drive the actual controller through its keyboard, button and menu listeners.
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
    display() { return document.getElementById('display').textContent; }
  };
}

test('given a cleared calculator, dividing by three and multiplying back displays one', () => {
  const c = calculator();
  c.keys('1/3=');
  assert.equal(c.display(), '0.33333333333333');
  c.keys('*3=');
  assert.equal(c.display(), '1');
});

test('negative and directly chained fractions retain calculation precision', () => {
  const c = calculator();
  c.keys(['1', 'F9', '/', '3', '=', '*', '3', '=']);
  assert.equal(c.display(), '-1');
  c.keys(['Escape', ...'1/3*3=']);
  assert.equal(c.display(), '1');
});

test('explicit near-integers and small values are not snapped', () => {
  const c = calculator();
  c.keys('0.99999999999999*1=');
  assert.equal(c.display(), '0.99999999999999');
  c.keys(['Escape', ...'0.00000000000001*1=']);
  assert.equal(Number(c.display()), 1e-14);
});

test('new entries, clear entry, clear and error recovery discard the calculated value', () => {
  const c = calculator();
  c.keys('1/3=2*3=');
  assert.equal(c.display(), '6');
  c.keys(['Escape', ...'1/3=', 'Delete', ...'2*3=']);
  assert.equal(c.display(), '6');
  c.keys(['Escape', ...'1/3=', 'Escape', ...'2*3=']);
  assert.equal(c.display(), '6');
  c.keys(['/','0','=']);
  assert.equal(c.display(), 'Error');
  c.keys('2*3=');
  assert.equal(c.display(), '6');
  c.keys(['Escape', ...'1/3=.2*5=']);
  assert.equal(c.display(), '1');
});

test('memory recall and reciprocal retain the unformatted fraction', () => {
  const c = calculator();
  c.keys('1/3=');
  c.button('memory-store');
  c.keys(['Escape']);
  c.button('memory-recall');
  c.keys('*3=');
  assert.equal(c.display(), '1');
  c.keys(['Escape', '3']);
  c.button('reciprocal');
  c.keys('*3=');
  assert.equal(c.display(), '1');
});

test('negating a result retains precision', () => {
  const c = calculator();
  c.keys(['1', '/', '3', '=', 'F9', '*', '3', '=']);
  assert.equal(c.display(), '-1');
});

test('scientific parentheses and mode switching preserve calculated fractions', () => {
  const c = calculator();
  c.mode('scientific');
  c.keys('3*(1/3)=');
  assert.equal(c.display(), '1');
  c.keys(['Escape', ...'1/3=']);
  c.mode('standard');
  c.keys('*3=');
  assert.equal(c.display(), '1');
});

test('programmer division retains integer semantics and does not leak fractional state', () => {
  const c = calculator();
  c.keys('1/3=');
  c.mode('programmer');
  assert.equal(c.display(), '0');
  c.keys(['Escape', ...'7/2=']);
  assert.equal(c.display(), '3');
  c.mode('standard');
  c.keys('*2=');
  assert.equal(c.display(), '6');
});
