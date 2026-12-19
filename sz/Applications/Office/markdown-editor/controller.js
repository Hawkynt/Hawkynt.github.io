;(function() {
  'use strict';

  const { User32, Kernel32, ComDlg32 } = SZ.Dlls || {};

  // -----------------------------------------------------------------------
  // State
  // -----------------------------------------------------------------------
  let currentFilePath = null;
  let currentFileName = 'Untitled';
  let currentFlavor = 'gfm';
  let activeMermaidType = 'flowchart';
  let dirty = false;
  let savedContent = '';
  let updateTimer = null;
  const UPDATE_DELAY = 300;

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
    detectMermaidAtCursor();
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
    if (updateTimer) {
      clearTimeout(updateTimer);
      updateTimer = null;
    }
    preview.innerHTML = markdownToHtml(source.value);
  }

  function markdownToHtml(md) {
    return SZ.MarkdownParser.markdownToHtml(md, {
      flavor: currentFlavor,
      mermaidRenderer: SZ.MermaidRenderer || null
    });
  }

  // -----------------------------------------------------------------------
  // Markdown flavor state & capability-driven flavor-aware ribbon groups
  // -----------------------------------------------------------------------
  const rbFlavor = document.getElementById('rb-flavor');
  const rbFlavorHint = document.getElementById('rb-flavor-hint');
  const statusFlavor = document.getElementById('status-flavor');

  function getActiveFeatures() {
    return SZ.MarkdownParser && typeof SZ.MarkdownParser.getFlavorFeatures === 'function'
      ? SZ.MarkdownParser.getFlavorFeatures(currentFlavor)
      : { id: 'gfm', label: 'GitHub (GFM)', hint: '' };
  }

  function populateFlavorSelector() {
    const list = SZ.MarkdownParser && SZ.MarkdownParser.FLAVOR_LIST;
    if (!list || !rbFlavor || typeof document.createElement !== 'function' || !rbFlavor.appendChild)
      return;
    rbFlavor.innerHTML = '';
    const groups = new Map();
    for (let i = 0; i < list.length; ++i) {
      const f = list[i];
      const gName = f.group || 'Other';
      if (!groups.has(gName))
        groups.set(gName, []);
      groups.get(gName).push(f);
    }
    groups.forEach((items, gName) => {
      const og = document.createElement('optgroup');
      og.label = gName;
      for (let i = 0; i < items.length; ++i) {
        const opt = document.createElement('option');
        opt.value = items[i].id;
        opt.textContent = items[i].label;
        og.appendChild(opt);
      }
      rbFlavor.appendChild(og);
    });
    rbFlavor.value = currentFlavor;
  }

  function checkFeature(f, cap) {
    switch (cap) {
      case 'anyDel': return !!(f.strikethrough || f.criticDel || f.gitlabDiff);
      case 'criticOrGitlabDel': return !!(f.criticDel || f.gitlabDiff);
      case 'anyIns': return !!(f.criticIns || f.plusIns || f.gitlabDiff);
      case 'anyMark': return !!(f.highlight || f.criticMark);
      case 'sup': return !!(f.supStyle || f.supSub);
      case 'subscript': return !!(f.subscript || f.supSub);
      case 'toc': return !!f.tocStyle;
      case 'mathInline': return !!(f.mathDollar || f.mathLatex || f.mathMarkua);
      case 'mathBlock': return !!(f.mathDollar || f.mathLatex || f.mathFence);
      case 'gfmExtras': return !!(f.footnotes || f.safeHtml);
      case 'alertsOnly': return !!(f.alerts && !f.obsidianCallouts);
      case 'obsidian': return !!(f.wikilinks || f.obsidianCallouts);
      case 'dialectExt':
        return !!(f.highlight || f.criticMark || f.criticIns || f.criticDel || f.plusIns || f.gitlabDiff ||
          f.supStyle || f.subscript || f.supSub || f.abbreviations || f.defLists || f.tocStyle ||
          f.math || f.frontMatter || f.smartTypo);
      case 'dialectBlocks':
        return !!(f.math || f.tocStyle || f.abbreviations || f.frontMatter || f.defLists || f.obsidianCallouts);
      default:
        return !!f[cap];
    }
  }

  function setFlavor(flavor) {
    const f = SZ.MarkdownParser && typeof SZ.MarkdownParser.getFlavorFeatures === 'function'
      ? SZ.MarkdownParser.getFlavorFeatures(flavor)
      : { id: 'gfm', label: 'GitHub (GFM)', hint: '' };
    currentFlavor = f.id;
    if (rbFlavor && rbFlavor.value !== f.id)
      rbFlavor.value = f.id;
    if (rbFlavorHint)
      rbFlavorHint.textContent = f.hint || f.label;
    if (statusFlavor)
      statusFlavor.textContent = 'Flavor: ' + f.label;

    const featureEls = document.querySelectorAll('[data-feature]');
    for (let i = 0; i < featureEls.length; ++i) {
      const el = featureEls[i];
      const cap = el.getAttribute('data-feature');
      if (el.classList)
        el.classList.toggle('flavor-hidden', !checkFeature(f, cap));
    }

    renderPreview();
  }

  if (rbFlavor && typeof rbFlavor.addEventListener === 'function') {
    rbFlavor.addEventListener('change', () => setFlavor(rbFlavor.value));
  }

  // -----------------------------------------------------------------------
  // Mermaid 38-group catalog & live in-block editing/styling ribbon
  // -----------------------------------------------------------------------
  const rbMermaidDiagram = document.getElementById('rb-mermaid-diagram');
  const rbMermaidHint = document.getElementById('rb-mermaid-hint');
  const mmContextTools = document.getElementById('mm-context-tools');
  const mmContextLabel = document.getElementById('mm-context-label');
  const mmBlockBadge = document.getElementById('mm-block-badge');
  const rbMmTarget = document.getElementById('rb-mm-target');
  const rbMmFill = document.getElementById('rb-mm-fill');
  const rbMmStroke = document.getElementById('rb-mm-stroke');
  const rbMmTheme = document.getElementById('rb-mm-theme');
  const ribbonTabMermaid = document.getElementById('ribbon-tab-mermaid');
  let activeMermaidBlock = null;

  function populateMermaidRibbon() {
    const catalog = SZ.MermaidCatalog;
    if (!catalog || typeof document.createElement !== 'function')
      return;

    if (rbMermaidDiagram && rbMermaidDiagram.appendChild) {
      rbMermaidDiagram.innerHTML = '';
      for (let ci = 0; ci < catalog.CATEGORIES.length; ++ci) {
        const cat = catalog.CATEGORIES[ci];
        const og = document.createElement('optgroup');
        og.label = cat.label;
        const items = catalog.DIAGRAMS.filter(d => d.group === cat.id);
        for (let i = 0; i < items.length; ++i) {
          const opt = document.createElement('option');
          opt.value = items[i].id;
          opt.textContent = items[i].icon + ' ' + items[i].title;
          og.appendChild(opt);
        }
        rbMermaidDiagram.appendChild(og);
      }
      rbMermaidDiagram.addEventListener('change', () => setActiveMermaidType(rbMermaidDiagram.value, false));
    }

    // Populate the 5 categorized gallery groups (35 total buttons, 2 rows per column)
    for (let ci = 0; ci < catalog.CATEGORIES.length; ++ci) {
      const cat = catalog.CATEGORIES[ci];
      const host = document.getElementById('mm-gallery-' + cat.id);
      if (!host || !host.appendChild)
        continue;
      host.innerHTML = '';
      const items = catalog.DIAGRAMS.filter(d => d.group === cat.id);
      for (let i = 0; i < items.length; i += 2) {
        const stack = document.createElement('div');
        stack.className = 'rb-stack';
        for (let k = i; k < Math.min(i + 2, items.length); ++k) {
          const d = items[k];
          const btn = document.createElement('button');
          btn.className = 'rb-btn rb-btn-sm rb-btn-mm';
          const action = 'mermaid-tpl:' + d.id;
          btn.setAttribute('data-action', action);
          btn.setAttribute('data-mermaid-id', d.id);
          btn.title = 'Insert ' + d.title + ' template';
          btn.innerHTML = '<span class="rb-icon">' + d.icon + '</span><span class="rb-label">' + d.label + '</span>';
          btn.addEventListener('click', () => handleAction(action));
          stack.appendChild(btn);
        }
        host.appendChild(stack);
      }
    }

    if (rbMmTheme && typeof rbMmTheme.addEventListener === 'function')
      rbMmTheme.addEventListener('change', () => applyMermaidTheme(rbMmTheme.value));

    setActiveMermaidType(activeMermaidType, false);
  }

  function setActiveMermaidType(typeId, fromCursor) {
    const catalog = SZ.MermaidCatalog;
    if (!catalog)
      return;
    const diagram = catalog.getDiagram(typeId);
    activeMermaidType = diagram.id;
    if (rbMermaidDiagram && rbMermaidDiagram.value !== diagram.id)
      rbMermaidDiagram.value = diagram.id;
    if (rbMermaidHint)
      rbMermaidHint.textContent = (fromCursor ? 'Auto-detected: ' : 'Selected: ') + diagram.title;
    if (mmContextLabel)
      mmContextLabel.textContent = diagram.label + ' Tools';

    if (mmContextTools && typeof document.createElement === 'function' && mmContextTools.appendChild) {
      mmContextTools.innerHTML = '';
      const tools = diagram.tools || [];
      const half = Math.ceil(tools.length / 2);
      const stack = document.createElement('div');
      stack.className = 'rb-stack';
      for (let rowIdx = 0; rowIdx < 2; ++rowIdx) {
        const slice = rowIdx === 0 ? tools.slice(0, half) : tools.slice(half);
        if (slice.length === 0)
          continue;
        const row = document.createElement('div');
        row.className = 'rb-row';
        for (let ti = 0; ti < slice.length; ++ti) {
          const tool = slice[ti];
          const idx = rowIdx === 0 ? ti : (half + ti);
          const btn = document.createElement('button');
          btn.className = 'rb-btn rb-fmt';
          const action = 'mermaid-tool:' + diagram.id + ':' + idx;
          btn.setAttribute('data-action', action);
          btn.title = tool.title;
          btn.textContent = tool.icon + ' ' + tool.label;
          btn.addEventListener('click', () => handleAction(action));
          row.appendChild(btn);
        }
        stack.appendChild(row);
      }
      mmContextTools.appendChild(stack);
    }

    const galleryBtns = document.querySelectorAll('#ribbon-mermaid .rb-btn-mm[data-mermaid-id]');
    for (let i = 0; i < galleryBtns.length; ++i) {
      const b = galleryBtns[i];
      if (b.classList)
        b.classList.toggle('mm-active-tpl', b.getAttribute('data-mermaid-id') === diagram.id);
    }
  }

  function findMermaidBlockAtCursor() {
    const text = source.value || '';
    const pos = source.selectionStart || 0;
    const lines = text.split('\n');
    const starts = [];
    let off = 0;
    let curLine = 0;
    for (let i = 0; i < lines.length; ++i) {
      starts.push(off);
      const next = off + lines[i].length + 1;
      if (pos <= next && curLine === 0 && pos >= off)
        curLine = i;
      off = next;
    }
    if (pos >= off && lines.length > 0)
      curLine = lines.length - 1;

    let openLine = -1;
    let fenceChar = '';
    for (let i = curLine; i >= 0; --i) {
      const t = lines[i].trim();
      const openM = /^(`{3,}|~{3,})[ \t]*mermaid\b/i.exec(t);
      if (openM) {
        openLine = i;
        fenceChar = openM[1][0];
        break;
      }
      if (/^(?:`{3,}|~{3,})[ \t]*$/.test(t) && i < curLine)
        return null;
    }
    if (openLine === -1)
      return null;

    let closeLine = lines.length;
    for (let i = openLine + 1; i < lines.length; ++i) {
      const t = lines[i].trim();
      if ((fenceChar === '`' && /^`{3,}[ \t]*$/.test(t)) || (fenceChar === '~' && /^~{3,}[ \t]*$/.test(t))) {
        closeLine = i;
        break;
      }
    }
    if (curLine > closeLine)
      return null;

    const bodyLines = lines.slice(openLine + 1, closeLine);
    const bodyStart = starts[openLine + 1] !== undefined ? starts[openLine + 1] : text.length;
    const bodyEnd = closeLine < lines.length ? starts[closeLine] : text.length;
    return {
      openLine,
      closeLine,
      bodyLines,
      bodyText: bodyLines.join('\n'),
      bodyStart,
      bodyEnd,
      hasClosingFence: closeLine < lines.length
    };
  }

  function replaceActiveMermaidBlock(newBodyLines) {
    const blk = findMermaidBlockAtCursor();
    if (!blk)
      return false;
    const prevPos = source.selectionStart;
    const replacement = newBodyLines.join('\n') + (blk.hasClosingFence ? '\n' : '');
    source.setRangeText(replacement, blk.bodyStart, blk.bodyEnd, 'end');
    const clampedPos = Math.min(prevPos, blk.bodyStart + replacement.length);
    source.setSelectionRange(clampedPos, clampedPos);
    source.dispatchEvent(new Event('input'));
    renderPreview();
    detectMermaidAtCursor();
    source.focus();
    return true;
  }

  function applyMermaidDirection(dir) {
    const blk = findMermaidBlockAtCursor();
    if (!blk)
      return;
    const lines = blk.bodyLines.slice();
    for (let i = 0; i < lines.length; ++i) {
      const t = lines[i].trim();
      if (!t || t.startsWith('%%'))
        continue;
      if (/^(?:flowchart|graph|swimlane(?:-beta)?|agentflow)\b/i.test(t)) {
        if (/\b(?:TD|TB|LR|RL|BT)\b/.test(lines[i]))
          lines[i] = lines[i].replace(/\b(?:TD|TB|LR|RL|BT)\b/, dir);
        else
          lines[i] = lines[i].replace(/\s*$/, ' ' + dir);
        replaceActiveMermaidBlock(lines);
        return;
      }
      if (/^(?:stateDiagram|classDiagram|erDiagram|json|yaml)\b/i.test(t)) {
        const dirIdx = lines.findIndex((l, idx) => idx > i && /^\s*direction\s+(?:TD|TB|LR|RL|BT)\b/i.test(l));
        if (dirIdx !== -1)
          lines[dirIdx] = lines[dirIdx].replace(/\b(?:TD|TB|LR|RL|BT)\b/, dir);
        else
          lines.splice(i + 1, 0, '  direction ' + dir);
        replaceActiveMermaidBlock(lines);
        return;
      }
      break;
    }
  }

  function applyMermaidNodeStyle(fill, stroke, textColor) {
    const blk = findMermaidBlockAtCursor();
    if (!blk)
      return;
    const targetId = (rbMmTarget && rbMmTarget.value) || (activeMermaidBlock && activeMermaidBlock.nodes && activeMermaidBlock.nodes[0]) || 'A';
    const styleLine = '  style ' + targetId + ' fill:' + fill + ',stroke:' + stroke + ',color:' + (textColor || '#0f172a');
    const lines = blk.bodyLines.slice();
    const re = new RegExp('^\\s*style\\s+' + targetId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
    const existing = lines.findIndex(l => re.test(l));
    if (existing !== -1)
      lines[existing] = styleLine;
    else
      lines.push(styleLine);
    replaceActiveMermaidBlock(lines);
  }

  function findFrontmatterBounds(lines) {
    let start = 0;
    while (start < lines.length && (!lines[start].trim() || /^\s*%%/.test(lines[start])))
      ++start;
    if (start < lines.length && /^---[ \t]*$/.test(lines[start])) {
      for (let i = start + 1; i < lines.length; ++i) {
        if (/^---[ \t]*$/.test(lines[i]))
          return { start, end: i };
      }
    }
    return null;
  }

  function applyMermaidTheme(themeName) {
    const blk = findMermaidBlockAtCursor();
    if (!blk)
      return;
    const lines = blk.bodyLines.slice();
    const initRe = /^\s*%%\{\s*init\s*:[\s\S]*?\}%%\s*$/;
    const existing = lines.findIndex(l => initRe.test(l));
    if (themeName === 'default') {
      if (existing !== -1)
        lines.splice(existing, 1);
    } else {
      const directive = "%%{init: {'theme': '" + themeName + "'}}%%";
      if (existing !== -1) {
        lines[existing] = directive;
      } else {
        const fm = findFrontmatterBounds(lines);
        if (fm)
          lines.splice(fm.end + 1, 0, directive);
        else
          lines.unshift(directive);
      }
    }
    replaceActiveMermaidBlock(lines);
  }

  function applyMermaidBlockTitle(titleText) {
    const blk = findMermaidBlockAtCursor();
    if (!blk)
      return;
    const label = titleText || 'Diagram Title';
    const lines = blk.bodyLines.slice();
    const fm = findFrontmatterBounds(lines);
    if (fm) {
      let updated = false;
      for (let i = fm.start + 1; i < fm.end; ++i) {
        if (/^\s*title\s*:/i.test(lines[i])) {
          lines[i] = 'title: "' + label + '"';
          updated = true;
          break;
        }
      }
      if (!updated)
        lines.splice(fm.end, 0, 'title: "' + label + '"');
      replaceActiveMermaidBlock(lines);
      return;
    }

    const tIdx = lines.findIndex(l => /^\s*title\s+/i.test(l));
    if (tIdx !== -1) {
      lines[tIdx] = '  title ' + label;
      replaceActiveMermaidBlock(lines);
      return;
    }

    let hdrIdx = 0;
    while (hdrIdx < lines.length && (!lines[hdrIdx].trim() || /^\s*%%/.test(lines[hdrIdx])))
      ++hdrIdx;
    const hdr = hdrIdx < lines.length ? lines[hdrIdx].trim() : '';
    if (/^(?:pie|gantt|timeline|journey|quadrantChart|xychart|venn|wardley|cynefin|railroad|C4|zenuml|packet(?:-beta)?|radar(?:-beta)?)\b/i.test(hdr)) {
      lines.splice(hdrIdx + 1, 0, '  title ' + label);
    } else {
      lines.splice(0, 0, '---', 'title: "' + label + '"', '---');
    }
    replaceActiveMermaidBlock(lines);
  }

  function updateMermaidBlockUi(blockInfo) {
    activeMermaidBlock = blockInfo;
    const inBlock = !!(blockInfo && blockInfo.type);
    const inBlockEls = document.querySelectorAll('[data-mm-inblock]');
    for (let i = 0; i < inBlockEls.length; ++i) {
      if (inBlockEls[i].classList)
        inBlockEls[i].classList.toggle('flavor-hidden', !inBlock);
    }
    if (ribbonTabMermaid && ribbonTabMermaid.classList)
      ribbonTabMermaid.classList.toggle('mm-in-block', inBlock);
    if (!inBlock)
      return;

    const catalog = SZ.MermaidCatalog;
    const diag = catalog ? catalog.getDiagram(blockInfo.type) : { label: blockInfo.type };
    if (mmBlockBadge) {
      const count = blockInfo.nodes ? blockInfo.nodes.length : 0;
      mmBlockBadge.textContent = diag.label + (count > 0 ? ' (' + count + ')' : '');
    }

    const supportsDir = !!(catalog && catalog.DIRECTIONAL_TYPES && catalog.DIRECTIONAL_TYPES.has(blockInfo.type));
    const dirEls = document.querySelectorAll('[data-mm-directional]');
    for (let i = 0; i < dirEls.length; ++i) {
      if (dirEls[i].classList)
        dirEls[i].classList.toggle('flavor-hidden', !supportsDir);
    }
    const dirBtns = document.querySelectorAll('[data-mm-dir]');
    for (let i = 0; i < dirBtns.length; ++i) {
      const b = dirBtns[i];
      const d = b.getAttribute('data-mm-dir');
      const cur = blockInfo.direction === 'TB' ? 'TD' : blockInfo.direction;
      if (b.classList)
        b.classList.toggle('active', d === cur);
    }

    const supportsStyle = !!(catalog && catalog.STYLEABLE_TYPES && catalog.STYLEABLE_TYPES.has(blockInfo.type));
    const styleEls = document.querySelectorAll('[data-mm-styleable]');
    for (let i = 0; i < styleEls.length; ++i) {
      if (styleEls[i].classList)
        styleEls[i].classList.toggle('flavor-hidden', !supportsStyle);
    }

    if (rbMmTarget && typeof document.createElement === 'function' && rbMmTarget.appendChild) {
      const prevVal = rbMmTarget.value;
      rbMmTarget.innerHTML = '';
      const ids = (blockInfo.nodes && blockInfo.nodes.length) ? blockInfo.nodes : ['A'];
      for (let i = 0; i < ids.length; ++i) {
        const opt = document.createElement('option');
        opt.value = ids[i];
        opt.textContent = ids[i];
        rbMmTarget.appendChild(opt);
      }
      if (ids.indexOf(prevVal) !== -1)
        rbMmTarget.value = prevVal;
    }

    if (rbMmTheme && blockInfo.theme)
      rbMmTheme.value = blockInfo.theme;
  }

  function detectMermaidAtCursor() {
    if (!SZ.MermaidRenderer || !SZ.MermaidCatalog)
      return;
    const blk = findMermaidBlockAtCursor();
    if (!blk) {
      updateMermaidBlockUi(null);
      return;
    }
    const info = typeof SZ.MermaidRenderer.extractBlockEntities === 'function'
      ? SZ.MermaidRenderer.extractBlockEntities(blk.bodyText)
      : { type: SZ.MermaidRenderer.detectDiagramType(blk.bodyText), direction: '', theme: 'default', nodes: [] };
    if (info && info.type) {
      if (info.type !== activeMermaidType)
        setActiveMermaidType(info.type, true);
      updateMermaidBlockUi(info);
    } else {
      updateMermaidBlockUi(null);
    }
  }

  function getDiagramHeaderFromTemplate(diag) {
    const raw = String(diag.template || '')
      .replace(/^```mermaid\n/, '')
      .replace(/\n```$/, '');
    const lines = raw.split('\n');
    const fm = findFrontmatterBounds(lines);
    let idx = fm ? fm.end + 1 : 0;
    while (idx < lines.length && (!lines[idx].trim() || /^\s*%%/.test(lines[idx])))
      ++idx;
    const hdr = idx < lines.length ? lines[idx].trim() : diag.id;
    if (/^pie\b/i.test(hdr))
      return 'pie';
    return hdr;
  }

  function computeNextPacketBit(bodyLines) {
    let nextBit = 0;
    const fm = findFrontmatterBounds(bodyLines);
    const startIdx = fm ? fm.end + 1 : 0;
    for (let i = startIdx; i < bodyLines.length; ++i) {
      const t = bodyLines[i].trim();
      const rel = /^\+(\d+)\s*:/.exec(t);
      if (rel) {
        nextBit += parseInt(rel[1], 10);
        continue;
      }
      const abs = /^(\d+)(?:\s*-\s*(\d+))?\s*:/.exec(t);
      if (abs) {
        const s = parseInt(abs[1], 10);
        const e = abs[2] !== undefined ? parseInt(abs[2], 10) : s;
        if (e >= s)
          nextBit = Math.max(nextBit, e + 1);
      }
    }
    return nextBit;
  }

  function adaptPacketSnippet(snippet, nextBit) {
    const trimmed = snippet.trim();
    const abs = /^(\d+)(?:\s*-\s*(\d+))?\s*:\s*(.+)$/.exec(trimmed);
    if (!abs)
      return trimmed;
    const s = parseInt(abs[1], 10);
    const e = abs[2] !== undefined ? parseInt(abs[2], 10) : s;
    const width = Math.max(1, e - s + 1);
    const endBit = nextBit + width - 1;
    const range = width === 1 ? String(nextBit) : (nextBit + '-' + endBit);
    return range + ': ' + abs[3];
  }

  function insertJsonSnippetIntoBlock(blk, snippet) {
    const cleanProp = snippet.trim().replace(/,\s*$/, '');
    const propLines = cleanProp.split('\n').map((l, idx) => (idx === 0 ? '  ' + l.trimStart() : '  ' + l));
    const lines = blk.bodyLines.slice();
    let closeBraceIdx = -1;
    for (let i = lines.length - 1; i >= 0; --i) {
      if (/^\s*\}\s*$/.test(lines[i])) {
        closeBraceIdx = i;
        break;
      }
    }
    if (closeBraceIdx === -1)
      return false;
    let prevIdx = closeBraceIdx - 1;
    while (prevIdx >= 0 && !lines[prevIdx].trim())
      --prevIdx;
    if (prevIdx >= 0 && !/[{,]\s*$/.test(lines[prevIdx]))
      lines[prevIdx] = lines[prevIdx].replace(/\s*$/, ',');
    lines.splice(closeBraceIdx, 0, ...propLines);
    return replaceActiveMermaidBlock(lines);
  }

  function insertMermaidTemplate(tpl) {
    const existingBlk = findMermaidBlockAtCursor();
    if (existingBlk) {
      const text = source.value || '';
      const lines = text.split('\n');
      let afterPos = text.length;
      if (existingBlk.hasClosingFence) {
        let off = 0;
        for (let i = 0; i <= existingBlk.closeLine && i < lines.length; ++i)
          off += lines[i].length + 1;
        afterPos = Math.min(off, text.length);
      }
      source.setSelectionRange(afterPos, afterPos);
    }
    insertBlock(tpl);
    const fenceIdx = source.value.lastIndexOf('\n```', source.selectionStart);
    if (fenceIdx !== -1)
      source.setSelectionRange(fenceIdx, fenceIdx);
    renderPreview();
    detectMermaidAtCursor();
  }

  function insertMermaidTool(diag, tool) {
    if (!diag || !tool)
      return;
    const blk = findMermaidBlockAtCursor();
    const blkType = blk && SZ.MermaidRenderer ? SZ.MermaidRenderer.detectDiagramType(blk.bodyText) : null;

    if (blk && blkType === diag.id) {
      // Title tool updates/inserts title cleanly at the top of the current block
      if (/^Title$/i.test(tool.label) || /^---\s*\ntitle:/i.test(tool.snippet.trim())) {
        const tm = /title\s*[:\s]\s*"?([^"\n]+)"?/i.exec(tool.snippet);
        applyMermaidBlockTitle(tm ? tm[1].trim() : 'Diagram Title');
        return;
      }

      // Packet tools auto-advance bit ranges instead of overwriting bits 0-15
      if (diag.id === 'packet') {
        const lines = blk.bodyLines.slice();
        const nextBit = computeNextPacketBit(lines);
        const adapted = adaptPacketSnippet(tool.snippet, nextBit);
        let insertAt = lines.length;
        while (insertAt > 0 && /^\s*(?:style|classDef|class|linkStyle|click)\s+/i.test(lines[insertAt - 1]))
          --insertAt;
        lines.splice(insertAt, 0, adapted);
        replaceActiveMermaidBlock(lines);
        return;
      }

      // JSON tools insert valid properties inside the root object with proper commas
      if (diag.id === 'json' && insertJsonSnippetIntoBlock(blk, tool.snippet))
        return;

      // Inline expression snippets (no trailing newline, e.g. railroad combinators) insert at the cursor;
      // when the caret sits after a rule's terminating ';', the expression goes in front of it
      if (!tool.snippet.endsWith('\n')) {
        const text = source.value || '';
        const pos = source.selectionStart || 0;
        const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
        let lineEnd = text.indexOf('\n', pos);
        if (lineEnd === -1)
          lineEnd = text.length;
        const semi = /\s*;\s*$/.exec(text.slice(lineStart, lineEnd));
        if (semi && source.selectionStart === source.selectionEnd && pos >= lineStart + semi.index) {
          const at = lineStart + semi.index;
          source.setSelectionRange(at, at);
          insertAtCursor(' ' + tool.snippet.trim());
        } else {
          insertAtCursor(tool.snippet);
        }
        return;
      }

      // Line/block snippets insert cleanly on their own line inside the block
      const snippetLines = tool.snippet.replace(/\n$/, '').split('\n');
      const lines = blk.bodyLines.slice();
      const text = source.value || '';
      const pos = source.selectionStart || 0;
      const beforeBlock = text.slice(0, blk.bodyStart);
      const beforeCursor = text.slice(0, pos);
      const cursorInBlockLine = beforeCursor.split('\n').length - beforeBlock.split('\n').length;
      const insertIdx = Math.max(1, Math.min(lines.length, cursorInBlockLine + 1));
      lines.splice(insertIdx, 0, ...snippetLines);
      replaceActiveMermaidBlock(lines);
      return;
    }

    // Outside a matching Mermaid block: auto-create a valid fenced block so preview renders WYSIWYG immediately
    const header = getDiagramHeaderFromTemplate(diag);
    let candidateBody = '';
    if (diag.id === 'packet') {
      if (/^Title$/i.test(tool.label) || /^---\s*\ntitle:/i.test(tool.snippet.trim()))
        candidateBody = '---\ntitle: "Protocol Header"\n---\npacket\n0-15: "Header Field"';
      else
        candidateBody = 'packet\n' + adaptPacketSnippet(tool.snippet, 0);
    } else if (diag.id === 'json') {
      const cleanProp = tool.snippet.trim().replace(/,\s*$/, '');
      candidateBody = 'json\n{\n  ' + cleanProp.replace(/\n/g, '\n  ') + '\n}';
    } else {
      candidateBody = header + '\n' + tool.snippet.replace(/\n$/, '');
    }

    const rendered = SZ.MermaidRenderer && typeof SZ.MermaidRenderer.renderMermaidToSvg === 'function'
      ? SZ.MermaidRenderer.renderMermaidToSvg(candidateBody)
      : '';

    if (rendered && rendered.startsWith('<svg ')) {
      insertMermaidTemplate('```mermaid\n' + candidateBody + '\n```');
      return;
    }

    // The snippet alone is not a renderable diagram (e.g. a gitGraph branch or a class field):
    // start from the full template and apply the tool inside it, so the click is never lost.
    insertMermaidTemplate(diag.template);
    const inserted = findMermaidBlockAtCursor();
    if (inserted && SZ.MermaidRenderer && SZ.MermaidRenderer.detectDiagramType(inserted.bodyText) === diag.id)
      insertMermaidTool(diag, tool);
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
      case 'insert-strikethrough': {
        const f = getActiveFeatures();
        if (!f.strikethrough && f.criticDel) wrapSelection('{--', '--}', 'deleted');
        else if (!f.strikethrough && f.gitlabDiff) wrapSelection('{- ', ' -}', 'deleted');
        else wrapSelection('~~');
        break;
      }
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
      case 'insert-highlight': {
        const f = getActiveFeatures();
        if (f.criticMark && !f.highlight) wrapSelection('{==', '==}', 'highlighted');
        else wrapSelection('==', '==', 'highlighted');
        break;
      }
      case 'insert-insertion': {
        const f = getActiveFeatures();
        if (f.criticIns) wrapSelection('{++', '++}', 'inserted');
        else if (f.plusIns) wrapSelection('++', '++', 'inserted');
        else if (f.gitlabDiff) wrapSelection('{+ ', ' +}', 'inserted');
        else wrapSelection('{++', '++}', 'inserted');
        break;
      }
      case 'insert-deletion': {
        const f = getActiveFeatures();
        if (f.criticDel) wrapSelection('{--', '--}', 'deleted');
        else if (f.gitlabDiff) wrapSelection('{- ', ' -}', 'deleted');
        else wrapSelection('~~', '~~', 'deleted');
        break;
      }
      case 'insert-superscript': {
        const f = getActiveFeatures();
        if (f.supStyle === 'paren') wrapSelection('^(', ')', '2');
        else wrapSelection('^', '^', '2');
        break;
      }
      case 'insert-subscript':
        wrapSelection('~', '~', '2');
        break;
      case 'insert-abbr':
        insertBlock('*[MD]: Markdown\n\nMD supports abbreviation tooltips.');
        break;
      case 'insert-deflist':
        insertBlock('Term\n: Definition of the term.');
        break;
      case 'insert-toc': {
        const f = getActiveFeatures();
        insertBlock(f.tocStyle === 'brackets' ? '[TOC]' : '{{TOC}}');
        break;
      }
      case 'insert-smart-typo':
        insertAtCursor('(c) 2026 -- Smart typography... (tm)');
        break;
      case 'insert-math-inline': {
        const f = getActiveFeatures();
        if (f.mathLatex && !f.mathDollar) wrapSelection('\\(', '\\)', 'E = mc^2');
        else if (f.mathMarkua && !f.mathDollar) wrapSelection('`', '`$', 'E = mc^2');
        else wrapSelection('$', '$', 'E = mc^2');
        break;
      }
      case 'insert-math-block': {
        const f = getActiveFeatures();
        if (f.mathFence && !f.mathDollar) insertBlock('```math\n\\sum_{i=1}^{n} x_i = \\frac{n(n+1)}{2}\n```');
        else if (f.mathLatex && !f.mathDollar) insertBlock('\\[\n\\sum_{i=1}^{n} x_i = \\frac{n(n+1)}{2}\n\\]');
        else insertBlock('$$\n\\sum_{i=1}^{n} x_i = \\frac{n(n+1)}{2}\n$$');
        break;
      }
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
      case 'mermaid-insert-selected':
        if (SZ.MermaidCatalog)
          insertMermaidTemplate(SZ.MermaidCatalog.getDiagram(activeMermaidType).template);
        break;
      case 'mermaid-block-title':
        applyMermaidBlockTitle();
        break;
      case 'mermaid-block-comment':
        insertAtCursor('  %% Note\n');
        break;
      case 'mermaid-dir-TD': applyMermaidDirection('TD'); break;
      case 'mermaid-dir-LR': applyMermaidDirection('LR'); break;
      case 'mermaid-dir-RL': applyMermaidDirection('RL'); break;
      case 'mermaid-dir-BT': applyMermaidDirection('BT'); break;
      case 'mermaid-apply-custom-color':
        applyMermaidNodeStyle(
          (rbMmFill && rbMmFill.value) || '#dbeafe',
          (rbMmStroke && rbMmStroke.value) || '#2563eb',
          '#0f172a'
        );
        break;
      case 'mermaid-insert-classdef': {
        const blk = findMermaidBlockAtCursor();
        const fill = (rbMmFill && rbMmFill.value) || '#dbeafe';
        const stroke = (rbMmStroke && rbMmStroke.value) || '#2563eb';
        const targetId = (rbMmTarget && rbMmTarget.value) || 'A';
        if (blk) {
          const lines = blk.bodyLines.slice();
          lines.push('  classDef accent fill:' + fill + ',stroke:' + stroke + ',color:#0f172a');
          lines.push('  class ' + targetId + ' accent');
          replaceActiveMermaidBlock(lines);
        } else {
          insertAtCursor('  classDef accent fill:' + fill + ',stroke:' + stroke + ',color:#0f172a\n  class ' + targetId + ' accent\n');
        }
        break;
      }
      case 'print': window.print(); break;
      case 'export-html': doExportHtml(); break;
      case 'zoom-in': doZoom(10); break;
      case 'zoom-out': doZoom(-10); break;
      case 'about': SZ.Dialog.show('dlg-about'); break;
      default:
        if (action && action.startsWith('mermaid-swatch:') || (action && action.startsWith('mermaid-swatch-'))) {
          const presetId = action.replace(/^mermaid-swatch[:-]/, '');
          const preset = SZ.MermaidCatalog && SZ.MermaidCatalog.COLOR_PRESETS
            ? SZ.MermaidCatalog.COLOR_PRESETS.find(p => p.id === presetId)
            : null;
          if (preset)
            applyMermaidNodeStyle(preset.fill, preset.stroke, preset.color);
        } else if (action && action.startsWith('mermaid-tpl:') && SZ.MermaidCatalog) {
          const id = action.slice('mermaid-tpl:'.length);
          const diag = SZ.MermaidCatalog.getDiagram(id);
          setActiveMermaidType(diag.id, false);
          insertMermaidTemplate(diag.template);
        } else if (action && action.startsWith('mermaid-tool:') && SZ.MermaidCatalog) {
          const parts = action.slice('mermaid-tool:'.length).split(':');
          const diag = SZ.MermaidCatalog.getDiagram(parts[0]);
          const tool = diag.tools && diag.tools[parseInt(parts[1], 10)];
          if (tool)
            insertMermaidTool(diag, tool);
        }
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
      'mark{background:#fef08a;padding:0 3px}ins{background:#dcfce7;color:#15803d;padding:0 2px}abbr{text-decoration:underline dotted;cursor:help}kbd{border:1px solid #94a3b8;border-bottom-width:2px;border-radius:3px;padding:1px 5px;font-size:0.85em}' +
      '.md-toc{border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;padding:8px 12px;margin:8px 0}.md-toc ul{list-style:none;padding-left:0;margin:4px 0 0}.md-toc-l2{padding-left:12px}.md-toc-l3{padding-left:24px}' +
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
    renderPreview();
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
    renderPreview();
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
      renderPreview();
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
    renderPreview();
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
    renderPreview();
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
    renderPreview();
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
    renderPreview();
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

  function onCursorActivity() {
    updateStatusBar();
    detectMermaidAtCursor();
  }

  source.addEventListener('click', onCursorActivity);
  source.addEventListener('keyup', onCursorActivity);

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
  populateFlavorSelector();
  populateMermaidRibbon();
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
