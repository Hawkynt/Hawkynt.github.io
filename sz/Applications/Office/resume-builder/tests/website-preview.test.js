'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Load the actual preview renderer without booting the desktop services.
const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');
const start = source.indexOf('  function escapeHtml(');
const boot = source.lastIndexOf('  init();');
assert.ok(start >= 0 && boot >= 0);
const renderer = source.slice(0, boot) + '  window.renderWebsitePreview = (website, previewLayout) => {\n' +
  '    currentData = { personalInfo: { website } };\n' +
  '    currentTemplate = { previewLayout, sections: [] };\n' +
  '    return renderPreviewHtml();\n' +
  '  };\n})();';

const element = { addEventListener() {} };
const window = { SZ: { MenuBar: function() {} } };
const document = {
  getElementById: () => element,
  querySelectorAll: () => [],
  addEventListener() {}
};
vm.runInNewContext(renderer, { window, document, URL }, { filename: 'controller.js' });

const preview = (value, layout = 'single-column') => window.renderWebsitePreview(value, layout);

test('given a bare Website domain, when the preview renders, then its href is absolute HTTPS', () => {
  for (const layout of ['single-column', 'sidebar-left', 'dense-serif', 'accent-bar', 'clean-tight']) {
    assert.ok(preview('example.com/jane', layout).includes('<a href="https://example.com/jane">example.com/jane</a>'), layout);
  }
  assert.ok(preview('www.example.com').includes('href="https://www.example.com"'));
});

test('given a bare domain with a query and fragment, then the destination and label are escaped', () => {
  assert.ok(preview('example.com/jane?a=1&b=2#bio').includes(
    '<a href="https://example.com/jane?a=1&amp;b=2#bio">example.com/jane?a=1&amp;b=2#bio</a>'));
});

test('given an explicit scheme, then the preview does not prepend HTTPS', () => {
  for (const value of ['https://example.com/jane', 'http://example.com', 'HTTPS://example.com'])
    assert.ok(preview(value).includes('href="' + value + '"'), value);
});

test('given non-domain values, then the preview does not manufacture an HTTPS destination', () => {
  for (const value of ['/relative', './relative', '../relative', '#bio', '//example.com', 'not a domain', ''])
    assert.ok(!preview(value).includes('href="https://'), value);
});
