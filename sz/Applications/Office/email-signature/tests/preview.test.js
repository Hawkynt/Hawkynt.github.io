'use strict';

// Run: node --test sz/Applications/Office/email-signature/tests/preview.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');
const markup = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sampleName = 'Alex Example';
const sampleEmail = 'alex@example.com';

function boot() {
  const elements = new Map();
  let action, copied, exported, clipboardElement;

  function element() {
    const listeners = {};
    return {
      value: '', checked: true, className: '', innerHTML: '', textContent: '', style: {},
      classList: { add() {}, remove() {} },
      addEventListener(type, handler) { (listeners[type] ||= []).push(handler); },
      fire(type, event = {}) { for (const handler of listeners[type] || []) handler.call(this, event); },
      select() {}
    };
  }

  for (const match of markup.matchAll(/\bid="([^"]+)"/g))
    elements.set(match[1], element());

  const get = id => elements.get(id);
  const window = {
    addEventListener() {},
    SZ: {
      Ribbon: function(options) { action = options.onAction; },
      Dialog: { wireAll() {} },
      Dlls: { ComDlg32: { ExportFile(html) { exported = html; } } }
    }
  };
  const document = {
    readyState: 'complete',
    getElementById: get,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: element,
    body: {
      appendChild(el) { clipboardElement = el; },
      removeChild() { clipboardElement = null; }
    },
    execCommand(command) {
      assert.equal(command, 'copy');
      copied = clipboardElement.value;
    }
  };
  class FileReader {
    readAsDataURL(file) { this.onload({ target: { result: file.data } }); }
  }
  vm.runInNewContext(source, {
    URL,
    window, document, navigator: {}, FileReader,
    requestAnimationFrame: callback => callback(),
    setTimeout() {}
  });

  return {
    get,
    html: () => get('signature-output').innerHTML,
    from: () => get('mock-from').textContent,
    input(id, value, event = 'input') {
      get(id).value = value;
      get(id).fire(event);
    },
    toggle(id, checked) {
      get(id).checked = checked;
      get(id).fire('change');
    },
    action: name => action(name),
    copy(name) { action(name); return copied; },
    export() { action('export-html'); return exported; }
  };
}

function assertSample(html) {
  assert.match(html, /Sample signature/);
  assert.ok(html.includes(sampleName));
  assert.ok(html.includes(sampleEmail));
}

function assertNoSample(html) {
  assert.doesNotMatch(html, /Sample signature|Alex Example|alex@example\.com/);
}

test('given a fresh form, each selected template shows a labelled example without filling inputs', () => {
  const app = boot();
  assertSample(app.html());
  const layouts = {
    classic: 'border-left:3px solid',
    modern: 'border-top:2px solid',
    compact: '<strong style="color:',
    bold: 'background-color:'
  };
  for (const [template, marker] of Object.entries(layouts)) {
    app.input('inp-template', template, 'change');
    assertSample(app.html());
    assert.ok(app.html().includes(marker), template);
    assert.equal(app.get('inp-name').value, '');
    assert.equal(app.get('inp-email').value, '');
  }
  app.input('inp-accent-hex', '#123456');
  assertSample(app.html());
  assert.ok(app.html().includes('#123456'));
  assert.equal(app.from(), 'you@example.com');
});

test('given an example, real input replaces it; clearing or resetting restores it', () => {
  const app = boot();
  app.input('inp-name', 'Real Person');
  assertNoSample(app.html());
  assert.ok(app.html().includes('Real Person'));
  assert.equal(app.from(), 'Real Person');
  app.input('inp-name', '   ');
  assertSample(app.html());
  app.input('inp-email', 'real@example.org');
  assertNoSample(app.html());
  assert.ok(app.html().includes('real@example.org'));
  app.action('new');
  assertSample(app.html());
  assert.equal(app.get('inp-email').value, '');
  assert.equal(app.from(), 'you@example.com');
});

test('social-only and photo-only signatures are real, even when hidden', () => {
  const app = boot();
  app.input('inp-github', 'https://example.org/profile');
  assertNoSample(app.html());
  assert.ok(app.html().includes('https://example.org/profile'));
  app.toggle('rb-show-social', false);
  assertNoSample(app.html());
  app.input('inp-github', '');
  assertSample(app.html());

  const photo = 'data:image/png;base64,AAAA';
  app.get('photo-input').files = [{ type: 'image/png', data: photo }];
  app.get('photo-input').fire('change');
  assertNoSample(app.html());
  assert.ok(app.html().includes(photo));
  app.toggle('rb-show-photo', false);
  assertNoSample(app.html());
  app.get('btn-remove-photo').fire('pointerdown');
  assertSample(app.html());
});

test('copy and export use actual signature data, never the displayed example', () => {
  const app = boot();
  for (const template of ['classic', 'modern', 'compact', 'bold']) {
    app.input('inp-template', template, 'change');
    assertSample(app.html());
    assertNoSample(app.copy('copy-html'));
    assert.equal(app.copy('copy-text').trim(), '');
    assertNoSample(app.export());
  }
  app.input('inp-name', 'Real Person');
  for (const result of [app.copy('copy-html'), app.copy('copy-text'), app.export()]) {
    assertNoSample(result);
    assert.ok(result.includes('Real Person'));
  }
});
