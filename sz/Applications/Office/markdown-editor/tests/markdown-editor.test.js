'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const parser = require('../markdown-parser.js');
const { markdownToHtml } = parser;

const appDir = path.resolve(__dirname, '..');
const indexHtml = fs.readFileSync(path.join(appDir, 'index.html'), 'utf8');
const controllerSrc = fs.readFileSync(path.join(appDir, 'controller.js'), 'utf8');

function stripTags(html) {
  return html.replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

describe('Markdown parser (#168-#181)', () => {
  it('#168 renders nested lists as nested ul/ol inside parent li', () => {
    const html = markdownToHtml('- a\n  - nested');
    assert.equal(html, '<ul><li>a<ul><li>nested</li></ul></li></ul>');

    const mixed = markdownToHtml('1. first\n   - child a\n   - child b\n2. second');
    assert.equal(mixed, '<ol><li>first<ul><li>child a</li><li>child b</li></ul></li><li>second</li></ol>');

    const deep = markdownToHtml('- top\n  - mid\n    - leaf');
    assert.equal(deep, '<ul><li>top<ul><li>mid<ul><li>leaf</li></ul></li></ul></li></ul>');
  });

  it('#169 renders GFM task lists as checkboxes', () => {
    const html = markdownToHtml('- [ ] task\n- [x] done\n- [X] also done');
    assert.match(html, /<input type="checkbox" disabled>/);
    assert.match(html, /<input type="checkbox" checked disabled>/);
    assert.ok(!html.includes('[ ]'), 'unchecked brackets should not be literal');
    assert.ok(!html.includes('[x]'), 'checked brackets should not be literal');
    assert.ok(!html.includes('[X]'), 'uppercase checked brackets should not be literal');
    assert.ok(html.includes('task'));
    assert.ok(html.includes('done'));
    assert.ok(html.includes('also done'));
  });

  it('#170 keeps CommonMark lazy continuation lines inside the same list item', () => {
    const html = markdownToHtml('- item\ncontinued');
    assert.equal(html, '<ul><li>item\ncontinued</li></ul>');

    const multi = markdownToHtml('- item one\n  indented\nlazy line\n- item two');
    assert.equal(multi, '<ul><li>item one\nindented\nlazy line</li><li>item two</li></ul>');
  });

  it('#171 preserves ordered list start numbers', () => {
    const html = markdownToHtml('3. three\n4. four');
    assert.equal(html, '<ol start="3"><li>three</li><li>four</li></ol>');

    const defaultStart = markdownToHtml('1. one\n2. two');
    assert.equal(defaultStart, '<ol><li>one</li><li>two</li></ol>');

    const zeroStart = markdownToHtml('0. zero\n1. one');
    assert.equal(zeroStart, '<ol start="0"><li>zero</li><li>one</li></ol>');
  });

  it('#172 keeps soft line breaks and trailing-space/backslash hard breaks in one paragraph', () => {
    const soft = markdownToHtml('para line one\nline two');
    assert.equal(soft, '<p>para line one\nline two</p>');

    const hardSpaces = markdownToHtml('line1  \nline2');
    assert.equal(hardSpaces, '<p>line1<br>\nline2</p>');

    const hardSlash = markdownToHtml('line1\\\nline2');
    assert.equal(hardSlash, '<p>line1<br>\nline2</p>');

    const twoParas = markdownToHtml('para one\n\npara two');
    assert.equal(twoParas, '<p>para one</p>\n<p>para two</p>');
  });

  it('#173 honours CommonMark backslash escapes outside code', () => {
    assert.equal(markdownToHtml('\\*not italic\\*'), '<p>*not italic*</p>');
    assert.equal(markdownToHtml('\\_not italic\\_'), '<p>_not italic_</p>');
    assert.equal(markdownToHtml('\\`not code\\`'), '<p>`not code`</p>');
    assert.equal(markdownToHtml('\\[not a link](http://example.com)'), '<p>[not a link](http://example.com)</p>');
    // Inside code spans, backslashes stay literal
    assert.equal(markdownToHtml('`\\*`'), '<p><code>\\*</code></p>');
  });

  it('#174 does not turn intraword underscores into emphasis', () => {
    assert.equal(markdownToHtml('foo_bar_baz'), '<p>foo_bar_baz</p>');
    assert.equal(markdownToHtml('foo__bar__baz'), '<p>foo__bar__baz</p>');
    assert.equal(markdownToHtml('my_var_name and another_var_name'), '<p>my_var_name and another_var_name</p>');
    // Word-boundary underscores still emphasize
    assert.equal(markdownToHtml('_italic_ and __bold__'), '<p><em>italic</em> and <strong>bold</strong></p>');
    // Intraword asterisks still emphasize per CommonMark
    assert.equal(markdownToHtml('foo*bar*baz'), '<p>foo<em>bar</em>baz</p>');
  });

  it('#175 supports setext headings (= for h1, - for h2)', () => {
    assert.equal(markdownToHtml('Heading\n======='), '<h1>Heading</h1>');
    assert.equal(markdownToHtml('Subheading\n-------'), '<h2>Subheading</h2>');
    assert.equal(markdownToHtml('Multi\nline\n==='), '<h1>Multi\nline</h1>');
    // Standalone --- remains a horizontal rule
    assert.equal(markdownToHtml('---'), '<hr>');
    assert.equal(markdownToHtml('para\n\n---'), '<p>para</p>\n<hr>');
  });

  it('#176 supports 4-space indented code blocks', () => {
    assert.equal(markdownToHtml('    code block'), '<pre><code>code block</code></pre>');
    assert.equal(markdownToHtml('    line 1\n    line 2'), '<pre><code>line 1\nline 2</code></pre>');
    assert.equal(markdownToHtml('    <b>not html</b>'), '<pre><code>&lt;b&gt;not html&lt;/b&gt;</code></pre>');
    // Indented line cannot interrupt a paragraph per CommonMark
    assert.equal(markdownToHtml('paragraph\n    not code'), '<p>paragraph\nnot code</p>');
  });

  it('#177 supports tilde code fences', () => {
    const html = markdownToHtml('~~~\nconst a = 1;\n~~~');
    assert.equal(html, '<pre><code>const a = 1;</code></pre>');

    const nested = markdownToHtml('~~~\n```js\nhello\n```\n~~~');
    assert.equal(nested, '<pre><code>```js\nhello\n```</code></pre>');
  });

  it('#178 preserves code fence language class and highlights safely', () => {
    const html = markdownToHtml('```js\nconst x = 42;\n```');
    assert.match(html, /^<pre><code class="language-js">[\s\S]*<\/code><\/pre>$/);
    assert.equal(stripTags(html), 'const x = 42;');
    assert.match(html, /class="hl-kw"/);
    assert.match(html, /class="hl-num"/);

    const tildeLang = markdownToHtml('~~~python\ndef f(): return "ok"\n~~~');
    assert.match(tildeLang, /^<pre><code class="language-python">[\s\S]*<\/code><\/pre>$/);
    assert.equal(stripTags(tildeLang), 'def f(): return "ok"');

    // XSS in code fence info string and body
    const xss = markdownToHtml('```js" onclick="alert(1)\n<script>alert(1)</script>\n```');
    assert.ok(!xss.includes('<script>'));
    assert.ok(!xss.includes('onclick='));
  });

  it('#179 supports autolinks for URLs and emails while blocking unsafe schemes', () => {
    const http = markdownToHtml('<http://auto.link>');
    assert.match(http, /<a href="http:\/\/auto\.link"[^>]*>http:\/\/auto\.link<\/a>/);

    const https = markdownToHtml('See <https://example.com/a?b=1&c=2>.');
    assert.match(https, /<a href="https:\/\/example\.com\/a\?b=1&amp;c=2"[^>]*>https:\/\/example\.com\/a\?b=1&amp;c=2<\/a>/);

    const mail = markdownToHtml('<user@example.com>');
    assert.equal(mail, '<p><a href="mailto:user@example.com">user@example.com</a></p>');

    const unsafe = markdownToHtml('<javascript:alert(1)>');
    assert.ok(!unsafe.includes('<a '));
    assert.equal(unsafe, '<p>&lt;javascript:alert(1)&gt;</p>');
  });

  it('#180 applies GFM table column alignment', () => {
    const md = '| a | b | c | d |\n|:--|--:|:--:|---|\n| 1 | 2 | 3 | 4 |';
    const html = markdownToHtml(md);
    assert.equal(
      html,
      '<table><thead><tr>' +
        '<th style="text-align:left">a</th>' +
        '<th style="text-align:right">b</th>' +
        '<th style="text-align:center">c</th>' +
        '<th>d</th>' +
      '</tr></thead><tbody><tr>' +
        '<td style="text-align:left">1</td>' +
        '<td style="text-align:right">2</td>' +
        '<td style="text-align:center">3</td>' +
        '<td>4</td>' +
      '</tr></tbody></table>'
    );
  });

  it('#181 parses link and image titles into title attribute instead of href', () => {
    const link = markdownToHtml('[a](http://b.c "title")');
    assert.equal(link, '<p><a href="http://b.c" title="title" target="_blank" rel="noopener noreferrer">a</a></p>');

    const singleQuote = markdownToHtml("[a](http://b.c 'single title')");
    assert.equal(singleQuote, '<p><a href="http://b.c" title="single title" target="_blank" rel="noopener noreferrer">a</a></p>');

    const img = markdownToHtml('![alt](https://b.c/x.png "img title")');
    assert.equal(img, '<p><img src="https://b.c/x.png" alt="alt" title="img title"></p>');

    const unsafe = markdownToHtml('[bad](javascript:alert(1) "t")');
    assert.match(unsafe, /href="#"/);
    assert.ok(!unsafe.includes('javascript:'));

    const parens = markdownToHtml('[wiki](https://en.wikipedia.org/wiki/Foo_(bar) "Wiki")');
    assert.equal(parens, '<p><a href="https://en.wikipedia.org/wiki/Foo_(bar)" title="Wiki" target="_blank" rel="noopener noreferrer">wiki</a></p>');
  });

  it('handles adversarial edge cases safely (html escaping, nested constructs, spacing)', () => {
    // Bare < and unclosed quotes in html code fence must still be escaped
    const htmlFence = markdownToHtml('```html\nif (a < 5 && b > "unclosed)\n```');
    assert.ok(!htmlFence.includes('< 5'), 'bare < must be escaped');
    assert.equal(stripTags(htmlFence), 'if (a < 5 && b > "unclosed)');

    // Nested task list
    const nestedTask = markdownToHtml('- [ ] parent\n  - [x] child');
    assert.match(nestedTask, /<li class="task-list-item"><input type="checkbox" disabled> parent<ul><li class="task-list-item"><input type="checkbox" checked disabled> child<\/li><\/ul><\/li>/);

    // Escaped backslash before emphasis
    assert.equal(markdownToHtml('\\\\*italic*'), '<p>\\<em>italic</em></p>');

    // Spaces around * are not emphasis
    assert.equal(markdownToHtml('a * b * c'), '<p>a * b * c</p>');

    // Intraword underscore mixed with real emphasis
    assert.equal(markdownToHtml('foo_bar_baz and _real_'), '<p>foo_bar_baz and <em>real</em></p>');

    // Table with empty cells and escaped pipe
    const tbl = markdownToHtml('| a | b |\n|---|---|\n|  | x \\| y |');
    assert.equal(tbl, '<table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td></td><td>x | y</td></tr></tbody></table>');
  });
});

describe('Markdown Editor toolbar and shortcuts (#182)', () => {
  it('exposes all required Markdown actions on the Home ribbon tab', () => {
    const homeMatch = /id="ribbon-home"[\s\S]*?<!-- Insert Tab -->/.exec(indexHtml);
    assert.ok(homeMatch, 'Home ribbon panel exists');
    const homePanel = homeMatch[0];
    const requiredActions = [
      'insert-heading',
      'insert-bold',
      'insert-italic',
      'insert-strikethrough',
      'insert-code',
      'insert-link',
      'insert-image',
      'insert-list',
      'insert-olist',
      'insert-task-list',
      'insert-blockquote',
      'insert-code-block',
      'insert-table',
      'insert-hr'
    ];
    for (const action of requiredActions) {
      assert.ok(
        homePanel.includes('data-action="' + action + '"'),
        'Home ribbon missing action: ' + action
      );
    }
  });

  it('executes formatting actions and Ctrl+B/I/K shortcuts on the current selection', () => {
    const listeners = {};
    const docListeners = {};
    let ribbonHandler = null;

    const sourceEl = {
      value: 'hello world',
      selectionStart: 0,
      selectionEnd: 5,
      style: {},
      focused: false,
      setRangeText(replacement, start, end, mode) {
        this.value = this.value.slice(0, start) + replacement + this.value.slice(end);
        if (mode === 'select') {
          this.selectionStart = start;
          this.selectionEnd = start + replacement.length;
        } else {
          this.selectionStart = start + replacement.length;
          this.selectionEnd = start + replacement.length;
        }
      },
      setSelectionRange(start, end) {
        this.selectionStart = start;
        this.selectionEnd = end;
      },
      select() {
        this.selectionStart = 0;
        this.selectionEnd = this.value.length;
      },
      focus() { this.focused = true; },
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      dispatchEvent(ev) {
        for (const fn of (listeners[ev.type] || []))
          fn(ev);
      }
    };

    const previewEl = { innerHTML: '', style: {} };
    const statusPos = { textContent: '' };
    const statusWords = { textContent: '' };
    const rbZoomSlider = { value: '100', addEventListener() {} };
    const rbZoomValue = { textContent: '100%' };
    const dummyEl = { addEventListener() {}, className: '', style: {} };

    const elements = {
      source: sourceEl,
      preview: previewEl,
      'split-container': dummyEl,
      splitter: dummyEl,
      'status-pos': statusPos,
      'status-words': statusWords,
      'rb-zoom-slider': rbZoomSlider,
      'rb-zoom-value': rbZoomValue,
      'status-zoom-ctrl': dummyEl
    };

    const sandbox = {
      SZ: {
        Dlls: {
          User32: { SetWindowText() {}, RegisterWindowProc() {}, DestroyWindow() {}, MessageBox() {} },
          Kernel32: { GetCommandLine() { return {}; } },
          ComDlg32: {}
        },
        MarkdownParser: parser,
        Ribbon: function(opts) { ribbonHandler = opts.onAction; },
        Dialog: { wireAll() {}, show() { return Promise.resolve('cancel'); } },
        ZoomControl: function() { this.value = 100; }
      },
      document: {
        title: '',
        getElementById(id) { return elements[id] || dummyEl; },
        querySelector() { return dummyEl; },
        querySelectorAll() { return []; },
        addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
        execCommand() {}
      },
      window: { print() {} },
      Event: function(type) { this.type = type; },
      setTimeout,
      clearTimeout,
      WM_CLOSE: 0x0010,
      MB_OK: 0
    };

    vm.runInNewContext(controllerSrc, sandbox);
    assert.equal(typeof ribbonHandler, 'function');

    function pressCtrl(key, shiftKey) {
      let prevented = false;
      for (const fn of (docListeners.keydown || [])) {
        fn({
          ctrlKey: true,
          metaKey: false,
          altKey: false,
          shiftKey: !!shiftKey,
          key,
          preventDefault() { prevented = true; }
        });
      }
      return prevented;
    }

    // Ctrl+B wraps selected text
    assert.equal(pressCtrl('b'), true);
    assert.equal(sourceEl.value, '**hello** world');

    // Ctrl+I wraps selected text
    sourceEl.value = 'hello world';
    sourceEl.setSelectionRange(6, 11);
    assert.equal(pressCtrl('i'), true);
    assert.equal(sourceEl.value, 'hello *world*');

    // Ctrl+K turns selected text into link and selects placeholder url
    sourceEl.value = 'click me';
    sourceEl.setSelectionRange(0, 8);
    assert.equal(pressCtrl('k'), true);
    assert.equal(sourceEl.value, '[click me](url)');
    assert.equal(sourceEl.value.slice(sourceEl.selectionStart, sourceEl.selectionEnd), 'url');

    // Strikethrough action
    sourceEl.value = 'old text';
    sourceEl.setSelectionRange(0, 3);
    ribbonHandler('insert-strikethrough');
    assert.equal(sourceEl.value, '~~old~~ text');

    // Task list across multiple selected lines
    sourceEl.value = 'one\ntwo';
    sourceEl.setSelectionRange(0, 7);
    ribbonHandler('insert-task-list');
    assert.equal(sourceEl.value, '- [ ] one\n- [ ] two');

    // Ordered list across multiple selected lines
    sourceEl.value = 'first\nsecond';
    sourceEl.setSelectionRange(0, 12);
    ribbonHandler('insert-olist');
    assert.equal(sourceEl.value, '1. first\n2. second');

    // Code block wraps selection
    sourceEl.value = 'const x = 1;';
    sourceEl.setSelectionRange(0, 12);
    ribbonHandler('insert-code-block');
    assert.equal(sourceEl.value, '```\nconst x = 1;\n```');

    // Blockquote, table, image, horizontal rule actions
    sourceEl.value = 'quoted';
    sourceEl.setSelectionRange(0, 6);
    ribbonHandler('insert-blockquote');
    assert.equal(sourceEl.value, '> quoted');

    sourceEl.value = 'photo';
    sourceEl.setSelectionRange(0, 5);
    ribbonHandler('insert-image');
    assert.equal(sourceEl.value, '![photo](url)');

    sourceEl.value = 'top';
    sourceEl.setSelectionRange(3, 3);
    ribbonHandler('insert-hr');
    assert.equal(sourceEl.value, 'top\n---\n');

    sourceEl.value = '';
    sourceEl.setSelectionRange(0, 0);
    ribbonHandler('insert-table');
    assert.ok(sourceEl.value.includes('| Header 1 | Header 2 | Header 3 |'));
  });
});
