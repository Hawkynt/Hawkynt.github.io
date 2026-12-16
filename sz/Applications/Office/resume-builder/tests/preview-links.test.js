'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Minimal DOM and desktop services; run the actual editor, parser and preview.
function boot() {
  const elements = new Map();
  function element() {
    const listeners = {};
    return {
      children: [], style: {}, dataset: {}, value: '',
      classList: { add() {}, remove() {}, toggle() {} },
      set innerHTML(value) { this.html = value; this.children = []; },
      get innerHTML() { return this.html || ''; },
      appendChild(child) { this.children.push(child); },
      setAttribute() {},
      removeAttribute() {},
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      fire(type, event = {}) { for (const fn of listeners[type] || []) fn(event); }
    };
  }
  const document = Object.assign(element(), {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
    createElement: element,
    querySelectorAll: () => []
  });
  const window = { SZ: {
    MenuBar: function() {},
    Dlls: {
      User32: { EnableVisualStyles() {}, SetWindowText() {}, SetCloseGuard() {} },
      Kernel32: { GetCommandLine: () => ({}) }
    }
  } };
  const ctx = vm.createContext({
    window, document, URL,
    localStorage: { getItem: () => null },
    FileReader: class {
      readAsText(file) { this.result = file.content; this.onload(); }
    }
  });
  for (const file of ['templates.js', 'parser.js', 'controller.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), ctx, { filename: file });

  const el = id => document.getElementById(id);
  function find(node, predicate) {
    if (predicate(node)) return node;
    for (const child of node.children) {
      const match = find(child, predicate);
      if (match) return match;
    }
  }
  return {
    selectTechnical() {
      el('template-select').value = 'technical';
      el('template-select').fire('change');
      el('wizard-next').fire('click');
    },
    type(label, value) {
      const input = find(el('wizard-step-container'), node => node.placeholder === label);
      assert.ok(input, 'Missing input: ' + label);
      input.value = value;
      input.fire('input');
    },
    importFile(content) {
      document.fire('drop', {
        preventDefault() {},
        dataTransfer: { files: [{ name: 'resume.md', content }] }
      });
    },
    preview: () => el('preview-content').innerHTML
  };
}

function hrefs(html) {
  return Array.from(html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g), match => match[1]);
}

test('given typed contact links, when the preview updates, only allowed schemes are clickable', () => {
  const app = boot();
  app.selectTechnical();
  for (const value of [
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' \tjavascript:alert(1)',
    'java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)',
    'data:text/html,example', 'vbscript:example', 'file:///example', 'ftp://example.org',
    '//example.org', '/relative', '#fragment', 'https://',
    'javascript&#58;alert(1)', 'javascript:alert(1)" <b>unsafe</b>'
  ]) {
    for (const field of ['Website', 'LinkedIn', 'GitHub']) app.type(field, value);
    assert.deepEqual(hrefs(app.preview()), [], JSON.stringify(value));
  }
  assert.ok(app.preview().includes('&lt;b&gt;unsafe&lt;/b&gt;'));
  app.type('Website', '');
  app.type('LinkedIn', 'example.org');
  app.type('GitHub', 'example.org');
  assert.deepEqual(hrefs(app.preview()), []);

  app.type('Website', 'HTTP://example.org/?a=1&b=2');
  app.type('LinkedIn', 'https://example.org/profile');
  app.type('GitHub', 'mailto:contact@example.org');
  app.type('Email', 'person@example.org');
  assert.deepEqual(hrefs(app.preview()), [
    'mailto:person@example.org', 'HTTP://example.org/?a=1&amp;b=2',
    'https://example.org/profile', 'mailto:contact@example.org'
  ]);
  assert.match(app.preview(), />LinkedIn<\/a>/);
  assert.match(app.preview(), />GitHub<\/a>/);
});

test('given an imported Markdown resume, when it renders, unsafe project and contact links are inert', () => {
  const app = boot();
  app.selectTechnical();
  app.importFile([
    '# Example', '- Website: javascript:alert(1)', '- LinkedIn: java\tscript:alert(1)',
    '- GitHub: data:text/html,example', '## Projects', '### Unsafe',
    '- URL: javascript:alert(1)', '### Relative', '- URL: //example.org',
    '### Safe', '- URL: https://example.org/?a=1&b=2'
  ].join('\n'));
  assert.deepEqual(hrefs(app.preview()), ['https://example.org/?a=1&amp;b=2']);
  assert.ok(app.preview().includes('javascript:alert(1)'));
  // Import retains the original field value rather than silently deleting it.
  app.type('Website', 'https://example.org');
  assert.deepEqual(hrefs(app.preview()), ['https://example.org', 'https://example.org/?a=1&amp;b=2']);
});
