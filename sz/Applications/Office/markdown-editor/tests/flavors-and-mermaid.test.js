'use strict';

const assert = require('node:assert/strict');
const { describe, it, test } = require('node:test');

const parser = require('../markdown-parser.js');
const mermaid = require('../mermaid-renderer.js');
const catalog = require('../mermaid-catalog.js');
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

  it('supports all 23 Markdown flavors from the ExtraMark comparison table (#265)', () => {
    assert.equal(parser.FLAVOR_LIST.length, 23);

    // ExtraMark: CriticMarkup + ^sup^ + ~sub~ + abbreviations + deflist
    const extraHtml = markdownToHtml(
      '*[MD]: Markdown\n\nMD has {--old--} {++new++} {==focus==} x^2^ H~2~O.\n\nTerm\n: Def',
      { flavor: 'extramark' }
    );
    assert.ok(extraHtml.includes('<abbr title="Markdown">MD</abbr>'));
    assert.ok(extraHtml.includes('<del class="md-critic-del">old</del>'));
    assert.ok(extraHtml.includes('<ins class="md-critic-ins">new</ins>'));
    assert.ok(extraHtml.includes('<mark class="md-critic-mark">focus</mark>'));
    assert.ok(extraHtml.includes('<sup>2</sup>'));
    assert.ok(extraHtml.includes('<sub>2</sub>'));
    assert.ok(extraHtml.includes('<dl class="md-deflist">'));

    // MultiMarkdown: smart typography + {{TOC}} + LaTeX math \(...\) and \[...\]
    const mmdHtml = markdownToHtml(
      '{{TOC}}\n\n# Intro\n\nCopyright (c) 2026 -- "smart"... \\(\\alpha + \\beta\\)\n\n\\[\n\\sum_{i=1}^{n} i\n\\]',
      { flavor: 'multimarkdown' }
    );
    assert.ok(mmdHtml.includes('<nav class="md-toc">'));
    assert.ok(mmdHtml.includes('href="#intro"'));
    assert.ok(mmdHtml.includes('\u00A9'));
    assert.ok(mmdHtml.includes('\u2013'));
    assert.ok(mmdHtml.includes('\u2026'));
    assert.ok(mmdHtml.includes('class="md-math-inline"'));
    assert.ok(mmdHtml.includes('class="md-math-block"'));

    // GitLab: {- del -}, {+ ins +}, ```math fence
    const glHtml = markdownToHtml(
      'GitLab {- removed -} and {+ added +}.\n\n```math\nx^2 + y^2\n```',
      { flavor: 'gitlab' }
    );
    assert.ok(glHtml.includes('<del class="md-gitlab-del">removed</del>'));
    assert.ok(glHtml.includes('<ins class="md-gitlab-ins">added</ins>'));
    assert.ok(glHtml.includes('class="md-math-block"'));

    // Remarkable: ++ins++ + ==mark== + smart typo
    const remHtml = markdownToHtml('++added++ ==hi== (tm)', { flavor: 'remarkable' });
    assert.ok(remHtml.includes('<ins>added</ins>'));
    assert.ok(remHtml.includes('<mark>hi</mark>'));
    assert.ok(remHtml.includes('\u2122'));

    // Redcarpet: ^(sup)
    const rcHtml = markdownToHtml('x^(n+1) ==marked==', { flavor: 'redcarpet' });
    assert.ok(rcHtml.includes('<sup>n+1</sup>'));
    assert.ok(rcHtml.includes('<mark>marked</mark>'));

    // Markua: `expr`$ inline math
    const mkHtml = markdownToHtml('Energy is `E = mc^2`$.', { flavor: 'markua' });
    assert.ok(mkHtml.includes('class="md-math-inline"'));

    // Showdown: [toc] + ```asciimath
    const sdHtml = markdownToHtml('[toc]\n\n## Alpha\n\n```asciimath\na^2 + b^2\n```', { flavor: 'showdown' });
    assert.ok(sdHtml.includes('<nav class="md-toc">'));
    assert.ok(sdHtml.includes('class="md-math-block"'));

    // Minimal dialects obey strict scoping (Taiga: tables only; Trello: strike only; Markdown2: sup + tables)
    assert.ok(!markdownToHtml('~~no~~', { flavor: 'taiga' }).includes('<del>'));
    assert.ok(markdownToHtml('| a | b |\n|---|---|\n| 1 | 2 |', { flavor: 'taiga' }).includes('<table>'));
    assert.ok(markdownToHtml('~~yes~~', { flavor: 'trello' }).includes('<del>'));
    assert.ok(!markdownToHtml('| a | b |\n|---|---|\n| 1 | 2 |', { flavor: 'trello' }).includes('<table>'));
    assert.ok(markdownToHtml('x^2^', { flavor: 'markdown2' }).includes('<sup>2</sup>'));
    assert.ok(markdownToHtml('x^2^ H~2~O ~~del~~', { flavor: 's9e' }).includes('<sub>2</sub>'));
  });
});

describe('Offline Mermaid SVG renderer — all 38 diagram types, styles & themes (#262, #264, #269)', () => {
  it('catalogs, detects, and renders all 38 Mermaid diagram types (incl. Swimlane, Agentflow, ZenUML) as valid SVG', () => {
    assert.equal(mermaid.SUPPORTED_TYPES.length, 38);
    assert.equal(catalog.DIAGRAMS.length, 38);
    assert.equal(catalog.CATEGORIES.length, 5);

    const catalogIds = new Set(catalog.DIAGRAMS.map(d => d.id));
    for (const type of mermaid.SUPPORTED_TYPES) {
      assert.ok(catalogIds.has(type), 'Catalog missing type: ' + type);
      const entry = catalog.getDiagram(type);
      assert.ok(entry.tools && entry.tools.length >= 2, type + ' must expose editing tools');
      const raw = entry.template.replace(/^```mermaid\n/, '').replace(/\n```$/, '');
      assert.equal(mermaid.detectDiagramType(raw), type, 'detectDiagramType mismatch for ' + type);
      const svg = mermaid.renderMermaidToSvg(raw);
      assert.ok(svg.startsWith('<svg '), type + ' must return <svg>');
      assert.ok(svg.includes('data-diagram-type="' + type + '"'), type + ' must stamp data-diagram-type');
      assert.ok(svg.endsWith('</svg>'), type + ' must close </svg>');
    }
  });

  it('honors node style/classDef colors, themes, and extracts block entities (#269)', () => {
    const src = [
      "%%{init: {'theme': 'dark'}}%%",
      'flowchart LR',
      '  A[Start] --> B[Review]',
      '  classDef hot fill:#fee2e2,stroke:#dc2626,color:#7f1d1d',
      '  class B hot',
      '  style A fill:#dbeafe,stroke:#2563eb,color:#1e3a8a'
    ].join('\n');
    const svg = mermaid.renderMermaidToSvg(src);
    assert.ok(svg.includes('data-mermaid-theme="dark"'));
    assert.ok(svg.includes('fill="#0f172a"'), 'dark theme sets dark canvas background');
    assert.ok(svg.includes('fill="#dbeafe"'), 'style directive applies fill color to A');
    assert.ok(svg.includes('fill="#fee2e2"'), 'classDef/class applies fill color to B');

    const info = mermaid.extractBlockEntities(src);
    assert.equal(info.type, 'flowchart');
    assert.equal(info.direction, 'LR');
    assert.equal(info.theme, 'dark');
    assert.deepEqual(info.nodes, ['A', 'B']);
  });

  it('supports Mermaid YAML frontmatter (title/config) and directives in JSON/YAML diagrams', () => {
    const packetFm = '---\ntitle: "Custom Packet"\n---\npacket\n0-15: "Src"\n16-31: "Dst"';
    const packetSvg = mermaid.renderMermaidToSvg(packetFm);
    assert.ok(packetSvg.startsWith('<svg ') && packetSvg.includes('Custom Packet'));

    const styledJson = 'json\ndirection LR\n{\n  "ok": true\n}\nclassDef hi fill:#ff0';
    const jsonSvg = mermaid.renderMermaidToSvg(styledJson);
    assert.ok(jsonSvg.startsWith('<svg ') && jsonSvg.includes('data-diagram-type="json"'));
  });

  it('supports official Packet relative bits (+N), inline title, bitsPerRow, 1-bit labels, styling, and frontmatter+init (#271)', () => {
    const relSrc = [
      "%%{init: {'theme': 'dark'}}%%",
      '---',
      'title: "UDP / Flags Header"',
      'config:',
      '  packet:',
      '    bitsPerRow: 16',
      '---',
      'packet-beta',
      '+16: "Source Port"',
      '+16: "Dest Port"',
      '+1: "URG"',
      '+1: "ACK"',
      'style 0-15 fill:#fee2e2,stroke:#dc2626,color:#7f1d1d'
    ].join('\n');
    assert.equal(mermaid.detectDiagramType(relSrc), 'packet');
    const svg = mermaid.renderMermaidToSvg(relSrc);
    assert.ok(svg.startsWith('<svg ') && svg.includes('data-diagram-type="packet"'));
    assert.ok(svg.includes('data-mermaid-theme="dark"'));
    assert.ok(svg.includes('UDP / Flags Header'));
    assert.ok(svg.includes('Source Port') && svg.includes('Dest Port'));
    assert.ok(svg.includes('>URG<') && svg.includes('>ACK<'), '1-bit flags must render visible labels');
    assert.ok(svg.includes('fill="#fee2e2"'), 'Packet field style must apply fill color');

    const entities = mermaid.extractBlockEntities(relSrc);
    assert.equal(entities.type, 'packet');
    assert.deepEqual(entities.nodes, ['0-15', '16-31', '32', '33']);

    // Inline title + shared frontmatter title on flowchart
    const inlineTitleSvg = mermaid.renderMermaidToSvg('packet\ntitle Inline Packet Title\n0-7: "Type"\n8-15: "Code"');
    assert.ok(inlineTitleSvg.includes('Inline Packet Title'));
    const fmFlowSvg = mermaid.renderMermaidToSvg('---\ntitle: "Flow Title"\n---\nflowchart LR\n  A --> B');
    assert.ok(fmFlowSvg.startsWith('<svg ') && fmFlowSvg.includes('Flow Title'));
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
    for (const bad of ['', '   ', 'notADiagram\nfoo bar', 'flowchart TD\n', 'pie\n  bad line', 'json\n{bad']) {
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
    assert.equal(extState.status, 'Flavor: Extended (All-in-One)');
    assert.equal(extState.extendedVisible, true);
    assert.equal(extState.alertsVisible, true);
    assert.equal(extState.hasCard, true);
    assert.equal(extState.hasMark, true);

    // 3b. Switch across all 23 flavors and verify dialect-native insertion (MultiMarkdown TOC + ExtraMark CriticMarkup + Redcarpet sup)
    const dialectState = await page.eval(() => {
      const sel = document.getElementById('rb-flavor');
      const totalFlavors = sel.querySelectorAll('option').length;
      const src = document.getElementById('source');

      sel.value = 'multimarkdown';
      sel.dispatchEvent(new Event('change'));
      src.value = '';
      src.setSelectionRange(0, 0);
      document.querySelector('#ribbon-home [data-action="insert-toc"]').click();
      const mmdToc = src.value;

      sel.value = 'redcarpet';
      sel.dispatchEvent(new Event('change'));
      src.value = 'x';
      src.setSelectionRange(1, 1);
      document.querySelector('#ribbon-home [data-action="insert-superscript"]').click();
      const rcSup = src.value;

      sel.value = 'extramark';
      sel.dispatchEvent(new Event('change'));
      src.value = '';
      src.setSelectionRange(0, 0);
      document.querySelector('#ribbon-home [data-action="insert-highlight"]').click();
      const emMark = src.value;

      return { totalFlavors, mmdToc, rcSup, emMark };
    });
    assert.equal(dialectState.totalFlavors, 23);
    assert.ok(dialectState.mmdToc.includes('{{TOC}}'));
    assert.equal(dialectState.rcSup, 'x^(2)');
    assert.equal(dialectState.emMark, '{==highlighted==}');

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
        alertsVisible: !document.querySelector('[data-flavor-group="gfm-alerts"]').classList.contains('flavor-hidden'),
        hasWiki: !!document.querySelector('#preview a.wikilink'),
        hasCallout: !!document.querySelector('#preview .md-callout')
      };
    });
    assert.equal(obsState.status, 'Flavor: Obsidian / Wiki');
    assert.equal(obsState.obsidianVisible, true);
    assert.equal(obsState.alertsVisible, false);
    assert.equal(obsState.hasWiki, true);
    assert.equal(obsState.hasCallout, true);

    // 5. Switch to Mermaid ribbon tab, verify all 38 diagram buttons, live in-block editing/styling, and SVG rendering
    const mmState = await page.eval(() => {
      document.querySelector('.ribbon-tab[data-tab="mermaid"]').click();
      const panel = document.getElementById('ribbon-mermaid');
      const groups = [...panel.querySelectorAll('[data-mermaid-group]')].map(g => g.getAttribute('data-mermaid-group'));
      const galleryBtns = [...panel.querySelectorAll('.rb-btn-mm[data-mermaid-id]')];
      const selectOpts = document.querySelectorAll('#rb-mermaid-diagram option').length;

      // Outside any mermaid block, Current Block & Style groups must stay hidden
      const src = document.getElementById('source');
      src.value = 'Plain markdown paragraph.';
      src.setSelectionRange(5, 5);
      src.dispatchEvent(new Event('click'));
      const outsideHidden = document.getElementById('mm-block-group').classList.contains('flavor-hidden') &&
        document.getElementById('mm-style-group').classList.contains('flavor-hidden');

      // Click EVERY single one of the 38 gallery buttons and verify it inserts & renders an SVG
      const flavorSel = document.getElementById('rb-flavor');
      const renderedTypes = [];
      for (const btn of galleryBtns) {
        src.value = '';
        src.setSelectionRange(0, 0);
        btn.click();
        flavorSel.dispatchEvent(new Event('change'));
        const svg = document.querySelector('#preview svg.mermaid-svg');
        const r = svg ? svg.getBoundingClientRect() : null;
        if (svg && r && r.width >= 100 && r.height >= 60)
          renderedTypes.push(svg.getAttribute('data-diagram-type'));
      }

      // Live in-block editing: place cursor inside a Flowchart block, flip direction to LR, restyle node A red, set forest theme
      src.value = '# Doc\n\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```\n';
      const posInFlow = src.value.indexOf('A[Start]');
      src.setSelectionRange(posInFlow, posInFlow);
      src.dispatchEvent(new Event('click'));

      const insideVisible = !document.getElementById('mm-block-group').classList.contains('flavor-hidden') &&
        !document.getElementById('mm-style-group').classList.contains('flavor-hidden');
      const targetNodes = [...document.querySelectorAll('#rb-mm-target option')].map(o => o.value);
      const badgeText = document.getElementById('mm-block-badge').textContent;

      panel.querySelector('[data-action="mermaid-dir-LR"]').click();
      panel.querySelector('[data-action="mermaid-swatch-red"]').click();
      const themeSel = document.getElementById('rb-mm-theme');
      themeSel.value = 'forest';
      themeSel.dispatchEvent(new Event('change'));

      const editedSource = src.value;
      const styledSvg = document.querySelector('#preview svg.mermaid-svg');
      const styledNode = styledSvg ? styledSvg.querySelector('[data-node-id="A"]') : null;
      const styledFill = styledNode ? styledNode.getAttribute('fill') : null;
      const styledTheme = styledSvg ? styledSvg.getAttribute('data-mermaid-theme') : null;

      // Verify context-aware tools update when selecting Kanban and clicking a Kanban tool
      const mmSel = document.getElementById('rb-mermaid-diagram');
      mmSel.value = 'kanban';
      mmSel.dispatchEvent(new Event('change'));
      const kanbanLabel = document.getElementById('mm-context-label').textContent;
      const beforeTool = src.value.length;
      const firstTool = document.querySelector('#mm-context-tools button');
      if (firstTool) firstTool.click();
      const toolInserted = src.value.length > beforeTool;

      // Verify cursor auto-detection switches context tools when clicking inside C4 & Venn fences
      src.value = 'Intro\n\n```mermaid\nC4Context\n  Person(u, "User")\n```\n\n```mermaid\nvenn-beta\n  set A\n  set B\n```\n';
      const c4Pos = src.value.indexOf('Person');
      src.setSelectionRange(c4Pos, c4Pos);
      src.dispatchEvent(new Event('click'));
      const autoC4 = {
        selected: mmSel.value,
        label: document.getElementById('mm-context-label').textContent
      };

      const vennPos = src.value.indexOf('set A');
      src.setSelectionRange(vennPos, vennPos);
      src.dispatchEvent(new Event('keyup'));
      const autoVenn = {
        selected: mmSel.value,
        label: document.getElementById('mm-context-label').textContent
      };

      // Verify multi-diagram unique marker IDs in the same preview DOM
      flavorSel.dispatchEvent(new Event('change'));
      const svgs = [...document.querySelectorAll('#preview svg.mermaid-svg')];
      const allMarkerIds = svgs.flatMap(el => [...el.querySelectorAll('marker[id]')].map(m => m.id));

      return {
        panelActive: panel.classList.contains('active'),
        groups,
        outsideHidden,
        galleryCount: galleryBtns.length,
        selectOpts,
        renderedCount: renderedTypes.length,
        insideVisible,
        targetNodes,
        badgeText,
        editedHasLR: editedSource.includes('flowchart LR'),
        editedHasStyle: editedSource.includes('style A fill:#fee2e2'),
        styledFill,
        styledTheme,
        kanbanLabel,
        toolInserted,
        autoC4,
        autoVenn,
        svgCount: svgs.length,
        allMarkerIdsCount: allMarkerIds.length,
        uniqueMarkerIds: new Set(allMarkerIds).size
      };
    });
    assert.equal(mmState.panelActive, true);
    assert.deepEqual(mmState.groups, ['block', 'tools', 'style', 'selector', 'core', 'architecture', 'planning', 'charts', 'grammars']);
    assert.equal(mmState.outsideHidden, true);
    assert.equal(mmState.galleryCount, 38);
    assert.equal(mmState.selectOpts, 38);
    assert.equal(mmState.renderedCount, 38, 'All 38 Mermaid templates must render non-zero SVGs in Chromium');
    assert.equal(mmState.insideVisible, true);
    assert.deepEqual(mmState.targetNodes, ['A', 'B']);
    assert.ok(mmState.badgeText.includes('Flowchart'));
    assert.equal(mmState.editedHasLR, true);
    assert.equal(mmState.editedHasStyle, true);
    assert.equal(mmState.styledFill, '#fee2e2');
    assert.equal(mmState.styledTheme, 'forest');
    assert.equal(mmState.kanbanLabel, 'Kanban Tools');
    assert.equal(mmState.toolInserted, true);
    assert.equal(mmState.autoC4.selected, 'c4');
    assert.equal(mmState.autoC4.label, 'C4 Model Tools');
    assert.equal(mmState.autoVenn.selected, 'venn');
    assert.equal(mmState.autoVenn.label, 'Venn Tools');
    assert.equal(mmState.svgCount, 2);
    assert.equal(mmState.uniqueMarkerIds, mmState.allMarkerIdsCount, 'Every Mermaid SVG must use unique marker IDs');

    // 6. WYSIWYG Packet & all-38 Mermaid tool insertion, auto-advancing bits, theming & title (#271)
    const wysiwygState = await page.eval(() => {
      const src = document.getElementById('source');
      const mmSel = document.getElementById('rb-mermaid-diagram');
      const themeSel = document.getElementById('rb-mm-theme');
      document.getElementById('ribbon-tab-mermaid').click();

      // Build a Packet diagram from scratch using ONLY Packet Tools (no template button, no wait!)
      src.value = '';
      src.setSelectionRange(0, 0);
      src.dispatchEvent(new Event('input'));
      mmSel.value = 'packet';
      mmSel.dispatchEvent(new Event('change'));
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:packet:0"]').click(); // 16-bit -> 0-15
      const firstClickSvg = !!document.querySelector('#preview svg[data-diagram-type="packet"]');
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:packet:0"]').click(); // 16-bit -> 16-31
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:packet:3"]').click(); // 1-bit -> 32
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:packet:4"]').click(); // Title
      document.querySelector('#ribbon-mermaid button[data-action="mermaid-swatch-red"]').click(); // Style 0-15 red
      themeSel.value = 'dark';
      themeSel.dispatchEvent(new Event('change'));

      const packetSvg = document.querySelector('#preview svg[data-diagram-type="packet"]');
      const packetCheck = {
        firstClickSvg,
        source: src.value,
        hasSvg: !!packetSvg,
        hasErr: !!document.querySelector('#preview .mermaid-error'),
        theme: packetSvg ? packetSvg.getAttribute('data-mermaid-theme') : '',
        hasRed: !!(packetSvg && packetSvg.querySelector('[fill="#fee2e2"]')),
        hasFlag: !!(packetSvg && packetSvg.textContent.includes('FLAG')),
        hasTitle: !!(packetSvg && packetSvg.textContent.includes('Protocol Header')),
        targets: [...document.getElementById('rb-mm-target').options].map(o => o.value)
      };

      // Verify frontmatter diagrams (packet, radar) + JSON survive theme, title, and tool buttons
      const broken = [];
      for (const id of ['packet', 'radar', 'json', 'zenuml']) {
        src.value = '';
        src.setSelectionRange(0, 0);
        src.dispatchEvent(new Event('input'));
        document.querySelector('#ribbon-mermaid button[data-mermaid-id="' + id + '"]').click();
        document.querySelector('#mm-context-tools button').click();
        themeSel.value = 'dark';
        themeSel.dispatchEvent(new Event('change'));
        document.querySelector('#ribbon-mermaid button[data-action="mermaid-block-title"]').click();
        const svg = document.querySelector('#preview svg[data-diagram-type="' + id + '"]');
        if (!svg || document.querySelector('#preview .mermaid-error') || !svg.textContent.includes('Diagram Title'))
          broken.push(id);
      }

      // Verify inserting a Packet tool while cursor is inside a Flowchart block never nests fences
      src.value = '';
      src.setSelectionRange(0, 0);
      src.dispatchEvent(new Event('input'));
      document.querySelector('#ribbon-mermaid button[data-mermaid-id="flowchart"]').click();
      mmSel.value = 'packet';
      mmSel.dispatchEvent(new Event('change'));
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:packet:0"]').click();
      const nonNested = {
        flowCount: document.querySelectorAll('#preview svg[data-diagram-type="flowchart"]').length,
        packetCount: document.querySelectorAll('#preview svg[data-diagram-type="packet"]').length,
        errCount: document.querySelectorAll('#preview .mermaid-error').length
      };

      return { packetCheck, broken, nonNested };
    });
    assert.equal(wysiwygState.packetCheck.firstClickSvg, true, 'Clicking a Packet tool on empty doc must immediately render Packet SVG');
    assert.equal(wysiwygState.packetCheck.hasSvg, true);
    assert.equal(wysiwygState.packetCheck.hasErr, false);
    assert.equal(wysiwygState.packetCheck.theme, 'dark');
    assert.equal(wysiwygState.packetCheck.hasRed, true);
    assert.equal(wysiwygState.packetCheck.hasFlag, true);
    assert.equal(wysiwygState.packetCheck.hasTitle, true);
    assert.deepEqual(wysiwygState.packetCheck.targets, ['0-15', '16-31', '32']);
    assert.deepEqual(wysiwygState.broken, [], 'Packet, Radar, JSON, and ZenUML must survive tool + theme + title');
    assert.deepEqual(wysiwygState.nonNested, { flowCount: 1, packetCount: 1, errCount: 0 });

    // 7. Every tool of every diagram type, clicked on an empty document, keeps its own content
    //    and renders; inline grammar expressions land before a rule's terminating ';' (#271)
    const toolSweep = await page.eval(() => {
      const src = document.getElementById('source');
      const mmSel = document.getElementById('rb-mermaid-diagram');
      const reset = () => {
        src.value = '';
        src.setSelectionRange(0, 0);
        src.dispatchEvent(new Event('input'));
      };
      const lost = [];
      let checked = 0;
      for (const id of [...mmSel.options].map(o => o.value).filter(Boolean)) {
        const diag = SZ.MermaidCatalog.getDiagram(id);
        (diag.tools || []).forEach((tool, i) => {
          reset();
          mmSel.value = id;
          mmSel.dispatchEvent(new Event('change'));
          document.querySelector('#mm-context-tools button[data-action="mermaid-tool:' + id + ':' + i + '"]').click();
          ++checked;
          const svg = document.querySelector('#preview svg[data-diagram-type="' + id + '"]');
          const key = tool.snippet.trim().split('\n').pop().replace(/^[\d+-]+:\s*/, '').replace(/,$/, '').trim();
          if (!svg || document.querySelector('#preview .mermaid-error') || (!/^title$/i.test(tool.label) && !src.value.includes(key)))
            lost.push(id + ':' + tool.label);
        });
      }

      reset();
      document.querySelector('#ribbon-mermaid button[data-mermaid-id="railroad"]').click();
      mmSel.value = 'railroad';
      mmSel.dispatchEvent(new Event('change'));
      document.querySelector('#mm-context-tools button[data-action="mermaid-tool:railroad:1"]').click();
      const railroadLine = src.value.split('\n').filter(l => l.includes('choice(terminal("x")'))[0] || '';
      const railroadSvg = document.querySelector('#preview svg[data-diagram-type="railroad"]');
      return { checked, lost, railroadLine, railroadHasX: !!railroadSvg && [...railroadSvg.querySelectorAll('text')].some(t => t.textContent.trim() === 'x') };
    });
    assert.ok(toolSweep.checked > 150, 'Tool sweep must cover all diagram tools');
    assert.deepEqual(toolSweep.lost, [], 'Tools whose snippet alone cannot render must apply inside the template');
    assert.match(toolSweep.railroadLine, /choice\(terminal\("x"\), terminal\("y"\)\) ;$/);
    assert.equal(toolSweep.railroadHasX, true);

    // 8. Malformed Mermaid block degrades gracefully without breaking surrounding Markdown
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
