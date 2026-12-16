'use strict';

const assert = require('node:assert/strict');
const { describe, it, test } = require('node:test');

const parser = require('../markdown-parser.js');
const mermaid = require('../mermaid-renderer.js');
const D = require('../../../Games/e2e/driver');

const { markdownToHtml } = parser;

describe('Markdown flavors (#261)', () => {
  it('enforces strict CommonMark when flavor is commonmark', () => {
    const md = [
      '| a | b |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      '~~strike~~ and <kbd>Ctrl</kbd>',
      '',
      '- [x] done task',
      '',
      '> [!NOTE]',
      '> Alert body'
    ].join('\n');

    const html = markdownToHtml(md, { flavor: 'commonmark' });
    assert.ok(!html.includes('<table>'), 'CommonMark must not render GFM tables');
    assert.ok(!html.includes('<del>'), 'CommonMark must not render strikethrough');
    assert.ok(!html.includes('type="checkbox"'), 'CommonMark must not render task checkboxes');
    assert.ok(!html.includes('md-callout'), 'CommonMark must not render GitHub alerts');
    assert.ok(!html.includes('<kbd>'), 'CommonMark must escape <kbd>');
    assert.ok(html.includes('&lt;kbd&gt;Ctrl&lt;/kbd&gt;'));
  });

  it('supports GFM alerts, footnotes, details, and kbd by default', () => {
    const md = [
      'Press <kbd>Ctrl+S</kbd> to save[^save].',
      '',
      '> [!NOTE]',
      '> Note content.',
      '',
      '> [!TIP]',
      '> Tip content.',
      '',
      '> [!IMPORTANT]',
      '> Important content.',
      '',
      '> [!WARNING]',
      '> Warning content.',
      '',
      '> [!CAUTION]',
      '> Caution content.',
      '',
      '<details>',
      '<summary>More info</summary>',
      '',
      'Inside **details**.',
      '</details>',
      '',
      '[^save]: Saves the active buffer.'
    ].join('\n');

    const html = markdownToHtml(md);
    assert.ok(html.includes('<kbd>Ctrl+S</kbd>'));
    assert.ok(html.includes('md-callout-note'));
    assert.ok(html.includes('md-callout-tip'));
    assert.ok(html.includes('md-callout-important'));
    assert.ok(html.includes('md-callout-warning'));
    assert.ok(html.includes('md-callout-caution'));
    assert.ok(html.includes('<details class="md-details"><summary>More info</summary>'));
    assert.ok(html.includes('<strong>details</strong>'));
    assert.ok(html.includes('class="footnote-ref"'));
    assert.ok(html.includes('<section class="footnotes">'));
    assert.ok(html.includes('Saves the active buffer.'));
    // Extended/Obsidian-only syntax stays plain in GFM
    const gfmPlain = markdownToHtml('==plain== H~2~O [[NotWiki]] #nottag', { flavor: 'gfm' });
    assert.ok(!gfmPlain.includes('<mark>'));
    assert.ok(!gfmPlain.includes('<sub>'));
    assert.ok(!gfmPlain.includes('wikilink'));
    assert.ok(!gfmPlain.includes('md-tag'));
  });

  it('supports Extended flavor syntax (mark, sup/sub, deflist, YAML front matter, math)', () => {
    const md = [
      '---',
      'title: Physics Notes',
      'author: Ada',
      '---',
      '',
      '==Highlighted== with E=mc^2^, H~2~O, and ~~deleted~~.',
      '',
      'Price is $5 and $10, while energy is $E = mc^2$.',
      '',
      '$$',
      '\\sum_{i=1}^{n} \\alpha_i',
      '$$',
      '',
      'Markdown',
      ': Lightweight markup language.'
    ].join('\n');

    const html = markdownToHtml(md, { flavor: 'extended' });
    assert.ok(html.includes('class="frontmatter-card"'));
    assert.ok(html.includes('Physics Notes'));
    assert.ok(html.includes('<mark>Highlighted</mark>'));
    assert.ok(html.includes('<sup>2</sup>'));
    assert.ok(html.includes('<sub>2</sub>'));
    assert.ok(html.includes('<del>deleted</del>'));
    assert.ok(html.includes('Price is $5 and $10'), 'currency amounts must not become math');
    assert.ok(html.includes('class="md-math-inline"'));
    assert.ok(html.includes('class="md-math-block"'));
    assert.ok(html.includes('\u2211'), 'LaTeX \\sum renders as Unicode summation');
    assert.ok(html.includes('\u03B1'), 'LaTeX \\alpha renders as Unicode alpha');
    assert.ok(html.includes('<dl class="md-deflist"><dt>Markdown</dt><dd>Lightweight markup language.</dd></dl>'));

    // Standalone --- remains <hr> even in extended mode
    assert.equal(markdownToHtml('---', { flavor: 'extended' }), '<hr>');
  });

  it('supports Obsidian / Wiki flavor (wikilinks, embeds, tags, callouts, highlight, math)', () => {
    const md = [
      '---',
      'tags: [wiki, notes]',
      '---',
      '',
      '# Heading Should Not Be Tag',
      '',
      'See [[Home Page]] and [[Spec|Full Spec]] plus ![[Diagram.png]] with ==focus== #project/docs.',
      '',
      'Code `#not-a-tag` stays code.',
      '',
      '> [!info]+ Custom Folded Callout',
      '> Callout body text.'
    ].join('\n');

    const html = markdownToHtml(md, { flavor: 'obsidian' });
    assert.ok(html.includes('class="frontmatter-card"'));
    assert.ok(html.includes('<h1>Heading Should Not Be Tag</h1>'));
    assert.ok(html.includes('<a class="wikilink" href="#wiki-home-page" data-wikilink="Home Page">Home Page</a>'));
    assert.ok(html.includes('<a class="wikilink" href="#wiki-spec" data-wikilink="Spec">Full Spec</a>'));
    assert.ok(html.includes('class="wiki-embed" data-embed="Diagram.png"'));
    assert.ok(html.includes('<mark>focus</mark>'));
    assert.ok(html.includes('<span class="md-tag">#project/docs</span>'));
    assert.ok(html.includes('<code>#not-a-tag</code>'));
    assert.ok(html.includes('<details class="md-callout md-callout-note" open>'));
    assert.ok(html.includes('Custom Folded Callout'));
  });

  it('escapes untrusted HTML across all new flavor constructs', () => {
    const xss = [
      '---',
      'title: <script>alert(1)</script>',
      '---',
      '',
      '[[<img src=x onerror=alert(1)>]] <kbd><script>x</script></kbd>',
      '',
      '> [!info] <script>evil()</script>',
      '> Body'
    ].join('\n');
    const html = markdownToHtml(xss, { flavor: 'obsidian' });
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<img '));
    assert.ok(html.includes('&lt;img '));
  });
});

describe('Offline Mermaid SVG renderer (#262)', () => {
  const samples = {
    flowchart: 'flowchart TD\n  A([Start]) --> B{Check?}\n  B -->|Yes| C[(Save DB)]\n  B -->|No| D{{Retry}}',
    sequence: 'sequenceDiagram\n  actor User\n  participant API\n  User->>API: Request\n  alt OK\n    API-->>User: 200\n  else Fail\n    API-->>User: 500\n  end\n  Note over User,API: Done',
    class: 'classDiagram\n  class Animal {\n    +String name\n    +speak()\n  }\n  class Dog {\n    +bark()\n  }\n  Animal <|-- Dog',
    state: 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Active : start\n  Active --> [*]',
    er: 'erDiagram\n  USER ||--o{ ORDER : places\n  USER {\n    int id PK\n  }',
    pie: 'pie title Traffic\n  "Direct" : 60\n  "Search" : 40',
    gantt: 'gantt\n  title Plan\n  section Build\n  Design :done, a1, 2026-01-01, 3d\n  Code :active, a2, after a1, 5d',
    mindmap: 'mindmap\n  root((Central))\n    BranchA\n      Leaf1\n    BranchB',
    gitGraph: 'gitGraph\n  commit id: "init"\n  branch dev\n  checkout dev\n  commit id: "feat"\n  checkout main\n  merge dev tag: "v1"',
    timeline: 'timeline\n  title History\n  2024 : Alpha\n  2025 : Beta : GA',
    xychart: 'xychart-beta\n  title "Sales"\n  x-axis [Q1, Q2, Q3]\n  y-axis "USD" 0 --> 100\n  bar [30, 60, 90]\n  line [25, 55, 85]',
    quadrant: 'quadrantChart\n  title Matrix\n  x-axis Low --> High\n  y-axis Low --> High\n  quadrant-1 TopRight\n  quadrant-2 TopLeft\n  ItemA: [0.3, 0.8]\n  ItemB: [0.7, 0.4]'
  };

  it('detects and renders all 12 supported Mermaid diagram families as valid SVG', () => {
    assert.equal(mermaid.SUPPORTED_TYPES.length, 12);
    for (const type of mermaid.SUPPORTED_TYPES) {
      const src = samples[type];
      assert.ok(src, 'Missing sample for ' + type);
      assert.equal(mermaid.detectDiagramType(src), type);
      const svg = mermaid.renderMermaidToSvg(src);
      assert.ok(svg.startsWith('<svg '), type + ' must return <svg>');
      assert.ok(svg.includes('data-diagram-type="' + type + '"'), type + ' must stamp data-diagram-type');
      assert.ok(svg.endsWith('</svg>'), type + ' must close </svg>');
    }
  });

  it('integrates with markdownToHtml and escapes XSS inside Mermaid labels', () => {
    const md = '```mermaid\nflowchart LR\n  A[<script>alert(1)</script>] --> B[Safe]\n```';
    const html = markdownToHtml(md, { flavor: 'gfm', mermaidRenderer: mermaid });
    assert.ok(html.includes('class="mermaid-diagram"'));
    assert.ok(html.includes('<svg '));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;'));
  });

  it('degrades gracefully on empty or malformed Mermaid diagrams', () => {
    for (const bad of ['', '   ', 'notADiagram\nfoo bar', 'flowchart TD\n', 'pie\n  bad line']) {
      const out = mermaid.renderMermaidToSvg(bad);
      assert.ok(out.includes('class="mermaid-error"'), 'Malformed diagram should render .mermaid-error');
      assert.ok(!out.includes('<script>'));
    }
  });
});

test('Markdown Editor E2E: flavor-aware ribbon and Mermaid tab in Chromium (#261, #262)', { timeout: 90000 }, async () => {
  const { server, url } = await D.serve();
  let browser;
  try {
    browser = await D.launch({ width: 1100, height: 680 });
    const { page } = browser;

    await page.goto(
      url + '/sz/Applications/Office/markdown-editor/index.html?standalone=1',
      '!!document.getElementById("rb-flavor") && !!document.getElementById("ribbon-mermaid")'
    );

    // 1. Default flavor is GitHub (GFM)
    const initState = await page.eval(() => {
      const vis = sel => {
        const el = document.querySelector(sel);
        return !!el && !el.classList.contains('flavor-hidden');
      };
      return {
        flavor: document.getElementById('rb-flavor').value,
        status: document.getElementById('status-flavor').textContent,
        gfmAlerts: vis('[data-flavor-group="gfm-alerts"]'),
        gfmExtras: vis('[data-flavor-group="gfm-extras"]'),
        extended: vis('[data-flavor-group="extended"]'),
        obsidian: vis('[data-flavor-group="obsidian"]'),
        strikeBtn: vis('#ribbon-home [data-action="insert-strikethrough"]'),
        tableBtn: vis('#ribbon-home [data-action="insert-table"]')
      };
    });
    assert.equal(initState.flavor, 'gfm');
    assert.equal(initState.status, 'Flavor: GitHub (GFM)');
    assert.equal(initState.gfmAlerts, true);
    assert.equal(initState.gfmExtras, true);
    assert.equal(initState.extended, false);
    assert.equal(initState.obsidian, false);
    assert.equal(initState.strikeBtn, true);
    assert.equal(initState.tableBtn, true);

    // 2. Switch to CommonMark: GFM controls & groups hide, ~~strike~~ does not render <del>
    const cmState = await page.eval(() => {
      const sel = document.getElementById('rb-flavor');
      sel.value = 'commonmark';
      sel.dispatchEvent(new Event('change'));
      const src = document.getElementById('source');
      src.value = '~~plain~~\n\n| a | b |\n|---|---|\n| 1 | 2 |';
      src.dispatchEvent(new Event('input'));
      sel.dispatchEvent(new Event('change'));
      const vis = q => {
        const el = document.querySelector(q);
        return !!el && !el.classList.contains('flavor-hidden');
      };
      return {
        status: document.getElementById('status-flavor').textContent,
        gfmAlerts: vis('[data-flavor-group="gfm-alerts"]'),
        gfmExtras: vis('[data-flavor-group="gfm-extras"]'),
        strikeBtn: vis('#ribbon-home [data-action="insert-strikethrough"]'),
        tableBtn: vis('#ribbon-home [data-action="insert-table"]'),
        previewHtml: document.getElementById('preview').innerHTML
      };
    });
    assert.equal(cmState.status, 'Flavor: CommonMark');
    assert.equal(cmState.gfmAlerts, false);
    assert.equal(cmState.gfmExtras, false);
    assert.equal(cmState.strikeBtn, false);
    assert.equal(cmState.tableBtn, false);
    assert.ok(!cmState.previewHtml.includes('<del>'));
    assert.ok(!cmState.previewHtml.includes('<table>'));

    // 3. Switch to Extended: Extended group shows, clicking YAML & Mark renders them
    const extState = await page.eval(() => {
      const sel = document.getElementById('rb-flavor');
      sel.value = 'extended';
      sel.dispatchEvent(new Event('change'));
      const src = document.getElementById('source');
      src.value = '';
      src.setSelectionRange(0, 0);
      document.querySelector('#ribbon-home [data-action="insert-frontmatter"]').click();
      document.querySelector('#ribbon-home [data-action="insert-highlight"]').click();
      sel.dispatchEvent(new Event('change'));
      return {
        status: document.getElementById('status-flavor').textContent,
        extendedVisible: !document.querySelector('[data-flavor-group="extended"]').classList.contains('flavor-hidden'),
        alertsVisible: !document.querySelector('[data-flavor-group="gfm-alerts"]').classList.contains('flavor-hidden'),
        hasCard: !!document.querySelector('#preview .frontmatter-card'),
        hasMark: !!document.querySelector('#preview mark')
      };
    });
    assert.equal(extState.status, 'Flavor: Extended');
    assert.equal(extState.extendedVisible, true);
    assert.equal(extState.alertsVisible, false);
    assert.equal(extState.hasCard, true);
    assert.equal(extState.hasMark, true);

    // 4. Switch to Obsidian / Wiki: Wiki group shows, clicking Wikilink & Callout renders them
    const obsState = await page.eval(() => {
      const sel = document.getElementById('rb-flavor');
      sel.value = 'obsidian';
      sel.dispatchEvent(new Event('change'));
      const src = document.getElementById('source');
      src.value = '';
      src.setSelectionRange(0, 0);
      document.querySelector('#ribbon-home [data-action="insert-wikilink"]').click();
      src.setSelectionRange(src.value.length, src.value.length);
      document.querySelector('#ribbon-home [data-action="insert-callout"]').click();
      sel.dispatchEvent(new Event('change'));
      return {
        status: document.getElementById('status-flavor').textContent,
        obsidianVisible: !document.querySelector('[data-flavor-group="obsidian"]').classList.contains('flavor-hidden'),
        extendedVisible: !document.querySelector('[data-flavor-group="extended"]').classList.contains('flavor-hidden'),
        hasWiki: !!document.querySelector('#preview a.wikilink'),
        hasCallout: !!document.querySelector('#preview .md-callout')
      };
    });
    assert.equal(obsState.status, 'Flavor: Obsidian / Wiki');
    assert.equal(obsState.obsidianVisible, true);
    assert.equal(obsState.extendedVisible, false);
    assert.equal(obsState.hasWiki, true);
    assert.equal(obsState.hasCallout, true);

    // 5. Switch to Mermaid ribbon tab, verify 6 groups, insert multiple diagrams, and verify inline SVG rendering
    const mmState = await page.eval(() => {
      document.querySelector('.ribbon-tab[data-tab="mermaid"]').click();
      const panel = document.getElementById('ribbon-mermaid');
      const groups = [...panel.querySelectorAll('[data-mermaid-group]')].map(g => g.getAttribute('data-mermaid-group'));
      const src = document.getElementById('source');
      src.value = '';
      src.setSelectionRange(0, 0);
      panel.querySelector('[data-action="mermaid-tpl-flowchart"]').click();
      panel.querySelector('[data-action="mermaid-tpl-sequence"]').click();
      panel.querySelector('[data-action="mermaid-tpl-pie"]').click();
      panel.querySelector('[data-action="mermaid-tpl-gantt"]').click();
      panel.querySelector('[data-action="mermaid-tpl-quadrant"]').click();
      const beforeSnippetLen = src.value.length;
      panel.querySelector('[data-action="mermaid-node-decision"]').click();
      const snippetInserted = src.value.length > beforeSnippetLen && src.value.includes('C{Decision?}');
      // Force immediate preview render by re-triggering flavor sync
      const sel = document.getElementById('rb-flavor');
      sel.dispatchEvent(new Event('change'));
      const svgs = [...document.querySelectorAll('#preview svg.mermaid-svg')].map(el => {
        const r = el.getBoundingClientRect();
        const markerIds = [...el.querySelectorAll('marker[id]')].map(m => m.id);
        return { type: el.getAttribute('data-diagram-type'), w: Math.round(r.width), h: Math.round(r.height), markerIds };
      });
      const allMarkerIds = svgs.flatMap(s => s.markerIds);
      const uniqueMarkerIds = new Set(allMarkerIds).size;
      return {
        panelActive: panel.classList.contains('active'),
        groups,
        snippetInserted,
        svgs,
        allMarkerIdsCount: allMarkerIds.length,
        uniqueMarkerIds
      };
    });
    assert.equal(mmState.panelActive, true);
    assert.deepEqual(mmState.groups, ['flow', 'data', 'charts', 'nodes', 'arrows', 'sequence']);
    assert.equal(mmState.snippetInserted, true);
    assert.equal(mmState.svgs.length, 5);
    assert.equal(mmState.uniqueMarkerIds, mmState.allMarkerIdsCount, 'Every Mermaid SVG must use unique marker IDs');
    for (const s of mmState.svgs)
      assert.ok(s.w >= 120 && s.h >= 80, 'SVG rendered with non-zero dimensions: ' + JSON.stringify(s));

    // 6. Malformed Mermaid block degrades gracefully without breaking surrounding Markdown
    const badState = await page.eval(() => {
      const src = document.getElementById('source');
      src.value = '# Still Works\n\n```mermaid\nbroken syntax\n```\n\nParagraph after.';
      const sel = document.getElementById('rb-flavor');
      sel.dispatchEvent(new Event('change'));
      return {
        hasErrorNotice: !!document.querySelector('#preview .mermaid-error'),
        heading: document.querySelector('#preview h1')?.textContent,
        para: document.querySelector('#preview p')?.textContent
      };
    });
    assert.equal(badState.hasErrorNotice, true);
    assert.equal(badState.heading, 'Still Works');
    assert.equal(badState.para, 'Paragraph after.');

    assert.deepEqual(page.errors, [], 'Unexpected page errors: ' + page.errors.join('; '));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
