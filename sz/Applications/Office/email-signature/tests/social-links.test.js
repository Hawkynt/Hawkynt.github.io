'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../controller.js'), 'utf8');
const profiles = [
  ['linkedin', 'LinkedIn'], ['twitter', 'Twitter / X'], ['github', 'GitHub'],
  ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'],
  ['mastodon', 'Mastodon'], ['discord', 'Discord'], ['stackoverflow', 'Stack Overflow'],
  ['dribbble', 'Dribbble'], ['behance', 'Behance'], ['medium', 'Medium'],
  ['twitch', 'Twitch'], ['tiktok', 'TikTok']
];

function launch() {
  const elements = new Map();
  let action, clipboard, plainText, exported;
  function element(id) {
    if (!elements.has(id)) {
      const events = {};
      elements.set(id, {
        value: '', checked: true, style: {}, classList: { add() {}, remove() {} },
        addEventListener(name, fn) { events[name] = fn; },
        fire(name) { events[name].call(this); }
      });
    }
    return elements.get(id);
  }

  vm.runInNewContext(source, {
    document: {
      getElementById: element, querySelector: () => null, querySelectorAll: () => [],
      readyState: 'complete'
    },
    window: {
      addEventListener() {},
      SZ: {
        Ribbon: function(options) { action = options.onAction; },
        Dialog: { wireAll() {} },
        Dlls: { ComDlg32: { ExportFile(html) { exported = html; } } }
      }
    },
    requestAnimationFrame: fn => fn(),
    setTimeout() {},
    URL,
    Blob,
    ClipboardItem: function(items) { this.items = items; },
    navigator: { clipboard: {
      write(items) { clipboard = items[0].items; return Promise.resolve(); },
      writeText(text) { plainText = text; return Promise.resolve(); }
    } }
  });

  return {
    fill(id, value) { element('inp-' + id).value = value; element('inp-' + id).fire('input'); },
    template(name) { action('tpl-' + name); },
    showSocial(checked) { element('rb-show-social').checked = checked; element('rb-show-social').fire('change'); },
    preview() { return element('signature-output').innerHTML; },
    async copyHtml() { action('copy-html'); return clipboard['text/html'].text(); },
    copyText() { action('copy-text'); return plainText; },
    exportHtml() { action('export-html'); return exported; }
  };
}

function socialAnchors(html) {
  return [...html.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)]
    .filter(match => !match[1].startsWith('mailto:'))
    .map(match => [match[1], match[2]]);
}

for (const template of ['classic', 'modern', 'compact', 'bold']) {
  test(template + ': populated social profiles are visible text links in preview, clipboard and export', async () => {
    const app = launch();
    app.template(template);
    app.fill('accent-hex', '#235689');
    for (const [key] of profiles)
      app.fill(key, 'https://example.test/' + key + '?a=1&b=2');
    const expected = profiles.map(([key, label]) => ['https://example.test/' + key + '?a=1&amp;b=2', label]);
    const preview = app.preview();
    assert.deepEqual(socialAnchors(preview), template === 'bold' ? expected.concat(expected) : expected);
    assert.doesNotMatch(preview, /<img\b|<svg\b|cdn\.simpleicons\.org/i);
    const colors = template === 'bold' ? ['#ffffff', '#235689'] : [template === 'compact' ? '#888888' : '#235689'];
    const styles = [...preview.matchAll(/<a href="[^"]*"[^>]*style="([^"]*)"/g)].map(match => match[1]);
    assert.equal(styles.length, expected.length * colors.length);
    for (const [i, style] of styles.entries())
      assert.ok(style.includes('color:' + colors[Math.floor(i / expected.length)] + ';'), style);
    assert.equal(await app.copyHtml(), preview);
    assert.ok(app.exportHtml().includes(preview));
    for (const [key, label] of profiles)
      assert.ok(app.copyText().includes(label + ': https://example.test/' + key + '?a=1&b=2'));
  });

  test(template + ': blank profiles and hidden social links do not appear in HTML', () => {
    const app = launch();
    app.template(template);
    assert.deepEqual(socialAnchors(app.preview()), []);
    app.fill('github', 'https://example.test/github');
    assert.equal(socialAnchors(app.preview()).length, template === 'bold' ? 2 : 1);
    app.showSocial(false);
    assert.deepEqual(socialAnchors(app.preview()), []);
    assert.doesNotMatch(app.exportHtml(), /example\.test\/github|simpleicons/i);
    assert.ok(app.copyText().includes('GitHub: https://example.test/github'));
    app.showSocial(true);
    assert.equal(socialAnchors(app.preview()).length, template === 'bold' ? 2 : 1);
  });
}
