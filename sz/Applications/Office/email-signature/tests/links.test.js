'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');

// Drive the actual controller through its form and ribbon callbacks.
function boot() {
  const elements = new Map();
  let action, ready, clipboard, exported, selected;
  function element() {
    const listeners = {};
    return {
      value: '', innerHTML: '', style: {}, classList: { add() {}, remove() {} },
      addEventListener(type, fn) { listeners[type] = fn; },
      fire(type) { listeners[type].call(this); },
      select() { selected = this; }
    };
  }
  function get(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const document = {
    getElementById: get,
    querySelector: () => null,
    querySelectorAll: () => [],
    readyState: 'loading',
    addEventListener(type, fn) { if (type === 'DOMContentLoaded') ready = fn; },
    createElement: element,
    body: { appendChild() {}, removeChild() {} },
    execCommand() { clipboard = selected.value; }
  };
  const window = {
    addEventListener() {},
    SZ: {
      Ribbon: function(options) { action = options.onAction; },
      Dialog: { wireAll() {} },
      Dlls: { ComDlg32: { ExportFile(html) { exported = html; } } }
    }
  };
  vm.runInNewContext(source, { window, document, navigator: {}, URL, setTimeout() {} });
  ready();
  return {
    set(key, value) {
      const field = get('inp-' + key);
      field.value = value;
      field.fire('input');
    },
    value: key => get('inp-' + key).value,
    template: name => action('tpl-' + name),
    preview: () => get('signature-output').innerHTML,
    copyHtml() { action('copy-html'); return clipboard; },
    copyText() { action('copy-text'); return clipboard; },
    exportHtml() { action('export-html'); return exported; },
    hideSocial() {
      const field = get('rb-show-social');
      field.checked = false;
      field.fire('change');
    }
  };
}

function hrefs(html) {
  return [...html.matchAll(/ href="([^"]*)"/g)].map(m => m[1].replace(/&amp;/g, '&'));
}

const templates = ['classic', 'modern', 'compact', 'bold'];
const handles = [
  ['linkedin', ' janedoe ', 'https://www.linkedin.com/in/janedoe'],
  ['twitter', '@jane', 'https://x.com/jane'],
  ['github', 'jane-doe', 'https://github.com/jane-doe'],
  ['instagram', '@jane.doe', 'https://instagram.com/jane.doe'],
  ['facebook', 'jane.doe', 'https://facebook.com/jane.doe'],
  ['youtube', '@jane', 'https://youtube.com/@jane'],
  ['dribbble', 'jane', 'https://dribbble.com/jane'],
  ['behance', 'jane', 'https://behance.net/jane'],
  ['medium', '@jane', 'https://medium.com/@jane'],
  ['twitch', 'jane', 'https://twitch.tv/jane'],
  ['tiktok', 'jane', 'https://tiktok.com/@jane'],
  ['stackoverflow', '123', 'https://stackoverflow.com/users/123'],
  ['mastodon', 'social.example.com/@jane', 'https://social.example.com/@jane'],
  ['discord', 'https://discord.gg/example', 'https://discord.gg/example'],
  ['website', 'example.com', 'https://example.com']
];

for (const template of templates) {
  test(template + ': handles become absolute destinations in preview, copy and export', () => {
    const app = boot();
    for (const [field, input] of handles) app.set(field, input);
    app.template(template);
    const expected = handles.map(row => row[2]).sort();
    for (const html of [app.preview(), app.copyHtml(), app.exportHtml()]) {
      assert.deepEqual([...new Set(hrefs(html))].sort(), expected);
      assert.ok(html.includes('>example.com</a>'));
    }
    const text = app.copyText();
    for (const [, , url] of handles) assert.ok(text.includes(': ' + url), url);
    for (const [field, input] of handles) assert.equal(app.value(field), input);
  });

  test(template + ': full URLs are preserved and escaped, including uppercase schemes', () => {
    const app = boot();
    const linkedin = 'http://www.linkedin.com/company/example?x=1&y=2#team';
    const website = 'HTTPS://example.org/a?x=1&y=2';
    app.set('linkedin', ' ' + linkedin + ' ');
    app.set('twitter', '//twitter.com/jane');
    app.set('website', website);
    app.template(template);
    const html = app.preview();
    assert.deepEqual([...new Set(hrefs(html))].sort(), [linkedin, 'https://twitter.com/jane', website].sort());
    assert.ok(html.includes('x=1&amp;y=2'));
    assert.ok(app.copyText().includes('Web: ' + website));
  });

  test(template + ': empty, unsupported and ambiguous inputs emit no dead links', () => {
    const app = boot();
    app.set('linkedin', 'javascript:alert(1)');
    app.set('twitter', '@');
    app.set('github', 'https://');
    app.set('instagram', '../jane');
    app.set('stackoverflow', 'jane');
    app.set('mastodon', '@jane');
    app.set('discord', 'jane');
    app.set('website', 'data:text/html,test');
    app.template(template);
    assert.deepEqual(hrefs(app.preview()), []);
    assert.equal(app.copyText().trim(), '');
  });
}

test('hiding social icons does not remove plain-text destinations or website links', () => {
  const app = boot();
  app.set('linkedin', 'janedoe');
  app.set('website', 'example.com');
  app.hideSocial();
  assert.deepEqual(hrefs(app.preview()), ['https://example.com']);
  assert.ok(app.copyText().includes('LinkedIn: https://www.linkedin.com/in/janedoe'));
});
