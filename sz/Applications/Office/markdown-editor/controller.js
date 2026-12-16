;(function() {
  'use strict';

  const { User32, Kernel32, ComDlg32 } = SZ.Dlls || {};

  // -----------------------------------------------------------------------
  // State
  // -----------------------------------------------------------------------
  let currentFilePath = null;
  let currentFileName = 'Untitled';
  let currentFlavor = 'gfm';
  let dirty = false;
  let savedContent = '';
  let updateTimer = null;
  const UPDATE_DELAY = 300;

  const FLAVOR_META = {
    commonmark: { label: 'CommonMark', hint: 'Core headings, lists, links & code' },
    gfm: { label: 'GitHub (GFM)', hint: 'Tables, Tasks, Alerts, Footnotes' },
    extended: { label: 'Extended', hint: 'GFM + Mark, Sup/Sub, Defs, Math, YAML' },
    obsidian: { label: 'Obsidian / Wiki', hint: 'GFM + [[Links]], #Tags, Callouts, Math' }
  };

  const MERMAID_TEMPLATES = {
    'mermaid-tpl-flowchart': '```mermaid\nflowchart TD\n  A([Start]) --> B{Valid input?}\n  B -->|Yes| C[Process Data]\n  B -->|No| D[Show Error]\n  C --> E[(Save DB)]\n  D --> A\n```',
    'mermaid-tpl-sequence': '```mermaid\nsequenceDiagram\n  actor User\n  participant App\n  participant API\n  User->>App: Submit form\n  App->>API: POST /items\n  API-->>App: 201 Created\n  Note over App,API: Cached for 60s\n  App-->>User: Success\n```',
    'mermaid-tpl-class': '```mermaid\nclassDiagram\n  class Document {\n    +String title\n    +String flavor\n    +render() String\n  }\n  class MarkdownDoc {\n    +parse()\n  }\n  Document <|-- MarkdownDoc : extends\n```',
    'mermaid-tpl-state': '```mermaid\nstateDiagram-v2\n  [*] --> Draft\n  Draft --> Review : submit\n  Review --> Published : approve\n  Review --> Draft : revise\n  Published --> [*]\n```',
    'mermaid-tpl-er': '```mermaid\nerDiagram\n  USER ||--o{ DOCUMENT : owns\n  DOCUMENT ||--|{ REVISION : has\n  USER {\n    int id PK\n    string name\n  }\n  DOCUMENT {\n    int id PK\n    string title\n  }\n```',
    'mermaid-tpl-mindmap': '```mermaid\nmindmap\n  root((Markdown))\n    Flavors\n      CommonMark\n      GitHub GFM\n      Obsidian\n    Diagrams\n      Flowchart\n      Sequence\n      Gantt\n```',
    'mermaid-tpl-gitgraph': '```mermaid\ngitGraph\n  commit id: "init"\n  branch feature\n  checkout feature\n  commit id: "feat"\n  checkout main\n  merge feature tag: "v1.0"\n```',
    'mermaid-tpl-timeline': '```mermaid\ntimeline\n  title Release Roadmap\n  Q1 : Core Parser : Ribbon UI\n  Q2 : Markdown Flavors : Alerts\n  Q3 : Mermaid Diagrams : SVG Export\n```',
    'mermaid-tpl-gantt': '```mermaid\ngantt\n  title Project Schedule\n  dateFormat YYYY-MM-DD\n  section Planning\n  Spec & Design :done, d1, 2026-01-01, 4d\n  section Implementation\n  Core Features :active, c1, after d1, 6d\n  Verification  :crit, t1, after c1, 3d\n```',
    'mermaid-tpl-pie': '```mermaid\npie title Document Sections\n  "Prose" : 45\n  "Code Samples" : 25\n  "Tables" : 15\n  "Diagrams" : 15\n```',
    'mermaid-tpl-xychart': '```mermaid\nxychart-beta\n  title "Monthly Releases"\n  x-axis [Jan, Feb, Mar, Apr, May]\n  y-axis "Count" 0 --> 25\n  bar [8, 12, 16, 14, 22]\n  line [6, 10, 15, 18, 21]\n```',
    'mermaid-tpl-quadrant': '```mermaid\nquadrantChart\n  title Feature Priority\n  x-axis Low Effort --> High Effort\n  y-axis Low Impact --> High Impact\n  quadrant-1 Strategic\n  quadrant-2 Quick Wins\n  quadrant-3 Fill-Ins\n  quadrant-4 Reconsider\n  Flavors: [0.35, 0.82]\n  Mermaid: [0.68, 0.88]\n  Export: [0.25, 0.45]\n```'
  };

  const MERMAID_SNIPPETS = {
    'mermaid-node-rect': '  A[Rectangle Node]\n',
    'mermaid-node-round': '  B(Rounded Node)\n',
    'mermaid-node-decision': '  C{Decision?}\n',
    'mermaid-node-stadium': '  S([Start / End])\n',
    'mermaid-node-database': '  DB[(Database)]\n',
    'mermaid-node-hexagon': '  H{{Preparation}}\n',
    'mermaid-edge-solid': '  A --> B\n',
    'mermaid-edge-dotted': '  A -.-> B\n',
    'mermaid-edge-thick': '  A ==> B\n',
    'mermaid-edge-labeled': '  A -->|label| B\n',
    'mermaid-edge-bidir': '  A <--> B\n',
    'mermaid-block-subgraph': '  subgraph GroupTitle [Group]\n    N1[Step 1] --> N2[Step 2]\n  end\n',
    'mermaid-seq-participant': '  participant Service as Service Name\n',
    'mermaid-seq-sync': '  Alice->>Bob: Request\n',
    'mermaid-seq-reply': '  Bob-->>Alice: Response\n',
    'mermaid-seq-note': '  Note over Alice,Bob: Important note\n',
    'mermaid-seq-alt': '  alt Success\n    Bob-->>Alice: 200 OK\n  else Failure\n    Bob-->>Alice: 500 Error\n  end\n',
    'mermaid-seq-loop': '  loop Every minute\n    Alice->>Bob: Heartbeat\n  end\n'
  };

  const source = document.getElementById('source');
  const preview = document.getElementById('preview');
  const splitContainer = document.getElementById('split-container');
  const splitter = document.getElementById('splitter');

  const FILE_FILTERS = [
    { name: 'Markdown Files', ext: ['md', 'markdown', 'mkd'] },
    { name: 'Text Files', ext: ['txt'] },
    { name: 'All Files', ext: ['*'] }
  ];

  // -----------------------------------------------------------------------
  // Window title
  // -----------------------------------------------------------------------
  function updateTitle() {
    const prefix = dirty ? '*' : '';
    const title = prefix + currentFileName + ' - Markdown Editor';
    document.title = title;
    User32.SetWindowText(title);
  }

  // -----------------------------------------------------------------------
  // Dirty tracking
  // -----------------------------------------------------------------------
  source.addEventListener('input', () => {
    const nowDirty = source.value !== savedContent;
    if (nowDirty !== dirty) {
      dirty = nowDirty;
      updateTitle();
    }
    schedulePreviewUpdate();
    updateStatusBar();
  });

  // -----------------------------------------------------------------------
  // Markdown rendering
  // -----------------------------------------------------------------------
  function schedulePreviewUpdate() {
    if (updateTimer)
      clearTimeout(updateTimer);
    updateTimer = setTimeout(renderPreview, UPDATE_DELAY);
  }

  function renderPreview() {
    updateTimer = null;
    preview.innerHTML = markdownToHtml(source.value);
  }

  function markdownToHtml(md) {
    return SZ.MarkdownParser.markdownToHtml(md, {
      flavor: currentFlavor,
      mermaidRenderer: SZ.MermaidRenderer || null
    });
  }

  // -----------------------------------------------------------------------
  // Markdown flavor state & flavor-aware ribbon groups
  // -----------------------------------------------------------------------
  const rbFlavor = document.getElementById('rb-flavor');
  const rbFlavorHint = document.getElementById('rb-flavor-hint');
  const statusFlavor = document.getElementById('status-flavor');

  function setFlavor(flavor) {
    const key = FLAVOR_META[flavor] ? flavor : 'gfm';
    currentFlavor = key;
    const meta = FLAVOR_META[key];
    if (rbFlavor && rbFlavor.value !== key)
      rbFlavor.value = key;
    if (rbFlavorHint)
      rbFlavorHint.textContent = meta.hint;
    if (statusFlavor)
      statusFlavor.textContent = 'Flavor: ' + meta.label;

    const flavorEls = document.querySelectorAll('[data-flavors]');
    for (let i = 0; i < flavorEls.length; ++i) {
      const el = flavorEls[i];
      const allowed = String(el.getAttribute('data-flavors') || '').split(',').map(s => s.trim());
      if (el.classList)
        el.classList.toggle('flavor-hidden', allowed.indexOf(key) === -1);
    }

    renderPreview();
  }

  if (rbFlavor && typeof rbFlavor.addEventListener === 'function') {
    rbFlavor.addEventListener('change', () => setFlavor(rbFlavor.value));
  }

  // -----------------------------------------------------------------------
  // Action handler
  // -----------------------------------------------------------------------
  function handleAction(action) {
    switch (action) {
      case 'new': doNew(); break;
      case 'open': doOpen(); break;
      case 'save': doSave(); break;
      case 'save-as': doSaveAs(); break;
      case 'exit': doExit(); break;
      case 'undo': document.execCommand('undo'); source.focus(); break;
      case 'redo': document.execCommand('redo'); source.focus(); break;
      case 'cut': document.execCommand('cut'); source.focus(); break;
      case 'copy': document.execCommand('copy'); source.focus(); break;
      case 'paste':
        navigator.clipboard.readText().then(text => {
          const start = source.selectionStart;
          const end = source.selectionEnd;
          source.setRangeText(text, start, end, 'end');
          source.dispatchEvent(new Event('input'));
          source.focus();
        }).catch(() => {
          document.execCommand('paste');
          source.focus();
        });
        break;
      case 'select-all': source.select(); source.focus(); break;
      case 'view-split': setViewMode('split'); break;
      case 'view-source': setViewMode('source-only'); break;
      case 'view-preview': setViewMode('preview-only'); break;
      case 'insert-heading': prefixSelectedLines('# '); break;
      case 'insert-bold': wrapSelection('**'); break;
      case 'insert-italic': wrapSelection('*'); break;
      case 'insert-strikethrough': wrapSelection('~~'); break;
      case 'insert-code': wrapSelection('`'); break;
      case 'insert-link': insertLink(); break;
      case 'insert-image': insertImage(); break;
      case 'insert-list': prefixSelectedLines('- '); break;
      case 'insert-olist': prefixSelectedLines((_, idx) => (idx + 1) + '. '); break;
      case 'insert-task-list': prefixSelectedLines('- [ ] '); break;
      case 'insert-hr': insertBlock('---'); break;
      case 'insert-blockquote': prefixSelectedLines('> '); break;
      case 'insert-code-block': wrapSelection('```\n', '\n```', 'code'); break;
      case 'insert-table':
        insertBlock('| Header 1 | Header 2 | Header 3 |\n| --- | --- | --- |\n| Cell 1 | Cell 2 | Cell 3 |');
        break;
      case 'insert-footnote':
        insertBlock('Referenced statement[^1].\n\n[^1]: Footnote explanation.');
        break;
      case 'insert-details':
        insertBlock('<details>\n<summary>Click to expand</summary>\n\nHidden details content.\n</details>');
        break;
      case 'insert-kbd':
        wrapSelection('<kbd>', '</kbd>', 'Ctrl+S');
        break;
      case 'insert-alert-note':
        insertBlock('> [!NOTE]\n> Useful information that users should know.');
        break;
      case 'insert-alert-tip':
        insertBlock('> [!TIP]\n> Helpful advice for doing things better.');
        break;
      case 'insert-alert-important':
        insertBlock('> [!IMPORTANT]\n> Key information users need to succeed.');
        break;
      case 'insert-alert-warning':
        insertBlock('> [!WARNING]\n> Urgent info requiring immediate user attention.');
        break;
      case 'insert-alert-caution':
        insertBlock('> [!CAUTION]\n> Advises about risks or negative outcomes.');
        break;
      case 'insert-highlight':
        wrapSelection('==', '==', 'highlighted');
        break;
      case 'insert-superscript':
        wrapSelection('^', '^', '2');
        break;
      case 'insert-subscript':
        wrapSelection('~', '~', '2');
        break;
      case 'insert-deflist':
        insertBlock('Term\n: Definition of the term.');
        break;
      case 'insert-math-inline':
        wrapSelection('$', '$', 'E = mc^2');
        break;
      case 'insert-math-block':
        insertBlock('$$\n\\sum_{i=1}^{n} x_i = \\frac{n(n+1)}{2}\n$$');
        break;
      case 'insert-frontmatter':
        insertBlock('---\ntitle: Document Title\nauthor: Author\ntags: [notes, draft]\n---');
        break;
      case 'insert-wikilink':
        wrapSelection('[[', ']]', 'Page Name');
        break;
      case 'insert-embed':
        wrapSelection('![[', ']]', 'Embedded Note');
        break;
      case 'insert-callout':
        insertBlock('> [!info] Callout Title\n> Details inside this Obsidian callout.');
        break;
      case 'insert-tag':
        insertAtCursor('#topic');
        break;
      case 'print': window.print(); break;
      case 'export-html': doExportHtml(); break;
      case 'zoom-in': doZoom(10); break;
      case 'zoom-out': doZoom(-10); break;
      case 'about': SZ.Dialog.show('dlg-about'); break;
      default:
        if (MERMAID_TEMPLATES[action])
          insertBlock(MERMAID_TEMPLATES[action]);
        else if (MERMAID_SNIPPETS[action])
          insertAtCursor(MERMAID_SNIPPETS[action]);
        break;
    }
  }

  // -----------------------------------------------------------------------
  // Shared ribbon & dialog wiring
  // -----------------------------------------------------------------------
  new SZ.Ribbon({ onAction: handleAction });
  SZ.Dialog.wireAll();

  // -----------------------------------------------------------------------
  // Export as HTML
  // -----------------------------------------------------------------------
  function doExportHtml() {
    const exportCss =
      'body{font-family:Segoe UI,Tahoma,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;line-height:1.55;color:#1e293b}' +
      'table{border-collapse:collapse;margin:8px 0}th,td{border:1px solid #cbd5e1;padding:6px 10px}th{background:#f1f5f9}' +
      'pre,code{font-family:Consolas,monospace;background:#f1f5f9;border-radius:3px}pre{padding:10px;overflow-x:auto}code{padding:1px 4px}pre code{padding:0}' +
      'mark{background:#fef08a;padding:0 3px}kbd{border:1px solid #94a3b8;border-bottom-width:2px;border-radius:3px;padding:1px 5px;font-size:0.85em}' +
      '.md-callout{border-left:4px solid #2563eb;background:#eff6ff;padding:8px 12px;margin:10px 0}.md-callout-title{font-weight:700;margin-bottom:4px}' +
      '.md-callout-tip{border-left-color:#16a34a;background:#f0fdf4}.md-callout-important{border-left-color:#7c3aed;background:#f5f3ff}' +
      '.md-callout-warning{border-left-color:#d97706;background:#fffbeb}.md-callout-caution{border-left-color:#dc2626;background:#fef2f2}' +
      '.frontmatter-card{border:1px solid #cbd5e1;border-radius:4px;margin-bottom:14px}.frontmatter-header{background:#f1f5f9;padding:4px 8px;font-weight:700}' +
      '.frontmatter-list{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;padding:6px 8px}.md-math-block{text-align:center;background:#f8fafc;padding:10px;border:1px solid #cbd5e1}' +
      '.wikilink{color:#7c3aed;text-decoration:none;border-bottom:1px dashed #7c3aed}.md-tag{background:#dbeafe;color:#1d4ed8;border-radius:10px;padding:0 6px;font-size:0.85em}' +
      '.mermaid-diagram{text-align:center;margin:12px 0}.mermaid-svg{max-width:100%;height:auto}';
    const html = '<!DOCTYPE html>\n<html>\n<head><meta charset="UTF-8"><title>' +
      currentFileName.replace(/\.[^.]+$/, '') +
      '</title><style>' + exportCss + '</style></head>\n<body>\n' + markdownToHtml(source.value) + '\n</body>\n</html>';
    const blob = new Blob([html], { type: 'text/html' });
    const name = (currentFileName.replace(/\.[^.]+$/, '') || 'Untitled') + '.html';
    ComDlg32.ExportFile(blob, name);
  }

  // -----------------------------------------------------------------------
  // Zoom
  // -----------------------------------------------------------------------
  let mdZoomLevel = 100;
  const rbZoomSlider = document.getElementById('rb-zoom-slider');
  const rbZoomValue = document.getElementById('rb-zoom-value');
  const statusZoomCtrl = new SZ.ZoomControl(document.getElementById('status-zoom-ctrl'), {
    min: 25, max: 300, step: 1, value: 100,
    onChange: v => applyMdZoom(v),
    onZoomIn: () => applyMdZoom(mdZoomLevel + 10),
    onZoomOut: () => applyMdZoom(mdZoomLevel - 10),
  });

  function applyMdZoom(pct) {
    mdZoomLevel = Math.max(25, Math.min(300, pct));
    const scale = mdZoomLevel / 100;
    source.style.fontSize = (13 * scale) + 'px';
    preview.style.fontSize = (12 * scale) + 'px';
    rbZoomValue.textContent = mdZoomLevel + '%';
    rbZoomSlider.value = mdZoomLevel;
    statusZoomCtrl.value = mdZoomLevel;
  }

  function doZoom(delta) {
    applyMdZoom(mdZoomLevel + delta);
  }

  rbZoomSlider.addEventListener('input', () => applyMdZoom(parseInt(rbZoomSlider.value, 10)));

  // -----------------------------------------------------------------------
  // Text insertion helpers
  // -----------------------------------------------------------------------
  function insertAtCursor(text) {
    const pos = source.selectionStart;
    source.setRangeText(text, pos, source.selectionEnd, 'end');
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  function insertBlock(blockText) {
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const before = source.value.slice(0, start);
    const after = source.value.slice(end);
    const lead = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
    const trail = after.length > 0 && !after.startsWith('\n') ? '\n' : '\n';
    source.setRangeText(lead + blockText + trail, start, end, 'end');
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  function prefixSelectedLines(prefixOrFn) {
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const text = source.value;
    if (start === end) {
      const lineStart = text.lastIndexOf('\n', start - 1) + 1;
      const prefix = typeof prefixOrFn === 'function' ? prefixOrFn('', 0) : prefixOrFn;
      source.setRangeText(prefix, lineStart, lineStart, 'end');
      source.setSelectionRange(start + prefix.length, start + prefix.length);
      source.dispatchEvent(new Event('input'));
      source.focus();
      return;
    }
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let lineEnd = text.indexOf('\n', end);
    if (lineEnd === -1)
      lineEnd = text.length;
    const block = text.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const prefixed = lines.map((line, idx) => {
      const prefix = typeof prefixOrFn === 'function' ? prefixOrFn(line, idx) : prefixOrFn;
      return prefix + line;
    }).join('\n');
    source.setRangeText(prefixed, lineStart, lineEnd, 'select');
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  function wrapSelection(wrap, wrapEnd, placeholder) {
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const selected = source.value.substring(start, end);
    const endWrap = wrapEnd || wrap;
    const fallback = placeholder || 'text';
    const replacement = wrap + (selected || fallback) + endWrap;
    source.setRangeText(replacement, start, end, 'select');
    if (!selected)
      source.setSelectionRange(start + wrap.length, start + wrap.length + fallback.length);
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  function insertLink() {
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const selected = source.value.substring(start, end);
    const text = selected || 'link text';
    const md = '[' + text + '](url)';
    source.setRangeText(md, start, end, 'end');
    if (selected) {
      const urlStart = start + 1 + text.length + 2;
      source.setSelectionRange(urlStart, urlStart + 3);
    } else {
      source.setSelectionRange(start + 1, start + 1 + text.length);
    }
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  function insertImage() {
    const start = source.selectionStart;
    const end = source.selectionEnd;
    const selected = source.value.substring(start, end);
    const alt = selected || 'alt text';
    const md = '![' + alt + '](url)';
    source.setRangeText(md, start, end, 'end');
    if (selected) {
      const urlStart = start + 2 + alt.length + 2;
      source.setSelectionRange(urlStart, urlStart + 3);
    } else {
      source.setSelectionRange(start + 2, start + 2 + alt.length);
    }
    source.dispatchEvent(new Event('input'));
    source.focus();
  }

  // -----------------------------------------------------------------------
  // View mode
  // -----------------------------------------------------------------------
  let currentViewMode = 'split';

  function setViewMode(mode) {
    splitContainer.className = 'split-container ' + mode;
    currentViewMode = mode;
    if (mode === 'preview-only')
      renderPreview();
    const actionMap = { 'split': 'view-split', 'source-only': 'view-source', 'preview-only': 'view-preview' };
    for (const btn of document.querySelectorAll('.rb-btn[data-action^="view-"]'))
      btn.classList.toggle('active', btn.dataset.action === actionMap[mode]);
  }

  // -----------------------------------------------------------------------
  // Splitter drag
  // -----------------------------------------------------------------------
  splitter.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    splitter.setPointerCapture(e.pointerId);

    const containerRect = splitContainer.getBoundingClientRect();
    const sourcePane = document.querySelector('.source-pane');

    const onMove = (me) => {
      const x = me.clientX - containerRect.left;
      const ratio = x / containerRect.width;
      const clamped = Math.max(0.2, Math.min(0.8, ratio));
      sourcePane.style.flex = 'none';
      sourcePane.style.width = (clamped * 100) + '%';
    };

    const onUp = () => {
      splitter.removeEventListener('pointermove', onMove);
      splitter.removeEventListener('pointerup', onUp);
    };

    splitter.addEventListener('pointermove', onMove);
    splitter.addEventListener('pointerup', onUp);
  });

  // -----------------------------------------------------------------------
  // File operations
  // -----------------------------------------------------------------------
  function doNew() {
    if (dirty) {
      promptSaveChanges((result) => {
        if (result === 'yes')
          doSave(() => resetEditor());
        else if (result === 'no')
          resetEditor();
      });
      return;
    }
    resetEditor();
  }

  function resetEditor() {
    source.value = '';
    savedContent = '';
    currentFilePath = null;
    currentFileName = 'Untitled';
    dirty = false;
    updateTitle();
    renderPreview();
    updateStatusBar();
    source.focus();
  }

  function doOpen() {
    if (dirty) {
      promptSaveChanges((result) => {
        if (result === 'yes')
          doSave(() => showOpenDialog());
        else if (result === 'no')
          showOpenDialog();
      });
      return;
    }
    showOpenDialog();
  }

  async function showOpenDialog() {
    const result = await ComDlg32.GetOpenFileName({
      filters: FILE_FILTERS,
      initialDir: '/user/documents',
      title: 'Open',
    });
    if (!result.cancelled && result.path)
      loadFile(result.path);
  }

  async function loadFile(path, content) {
    if (content == null) {
      try {
        content = await Kernel32.ReadAllText(path);
      } catch (err) {
        await User32.MessageBox('Could not open file: ' + err.message, 'Markdown Editor', MB_OK);
        return;
      }
    }
    source.value = content != null ? String(content) : '';
    savedContent = source.value;
    currentFilePath = path;
    const parts = path.split('/');
    currentFileName = parts[parts.length - 1] || 'Untitled';
    dirty = false;
    updateTitle();
    renderPreview();
    updateStatusBar();
    source.focus();
  }

  function doSave(callback) {
    if (!currentFilePath) {
      doSaveAs(callback);
      return;
    }
    saveToPath(currentFilePath, callback);
  }

  async function doSaveAs(callback) {
    const result = await ComDlg32.GetSaveFileName({
      filters: FILE_FILTERS,
      initialDir: '/user/documents',
      defaultName: currentFileName || 'Untitled.md',
      title: 'Save As',
      content: source.value,
    });
    if (!result.cancelled && result.path) {
      currentFilePath = result.path;
      const parts = result.path.split('/');
      currentFileName = parts[parts.length - 1] || 'Untitled';
      await saveToPath(result.path, callback);
    }
  }

  async function saveToPath(path, callback) {
    try {
      await Kernel32.WriteFile(path, source.value);
    } catch (err) {
      await User32.MessageBox('Could not save file: ' + err.message, 'Markdown Editor', MB_OK);
      return;
    }
    savedContent = source.value;
    currentFilePath = path;
    const parts = path.split('/');
    currentFileName = parts[parts.length - 1] || 'Untitled';
    dirty = false;
    updateTitle();
    if (typeof callback === 'function')
      callback();
  }

  function doExit() {
    if (dirty) {
      promptSaveChanges((result) => {
        if (result === 'yes')
          doSave(() => User32.DestroyWindow());
        else if (result === 'no')
          User32.DestroyWindow();
      });
      return;
    }
    User32.DestroyWindow();
  }

  // -----------------------------------------------------------------------
  // Dialog helpers
  // -----------------------------------------------------------------------
  function promptSaveChanges(callback) {
    SZ.Dialog.show('dlg-save-changes').then(callback);
  }

  // -----------------------------------------------------------------------
  // Status bar
  // -----------------------------------------------------------------------
  const statusPos = document.getElementById('status-pos');
  const statusWords = document.getElementById('status-words');

  function updateStatusBar() {
    const text = source.value;
    const pos = source.selectionStart;
    const before = text.substring(0, pos);
    const lines = before.split('\n');
    const line = lines.length;
    const col = lines[lines.length - 1].length + 1;
    statusPos.textContent = 'Ln ' + line + ', Col ' + col;

    const trimmed = text.trim();
    const wordCount = trimmed === '' ? 0 : trimmed.split(/\s+/).length;
    statusWords.textContent = 'Words: ' + wordCount;
  }

  source.addEventListener('click', updateStatusBar);
  source.addEventListener('keyup', updateStatusBar);

  // -----------------------------------------------------------------------
  // Keyboard shortcuts
  // -----------------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey)
      return;

    const key = e.key.toLowerCase();
    if (e.shiftKey) {
      if (key === 'x') {
        e.preventDefault();
        handleAction('insert-strikethrough');
      }
      return;
    }

    switch (key) {
      case 'n':
        e.preventDefault();
        handleAction('new');
        break;
      case 'o':
        e.preventDefault();
        handleAction('open');
        break;
      case 's':
        e.preventDefault();
        handleAction('save');
        break;
      case 'b':
        e.preventDefault();
        handleAction('insert-bold');
        break;
      case 'i':
        e.preventDefault();
        handleAction('insert-italic');
        break;
      case 'k':
        e.preventDefault();
        handleAction('insert-link');
        break;
      case 'e':
        e.preventDefault();
        handleAction('insert-code');
        break;
      case 'p':
        e.preventDefault();
        handleAction('print');
        break;
    }
  });

  // -----------------------------------------------------------------------
  // Tab key inserts spaces in source
  // -----------------------------------------------------------------------
  source.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const pos = source.selectionStart;
      source.setRangeText('  ', pos, source.selectionEnd, 'end');
      source.dispatchEvent(new Event('input'));
    }
  });

  // -----------------------------------------------------------------------
  // Init
  // -----------------------------------------------------------------------
  setFlavor(currentFlavor);
  const cmd = Kernel32.GetCommandLine();
  if (cmd.path)
    loadFile(cmd.path);
  else {
    updateTitle();
    renderPreview();
    updateStatusBar();
  }
  source.focus();

  // the desktop's close button asks to save, like File > Exit
  User32.RegisterWindowProc((msg) => {
    if (msg !== WM_CLOSE)
      return false;
    doExit();
    return true;
  });
})();
