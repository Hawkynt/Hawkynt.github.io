'use strict';

// Run: node sz/Applications/Office/resume-builder/tests/contact-validation.test.js
const assert = require('node:assert/strict');

class Element {
  constructor(tagName = 'div') {
    this.tagName = tagName;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.listeners = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
    this.value = '';
    this.textContent = '';
  }
  set innerHTML(value) { this.children = []; this.html = value; }
  get innerHTML() { return this.html || ''; }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  dispatch(type) {
    for (const handler of this.listeners[type] || [])
      handler({ target: this, stopPropagation() {}, preventDefault() {} });
  }
}

const elements = new Map();
function byId(id) {
  if (!elements.has(id)) elements.set(id, new Element());
  return elements.get(id);
}
function descendants(root) {
  return root.children.flatMap(child => [child, ...descendants(child)]);
}
function find(root, predicate) {
  const match = descendants(root).find(predicate);
  assert.ok(match, 'Expected rendered control');
  return match;
}
let menu;
global.window = global;
global.document = {
  getElementById: byId,
  createElement: tag => new Element(tag),
  querySelectorAll: () => [],
  querySelector: () => null,
  addEventListener() {}
};
global.localStorage = { getItem: () => null };
window.SZ = {
  MenuBar: class { constructor(options) { menu = options.onAction; } },
  Dlls: {
    User32: { EnableVisualStyles() {}, SetWindowText() {}, SetCloseGuard() {} },
    Kernel32: { GetCommandLine: () => ({}) }
  }
};
require('../templates.js');
require('../controller.js');

const wizard = byId('wizard-step-container');
const form = byId('form-sections');
const template = byId('template-select');

function edit(input, value) {
  input.value = value;
  input.dispatch('input');
}
function field(root, placeholder) {
  return find(root, e => e.tagName === 'input' && e.placeholder === placeholder);
}
function checkState(root, input, invalid) {
  assert.equal(input.getAttribute('aria-invalid') === 'true', invalid);
  const hintId = input.getAttribute('aria-describedby');
  assert.ok(hintId, 'Each validated field has an associated hint');
  const hint = find(root, e => e.id === hintId);
  assert.equal(hint.style.display !== 'none', invalid);
  if (invalid) assert.match(hint.textContent, /example/i);
}
function checkField(root, input, type, invalidValues, validValues) {
  assert.equal(input.type, type);
  checkState(root, input, false);
  for (const value of invalidValues) {
    edit(input, value);
    assert.equal(input.value, value, 'Invalid draft is retained');
    checkState(root, input, true);
  }
  for (const value of validValues) {
    edit(input, value);
    checkState(root, input, false);
  }
  edit(input, invalidValues[0]);
  checkState(root, input, true);
  edit(input, '');
  checkState(root, input, false);
}

const badEmails = ['not-an-email', 'a@', 'a@-example.com', 'a@example.com,b@example.com', 'a b@example.com'];
const goodEmails = ['first.last+tag@example.com', 'a@sub.example.org', 'a@localhost'];
const badUrls = ['example.com', '/relative', 'https://', 'https://bad host.example', 'javascript:alert(1)', 'https://:80', 'https://example.com:99999'];
const goodUrls = ['https://example.com', 'http://localhost:8080/path?q=1#part', 'https://例え.テスト/path'];

function checkPersonal(root) {
  checkField(root, field(root, 'Email'), 'email', badEmails, goodEmails);
  for (const name of ['Website', 'LinkedIn', 'GitHub'])
    checkField(root, field(root, name), 'url', badUrls, goodUrls);
  const name = field(root, 'Name');
  edit(name, 'not-an-email');
  assert.equal(name.type, 'text');
  assert.equal(name.getAttribute('aria-invalid'), null);
}

function checkCard(root, buttonText, placeholder, type, invalidValues, validValues) {
  find(root, e => e.tagName === 'button' && e.textContent === buttonText).dispatch('click');
  const input = field(root, placeholder);
  checkField(root, input, type, invalidValues, validValues);
  edit(input, invalidValues[0]);
  checkState(root, input, true);
  find(root, e => e.tagName === 'button' && e.textContent === buttonText).dispatch('click');
  const fields = descendants(root).filter(e => e.tagName === 'input' && e.placeholder === placeholder);
  assert.equal(fields.length, 2);
  assert.notEqual(fields[0].getAttribute('aria-describedby'), fields[1].getAttribute('aria-describedby'));
  checkState(root, fields[0], true);
  checkState(root, fields[1], false);
}

// Given the wizard, all four personal contact fields validate as they are edited.
byId('wizard-next').dispatch('click');
checkPersonal(wizard);
const email = field(wizard, 'Email');
edit(email, 'broken');
// When leaving and returning to the field, its stored invalid state is restored.
byId('wizard-next').dispatch('click');
byId('wizard-back').dispatch('click');
checkState(wizard, field(wizard, 'Email'), true);

// When switching to form mode, the same draft is invalid; correction clears it.
menu('view-form');
checkState(form, field(form, 'Email'), true);
edit(field(form, 'Email'), 'person@example.com');
checkState(form, field(form, 'Email'), false);
menu('undo');
assert.equal(field(form, 'Email').value, 'broken');
checkState(form, field(form, 'Email'), true);
menu('redo');
checkState(form, field(form, 'Email'), false);
edit(field(form, 'Email'), '');
checkPersonal(form);

// Given repeated fields, validation stays associated with the correct card.
const section = (root, title) => find(root, e => e.className === 'form-fieldset' && e.children[0].innerHTML.includes(title));
checkCard(section(form, 'Certifications'), '+ Add certification', 'URL', 'url', badUrls, goodUrls);
checkCard(section(form, 'References'), '+ Add reference', 'Email', 'email', badEmails, goodEmails);

// Given another template containing projects, project links follow the same rules.
template.value = 'technical';
template.dispatch('change');
checkCard(section(form, 'Projects'), '+ Add project', 'URL', 'url', badUrls, goodUrls);

console.log('Resume contact validation scenarios passed.');
