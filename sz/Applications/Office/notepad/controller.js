;(function() {
  'use strict';

  const { User32, Kernel32, ComDlg32 } = SZ.Dlls || {};

  // =====================================================================
  // State
  // =====================================================================
  let currentFilePath = null;
  let currentFileName = 'Untitled';
  let dirty = false;
  let savedContent = '';
  let wordWrap = true;
  let showLineNumbers = true;
  let showWhitespace = false;
  let showLineEndings = false;
  let showLongLineMarker = false;
  let highlightCurrentLine = true;
  let autoIndent = true;
  let autoCloseBrackets = false;
  let insertMode = true; // true = INS, false = OVR
  let tabWidth = 4;
  let tabsAsSpaces = false;
  let longLineColumn = 80;
  let currentEncoding = 'utf-8';
  let lineEndingType = 'CRLF'; // auto-detected
  let currentLanguage = 'none';
  let zoomLevel = 0; // -5 to +10
  let baseFontSize = 13;

  // Code folding
  const foldRegions = []; // detected: [{start, end}] (1-based)
  const foldedSet = new Set(); // collapsed fold-start line numbers

  // Line bookmarks
  const bookmarks = new Set(); // bookmarked line numbers (1-based)

  // Minimap
  let showMinimap = false;

  // Undo/Redo stacks
  const undoStack = [];
  const redoStack = [];
  let undoRecording = true;
  let lastUndoTime = 0;

  // DOM refs
  const editor = document.getElementById('editor');
  const highlightPre = document.getElementById('editor-highlight');
  const highlightCode = document.getElementById('highlight-code');
  const lineNumbersEl = document.getElementById('line-numbers');
  const longLineMarkerEl = document.getElementById('long-line-marker');
  const statusPos = document.getElementById('status-pos');
  const statusSel = document.getElementById('status-sel');
  const statusEol = document.getElementById('status-eol');
  const statusEnc = document.getElementById('status-enc');
  const statusMode = document.getElementById('status-mode');
  const statusLang = document.getElementById('status-lang');
  const statusModified = document.getElementById('status-modified');

  // Current line highlight element
  const currentLineEl = document.createElement('div');
  currentLineEl.className = 'current-line-highlight';
  document.querySelector('.editor-wrapper').appendChild(currentLineEl);

  // =====================================================================
  // Syntax highlighting (shared module aliases)
  // =====================================================================
  const { LANG_NAMES, EXT_TO_LANG, buildRules, escapeHtml } = SZ.SyntaxHighlighter;

  // Comment prefixes for comment/uncomment feature
  const COMMENT_PREFIX = {
    javascript: '//', typescript: '//', c: '//', java: '//',
    go: '//', rust: '//', csharp: '//', php: '//',
    python: '#', ruby: '#', perl: '#', shell: '#',
    sql: '--', html: '', css: '', json: '', xml: '',
    markdown: '', none: '',
  };

  // Bracket pairs
  const OPEN_BRACKETS = '({[';
  const CLOSE_BRACKETS = ')}]';
  const BRACKET_PAIRS = { '(': ')', '{': '}', '[': ']', ')': '(', '}': '{', ']': '[' };
  const AUTO_CLOSE_MAP = { '(': ')', '{': '}', '[': ']', '"': '"', "'": "'", '`': '`' };

  let currentRules = [];

  function highlightLine(line) {
    return SZ.SyntaxHighlighter.highlightLine(line, currentRules);
  }

  // =====================================================================
  // Full document highlight rendering
  // =====================================================================
  let highlightRAF = null;

  function scheduleHighlight() {
    if (highlightRAF)
      return;
    highlightRAF = requestAnimationFrame(() => {
      highlightRAF = null;
      renderHighlight();
    });
  }

  function renderHighlight() {
    const text = editor.value;
    const lines = text.split('\n');
    const html = [];

    for (let i = 0; i < lines.length; ++i) {
      let lineHtml = highlightLine(lines[i]);

      // Whitespace rendering (negative lookahead avoids replacing inside HTML tags)
      if (showWhitespace) {
        lineHtml = lineHtml.replace(/ (?![^<]*>)/g, '<span class="ws-space"> </span>');
        lineHtml = lineHtml.replace(/\t(?![^<]*>)/g, '<span class="ws-tab">\t</span>');
      }

      // Fold badge on fold-start lines
      if (foldedSet.has(i + 1)) {
        const region = getFoldRegion(i + 1);
        if (region)
          lineHtml += '<span class="fold-badge"> ... ' + (region.end - region.start) + ' lines</span>';
      }

      // Dim folded inner lines
      if (isLineFolded(i + 1))
        lineHtml = '<span class="folded-content">' + lineHtml + '</span>';

      html.push(lineHtml);
    }

    // Line endings
    let separator = '\n';
    if (showLineEndings) {
      const eolMark = lineEndingType === 'CRLF' ? '<span class="ws-crlf"></span>'
        : lineEndingType === 'CR' ? '<span class="ws-cr"></span>'
        : '<span class="ws-lf"></span>';
      separator = eolMark + '\n';
    }

    highlightCode.innerHTML = html.join(separator) + '\n';

    // Bracket matching
    renderBracketMatch();

    // Selection occurrence highlights
    renderSelectionHighlights();
  }

  // =====================================================================
  // Bracket matching
  // =====================================================================
  function renderBracketMatch() {
    // Remove old highlights
    for (const el of highlightCode.querySelectorAll('.sh-bracket-match'))
      el.classList.remove('sh-bracket-match');

    const pos = editor.selectionStart;
    const text = editor.value;
    if (pos < 0 || pos > text.length)
      return;

    let ch = text[pos];
    let idx = pos;
    if (!ch || (OPEN_BRACKETS.indexOf(ch) < 0 && CLOSE_BRACKETS.indexOf(ch) < 0)) {
      ch = text[pos - 1];
      idx = pos - 1;
    }
    if (!ch || idx < 0)
      return;

    const openIdx = OPEN_BRACKETS.indexOf(ch);
    const closeIdx = CLOSE_BRACKETS.indexOf(ch);

    if (openIdx < 0 && closeIdx < 0)
      return;

    let matchIdx;
    if (openIdx >= 0) {
      const closeCh = CLOSE_BRACKETS[openIdx];
      matchIdx = findMatchingForward(text, idx, ch, closeCh);
    } else {
      const openCh = OPEN_BRACKETS[closeIdx];
      matchIdx = findMatchingBackward(text, idx, openCh, ch);
    }

    if (matchIdx < 0)
      return;

    // We cannot easily mark individual characters in the <code> innerHTML
    // without re-rendering, so the bracket match is a simplification.
    // A full solution would integrate into the tokenizer; for now the visual
    // bracket match is handled via a simple approach: insert marker spans.
    // This requires re-rendering the highlight with bracket positions embedded.
    // For performance, we skip this if document is very large.
    if (text.length > 500000)
      return;

    const positions = [idx, matchIdx].sort((a, b) => a - b);
    renderHighlightWithBrackets(positions);
  }

  function findMatchingForward(text, pos, openCh, closeCh) {
    let depth = 0;
    for (let i = pos; i < text.length; ++i) {
      if (text[i] === openCh) ++depth;
      else if (text[i] === closeCh) --depth;
      if (depth === 0) return i;
    }
    return -1;
  }

  function findMatchingBackward(text, pos, openCh, closeCh) {
    let depth = 0;
    for (let i = pos; i >= 0; --i) {
      if (text[i] === closeCh) ++depth;
      else if (text[i] === openCh) --depth;
      if (depth === 0) return i;
    }
    return -1;
  }

  function renderHighlightWithBrackets(bracketPositions) {
    const text = editor.value;
    const lines = text.split('\n');
    const html = [];
    let charOffset = 0;

    for (let i = 0; i < lines.length; ++i) {
      const line = lines[i];
      let lineHtml = '';
      let rem = line;
      let localOffset = charOffset;

      // Check if any bracket position falls in this line
      const lineStart = charOffset;
      const lineEnd = charOffset + line.length;
      const bracketsInLine = bracketPositions.filter(p => p >= lineStart && p < lineEnd);

      if (bracketsInLine.length > 0) {
        // Highlight line with bracket markers
        let prevEnd = 0;
        for (const bpos of bracketsInLine) {
          const col = bpos - lineStart;
          if (col > prevEnd)
            lineHtml += highlightLine(line.substring(prevEnd, col));
          lineHtml += '<span class="sh-bracket-match">' + escapeHtml(line[col]) + '</span>';
          prevEnd = col + 1;
        }
        if (prevEnd < line.length)
          lineHtml += highlightLine(line.substring(prevEnd));
      } else {
        lineHtml = highlightLine(line);
      }

      if (showWhitespace) {
        lineHtml = lineHtml.replace(/ (?![^<]*>)/g, '<span class="ws-space"> </span>');
        lineHtml = lineHtml.replace(/\t(?![^<]*>)/g, '<span class="ws-tab">\t</span>');
      }

      html.push(lineHtml);
      charOffset += line.length + 1; // +1 for \n
    }

    let separator = '\n';
    if (showLineEndings) {
      const eolMark = lineEndingType === 'CRLF' ? '<span class="ws-crlf"></span>'
        : lineEndingType === 'CR' ? '<span class="ws-cr"></span>'
        : '<span class="ws-lf"></span>';
      separator = eolMark + '\n';
    }

    highlightCode.innerHTML = html.join(separator) + '\n';
  }

  // =====================================================================
  // Code Folding
  // =====================================================================
  function detectFoldRegions() {
    const text = editor.value;
    const lines = text.split('\n');
    foldRegions.length = 0;
    const stack = [];

    for (let i = 0; i < lines.length; ++i) {
      const trimmed = lines[i].trimEnd();
      for (let j = 0; j < trimmed.length; ++j) {
        if (trimmed[j] === '{')
          stack.push(i + 1);
        else if (trimmed[j] === '}' && stack.length > 0) {
          const start = stack.pop();
          if (i + 1 > start)
            foldRegions.push({ start, end: i + 1 });
        }
      }
    }

    foldRegions.sort((a, b) => a.start - b.start);
  }

  function toggleFold(lineNum) {
    if (foldedSet.has(lineNum))
      foldedSet.delete(lineNum);
    else
      foldedSet.add(lineNum);
    scheduleHighlight();
    scheduleLineNumbers();
  }

  function isFoldStart(lineNum) {
    return foldRegions.some(r => r.start === lineNum);
  }

  function getFoldRegion(lineNum) {
    return foldRegions.find(r => r.start === lineNum);
  }

  function isLineFolded(lineNum) {
    for (const startLine of foldedSet) {
      const region = foldRegions.find(r => r.start === startLine);
      if (region && lineNum > region.start && lineNum <= region.end)
        return true;
    }
    return false;
  }

  // =====================================================================
  // Selection occurrence highlights
  // =====================================================================
  function renderSelectionHighlights() {
    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;
    if (selStart === selEnd)
      return;

    const text = editor.value;
    const selected = text.substring(selStart, selEnd).trim();
    if (selected.length < 2 || selected.length > 100 || /\n/.test(selected))
      return;

    // Check if it is a "word" - only word chars
    if (!/^\w+$/.test(selected))
      return;

    // Find all occurrences (limited for performance)
    const escaped = selected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('\\b' + escaped + '\\b', 'g');
    let match;
    let count = 0;
    const maxHighlights = 200;
    const codeEl = highlightCode;

    // We cannot easily inject markers into the already-rendered innerHTML
    // without corrupting spans. This is a known limitation of the textarea
    // overlay approach. For now, skip occurrence highlighting to avoid
    // complexity that would break the bracket matching / syntax highlight.
    // A production editor would use a more sophisticated rendering pipeline.
  }

  // =====================================================================
  // Scroll sync (textarea -> highlight + line numbers)
  // =====================================================================
  function syncScroll() {
    highlightPre.scrollTop = editor.scrollTop;
    highlightPre.scrollLeft = editor.scrollLeft;
    lineNumbersEl.scrollTop = editor.scrollTop;
    updateCurrentLineHighlight();
    updateLongLineMarker();
    updateMinimapViewport();
  }

  editor.addEventListener('scroll', syncScroll);

  // =====================================================================
  // Line numbers
  // =====================================================================
  let lineNumRAF = null;

  function scheduleLineNumbers() {
    if (lineNumRAF)
      return;
    lineNumRAF = requestAnimationFrame(() => {
      lineNumRAF = null;
      renderLineNumbers();
    });
  }

  function renderLineNumbers() {
    if (!showLineNumbers) {
      lineNumbersEl.classList.add('hidden');
      return;
    }
    lineNumbersEl.classList.remove('hidden');

    const text = editor.value;
    const lineCount = text.split('\n').length;
    const currentLine = getCurrentLine();
    const digits = String(lineCount).length;
    const width = Math.max(52, digits * 8 + 28);
    lineNumbersEl.style.minWidth = width + 'px';

    detectFoldRegions();

    const html = [];
    for (let i = 1; i <= lineCount; ++i) {
      let cls = i === currentLine ? 'line-number current' : 'line-number';
      if (isLineFolded(i))
        cls += ' folded-line';

      let prefix = '';
      if (bookmarks.has(i))
        prefix += '<span class="bookmark-dot"></span>';

      if (isFoldStart(i)) {
        const isColl = foldedSet.has(i);
        prefix += '<span class="fold-marker' + (isColl ? ' collapsed' : '') +
          '" data-fold-line="' + i + '">' + (isColl ? '&#9654;' : '&#9660;') + '</span>';
      }

      html.push('<div class="' + cls + '">' + prefix + i + '</div>');
    }
    lineNumbersEl.innerHTML = html.join('');
    lineNumbersEl.scrollTop = editor.scrollTop;

    for (const marker of lineNumbersEl.querySelectorAll('.fold-marker')) {
      marker.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFold(parseInt(marker.dataset.foldLine, 10));
      });
    }
  }

  // =====================================================================
  // Current line highlight
  // =====================================================================
  function updateCurrentLineHighlight() {
    if (!highlightCurrentLine) {
      currentLineEl.style.display = 'none';
      return;
    }
    currentLineEl.style.display = 'block';

    const line = getCurrentLine();
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 18.2;
    const top = (line - 1) * lineHeight + 4 - editor.scrollTop;
    currentLineEl.style.top = top + 'px';
    currentLineEl.style.height = lineHeight + 'px';
  }

  // =====================================================================
  // Long line marker
  // =====================================================================
  function updateLongLineMarker() {
    if (!showLongLineMarker) {
      longLineMarkerEl.classList.remove('visible');
      return;
    }
    longLineMarkerEl.classList.add('visible');

    // Measure character width by creating a reference string
    const measure = document.createElement('span');
    const style = getComputedStyle(editor);
    measure.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;' +
      'font-family:' + style.fontFamily + ';font-size:' + style.fontSize + ';' +
      'font-weight:' + style.fontWeight + ';line-height:' + style.lineHeight + ';';
    measure.textContent = 'x'.repeat(longLineColumn);
    document.body.appendChild(measure);
    const totalWidth = measure.getBoundingClientRect().width;
    document.body.removeChild(measure);

    const left = totalWidth + parseFloat(style.paddingLeft || 4) - editor.scrollLeft;
    longLineMarkerEl.style.left = left + 'px';
  }

  // =====================================================================
  // Window title
  // =====================================================================
  function updateTitle() {
    const prefix = dirty ? '*' : '';
    const title = prefix + currentFileName + ' - Notepad';
    document.title = title;
    User32.SetWindowText(title);
  }

  // =====================================================================
  // Dirty tracking
  // =====================================================================
  function checkDirty() {
    const nowDirty = editor.value !== savedContent;
    if (nowDirty !== dirty) {
      dirty = nowDirty;
      updateTitle();
      statusModified.textContent = dirty ? 'Modified' : '';
    }
  }

  // =====================================================================
  // Undo / Redo
  // =====================================================================
  function pushUndo() {
    if (!undoRecording)
      return;

    const now = Date.now();
    const state = {
      text: editor.value,
      selStart: editor.selectionStart,
      selEnd: editor.selectionEnd,
    };

    // Merge rapid edits (within 300ms) into one undo entry
    if (undoStack.length > 0 && (now - lastUndoTime) < 300) {
      undoStack[undoStack.length - 1] = state;
    } else {
      undoStack.push(state);
      if (undoStack.length > 5000)
        undoStack.shift();
    }

    lastUndoTime = now;
    redoStack.length = 0;
  }

  function doUndo() {
    if (undoStack.length === 0)
      return;

    // Save current state for redo
    redoStack.push({
      text: editor.value,
      selStart: editor.selectionStart,
      selEnd: editor.selectionEnd,
    });

    const state = undoStack.pop();
    undoRecording = false;
    editor.value = state.text;
    editor.setSelectionRange(state.selStart, state.selEnd);
    undoRecording = true;

    onContentChanged();
    editor.focus();
  }

  function doRedo() {
    if (redoStack.length === 0)
      return;

    undoStack.push({
      text: editor.value,
      selStart: editor.selectionStart,
      selEnd: editor.selectionEnd,
    });

    const state = redoStack.pop();
    undoRecording = false;
    editor.value = state.text;
    editor.setSelectionRange(state.selStart, state.selEnd);
    undoRecording = true;

    onContentChanged();
    editor.focus();
  }

  // =====================================================================
  // Content change handler
  // =====================================================================
  function onContentChanged() {
    checkDirty();
    scheduleHighlight();
    scheduleLineNumbers();
    updateStatusBar();
    updateCurrentLineHighlight();
    updateLongLineMarker();
    renderMinimap();
  }

  editor.addEventListener('input', () => {
    pushUndo();
    onContentChanged();
  });

  // =====================================================================
  // Status bar
  // =====================================================================
  function getCurrentLine() {
    const text = editor.value;
    const pos = editor.selectionStart;
    const before = text.substring(0, pos);
    return before.split('\n').length;
  }

  function getCurrentColumn() {
    const text = editor.value;
    const pos = editor.selectionStart;
    const before = text.substring(0, pos);
    const lines = before.split('\n');
    return lines[lines.length - 1].length + 1;
  }

  function updateStatusBar() {
    const line = getCurrentLine();
    const col = getCurrentColumn();
    statusPos.textContent = 'Ln ' + line + ', Col ' + col;

    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;
    if (selStart !== selEnd) {
      const selLen = selEnd - selStart;
      const selText = editor.value.substring(selStart, selEnd);
      const selLines = selText.split('\n').length;
      statusSel.textContent = 'Sel: ' + selLen + ' char' + (selLen !== 1 ? 's' : '') +
        (selLines > 1 ? ', ' + selLines + ' lines' : '');
    } else {
      statusSel.textContent = '';
    }

    statusMode.textContent = insertMode ? 'INS' : 'OVR';
    statusLang.textContent = LANG_NAMES[currentLanguage] || 'Plain Text';
    statusModified.textContent = dirty ? 'Modified' : '';
  }

  // Various events that update status / highlight
  editor.addEventListener('click', () => {
    updateStatusBar();
    updateCurrentLineHighlight();
    scheduleLineNumbers();
    scheduleHighlight();
  });

  editor.addEventListener('keyup', () => {
    updateStatusBar();
    updateCurrentLineHighlight();
    scheduleLineNumbers();
  });

  editor.addEventListener('select', () => {
    updateStatusBar();
  });

  // =====================================================================
  // Ribbon wiring (shared module)
  // =====================================================================
  new SZ.Ribbon({ onAction: handleAction });
  SZ.Dialog.wireAll();

  // =====================================================================
  // Ribbon view checkboxes
  // =====================================================================
  document.getElementById('rb-word-wrap').addEventListener('change', (e) => {
    wordWrap = e.target.checked;
    applyWordWrap();
    scheduleSaveSettings();
  });
  document.getElementById('rb-line-numbers').addEventListener('change', (e) => {
    showLineNumbers = e.target.checked;
    scheduleLineNumbers();
    scheduleSaveSettings();
  });
  document.getElementById('rb-show-whitespace').addEventListener('change', (e) => {
    showWhitespace = e.target.checked;
    scheduleHighlight();
    scheduleSaveSettings();
  });
  document.getElementById('rb-show-line-endings').addEventListener('change', (e) => {
    showLineEndings = e.target.checked;
    scheduleHighlight();
    scheduleSaveSettings();
  });
  document.getElementById('rb-long-line-marker').addEventListener('change', (e) => {
    showLongLineMarker = e.target.checked;
    updateLongLineMarker();
    scheduleSaveSettings();
  });
  document.getElementById('rb-highlight-current-line').addEventListener('change', (e) => {
    highlightCurrentLine = e.target.checked;
    updateCurrentLineHighlight();
    scheduleSaveSettings();
  });
  document.getElementById('rb-auto-indent').addEventListener('change', (e) => {
    autoIndent = e.target.checked;
    scheduleSaveSettings();
  });
  document.getElementById('rb-auto-close-brackets').addEventListener('change', (e) => {
    autoCloseBrackets = e.target.checked;
    scheduleSaveSettings();
  });
  document.getElementById('rb-show-minimap').addEventListener('change', (e) => {
    showMinimap = e.target.checked;
    renderMinimap();
    scheduleSaveSettings();
  });

  // =====================================================================
  // Ribbon syntax select
  // =====================================================================
  const rbSyntaxSelect = document.getElementById('rb-syntax-select');
  rbSyntaxSelect.addEventListener('change', () => {
    setLanguage(rbSyntaxSelect.value);
  });

  // =====================================================================
  // Ribbon encoding radios
  // =====================================================================
  for (const radio of document.querySelectorAll('input[name="rb-encoding"]')) {
    radio.addEventListener('change', () => {
      currentEncoding = radio.value;
      statusEnc.textContent = radio.value.toUpperCase();
    });
  }

  // =====================================================================
  // Ribbon & status bar zoom slider
  // =====================================================================
  const rbZoomSlider = document.getElementById('rb-zoom-slider');
  const rbZoomValue = document.getElementById('rb-zoom-value');
  const statusZoomCtrl = new SZ.ZoomControl(document.getElementById('status-zoom-ctrl'), {
    min: -5, max: 10, step: 1, value: 0,
    formatLabel: level => Math.round(100 * Math.pow(1.1, level)) + '%',
    parseLabel: text => {
      const raw = parseInt(text, 10);
      if (isNaN(raw) || raw < 25 || raw > 500) return null;
      return Math.max(-5, Math.min(10, Math.round(Math.log(raw / 100) / Math.log(1.1))));
    },
    onChange: level => syncZoomSliders(level),
  });

  function syncZoomSliders(level) {
    zoomLevel = level;
    const pct = Math.round(100 * Math.pow(1.1, level));
    rbZoomValue.textContent = pct + '%';
    rbZoomSlider.value = level;
    statusZoomCtrl.value = level;
    const size = baseFontSize + zoomLevel;
    editor.style.fontSize = size + 'px';
    highlightPre.style.fontSize = size + 'px';
    lineNumbersEl.style.fontSize = size + 'px';
    syncScroll();
    scheduleHighlight();
    scheduleLineNumbers();
    updateLongLineMarker();
  }

  rbZoomSlider.addEventListener('input', () => syncZoomSliders(parseInt(rbZoomSlider.value, 10)));

  // =====================================================================
  // Sort Lines
  // =====================================================================
  function showSortLines() {
    SZ.Dialog.show('dlg-sort-lines').then((result) => {
      if (result !== 'ok') return;
      const sortType = document.querySelector('input[name="sort-type"]:checked').value;
      const removeDupes = document.getElementById('sort-remove-dupes').checked;
      const text = editor.value;
      let lines = text.split('\n');

      switch (sortType) {
        case 'asc':
          lines.sort();
          break;
        case 'desc':
          lines.sort().reverse();
          break;
        case 'case-insensitive':
          lines.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
          break;
        case 'numeric':
          lines.sort((a, b) => {
            const na = parseFloat(a) || 0;
            const nb = parseFloat(b) || 0;
            return na - nb;
          });
          break;
      }

      if (removeDupes)
        lines = [...new Set(lines)];

      pushUndo();
      editor.value = lines.join('\n');
      editor.dispatchEvent(new Event('input'));
      editor.focus();
    });
  }

  // =====================================================================
  // Convert Case
  // =====================================================================
  function convertCase(type) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const hasSelection = start !== end;
    const text = hasSelection ? editor.value.substring(start, end) : editor.value;
    let result;

    switch (type) {
      case 'uppercase':
        result = text.toUpperCase();
        break;
      case 'lowercase':
        result = text.toLowerCase();
        break;
      case 'title-case':
        // Keep English contraction and possessive suffixes within the word.
        result = text.replace(/\b\w+(?:['’](?:s|t|d|m|re|ve|ll)\b)*/gi, word => word.charAt(0).toUpperCase() + word.slice(1));
        break;
      case 'sentence-case':
        result = text.toLowerCase().replace(/(^|[.!?]\s+)\w/g, c => c.toUpperCase());
        break;
      case 'toggle-case':
        result = text.split('').map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join('');
        break;
      default:
        return;
    }

    pushUndo();
    if (hasSelection) {
      editor.setRangeText(result, start, end, 'end');
    } else {
      const pos = editor.selectionStart;
      editor.value = result;
      editor.setSelectionRange(pos, pos);
    }
    editor.dispatchEvent(new Event('input'));
    editor.focus();
  }

  // =====================================================================
  // Text Statistics
  // =====================================================================
  function showTextStatistics() {
    const text = editor.value;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s/g, '').length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text.split('\n').length;
    const sentences = (text.match(/[.!?]+\s/g) || []).length + (text.trim().length > 0 && !/[.!?]\s*$/.test(text) ? 1 : 0);
    const paragraphs = text.trim() ? text.split(/\n\s*\n/).filter(p => p.trim()).length : 0;
    const wordList = text.trim() ? text.trim().split(/\s+/) : [];
    const avgWordLen = wordList.length ? (wordList.reduce((s, w) => s + w.length, 0) / wordList.length).toFixed(1) : '0';
    const longestLine = Math.max(0, ...text.split('\n').map(l => l.length));
    const uniqueWords = new Set(wordList.map(w => w.toLowerCase())).size;

    const grid = document.getElementById('stats-grid');
    grid.innerHTML = [
      ['Characters', chars],
      ['Characters (no spaces)', charsNoSpaces],
      ['Words', words],
      ['Lines', lines],
      ['Sentences', sentences],
      ['Paragraphs', paragraphs || 1],
      ['Average Word Length', avgWordLen],
      ['Longest Line', longestLine + ' chars'],
      ['Unique Words', uniqueWords],
    ].map(([label, value]) => '<span class="stats-label">' + label + '</span><span class="stats-value">' + value + '</span>').join('');

    SZ.Dialog.show('dlg-text-statistics');
  }

  function handleAction(action) {
    switch (action) {
      case 'new':
        doNew();
        break;
      case 'open':
        doOpen();
        break;
      case 'save':
        doSave();
        break;
      case 'save-as':
        doSaveAs();
        break;
      case 'print':
        window.print();
        break;
      case 'exit':
        doExit();
        break;
      case 'undo':
        doUndo();
        break;
      case 'redo':
        doRedo();
        break;
      case 'cut':
        document.execCommand('cut');
        editor.focus();
        break;
      case 'copy':
        document.execCommand('copy');
        editor.focus();
        break;
      case 'paste':
        navigator.clipboard.readText().then(text => {
          const start = editor.selectionStart;
          const end = editor.selectionEnd;
          pushUndo();
          editor.setRangeText(text, start, end, 'end');
          editor.dispatchEvent(new Event('input'));
          editor.focus();
        }).catch(() => {
          document.execCommand('paste');
          editor.focus();
        });
        break;
      case 'delete': {
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        if (start !== end) {
          pushUndo();
          editor.setRangeText('', start, end, 'start');
          editor.dispatchEvent(new Event('input'));
        }
        editor.focus();
        break;
      }
      case 'select-all':
        editor.select();
        editor.focus();
        break;
      case 'time-date': {
        const now = new Date();
        const timeStr = now.toLocaleTimeString() + ' ' + now.toLocaleDateString();
        const pos = editor.selectionStart;
        pushUndo();
        editor.setRangeText(timeStr, pos, editor.selectionEnd, 'end');
        editor.dispatchEvent(new Event('input'));
        editor.focus();
        break;
      }
      case 'find':
        showFindReplace(false);
        break;
      case 'replace':
        showFindReplace(true);
        break;
      case 'goto-line':
        showGotoLine();
        break;
      case 'duplicate-line':
        doDuplicateLine();
        break;
      case 'comment-toggle':
        doToggleComment();
        break;
      case 'zoom-in':
        doZoom(1);
        syncZoomSliders(zoomLevel);
        break;
      case 'zoom-out':
        doZoom(-1);
        syncZoomSliders(zoomLevel);
        break;
      case 'zoom-reset':
        doZoom(0, true);
        syncZoomSliders(zoomLevel);
        break;
      case 'font':
        showFontDialog();
        break;
      case 'tab-settings':
        showTabSettings();
        break;
      case 'convert-crlf':
        convertLineEndings('CRLF');
        break;
      case 'convert-lf':
        convertLineEndings('LF');
        break;
      case 'convert-cr':
        convertLineEndings('CR');
        break;
      case 'toggle-bookmark':
        toggleBookmark();
        break;
      case 'next-bookmark':
        nextBookmark();
        break;
      case 'prev-bookmark':
        prevBookmark();
        break;
      case 'clear-bookmarks':
        clearBookmarks();
        break;
      case 'sort-lines':
        showSortLines();
        break;
      case 'uppercase':
      case 'lowercase':
      case 'title-case':
      case 'sentence-case':
      case 'toggle-case':
        convertCase(action);
        break;
      case 'text-statistics':
        showTextStatistics();
        break;
      case 'about':
        showDialog('dlg-about');
        break;
    }
  }

  // =====================================================================
  // Language management
  // =====================================================================
  function setLanguage(lang) {
    currentLanguage = lang;
    currentRules = buildRules(lang);
    statusLang.textContent = LANG_NAMES[lang] || 'Plain Text';
    scheduleHighlight();
  }

  function detectLanguageFromExtension(filename) {
    const dot = filename.lastIndexOf('.');
    if (dot < 0)
      return 'none';
    const ext = filename.substring(dot + 1).toLowerCase();
    return EXT_TO_LANG[ext] || 'none';
  }

  // =====================================================================
  // Line ending detection and conversion
  // =====================================================================
  function detectLineEndings(text) {
    const crlfCount = (text.match(/\r\n/g) || []).length;
    const lfCount = (text.match(/(?<!\r)\n/g) || []).length;
    const crCount = (text.match(/\r(?!\n)/g) || []).length;

    if (crlfCount >= lfCount && crlfCount >= crCount)
      return crlfCount > 0 ? 'CRLF' : 'LF';
    if (lfCount > crCount)
      return 'LF';
    return 'CR';
  }

  function normalizeLineEndings(text) {
    // Normalize to \n for internal use (textarea always uses \n)
    return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  function convertLineEndings(type) {
    lineEndingType = type;
    statusEol.textContent = type;
    pushUndo();
    // The textarea always uses \n internally; line endings are applied on save.
    // We just update the indicator.
    scheduleHighlight();
  }

  function applyLineEndingsForSave(text) {
    // Text from textarea uses \n
    if (lineEndingType === 'CRLF')
      return text.replace(/\n/g, '\r\n');
    if (lineEndingType === 'CR')
      return text.replace(/\n/g, '\r');
    return text;
  }

  // =====================================================================
  // Word wrap
  // =====================================================================
  function applyWordWrap() {
    if (wordWrap) {
      editor.className = 'editor-input word-wrap';
      highlightPre.className = 'editor-highlight word-wrap';
    } else {
      editor.className = 'editor-input no-wrap';
      highlightPre.className = 'editor-highlight';
    }
    syncScroll();
    scheduleHighlight();
  }

  // =====================================================================
  // Zoom
  // =====================================================================
  function doZoom(delta, reset) {
    if (reset)
      zoomLevel = 0;
    else
      zoomLevel = Math.max(-5, Math.min(10, zoomLevel + delta));

    const size = baseFontSize + zoomLevel;
    editor.style.fontSize = size + 'px';
    highlightPre.style.fontSize = size + 'px';
    lineNumbersEl.style.fontSize = size + 'px';
    syncScroll();
    scheduleHighlight();
    scheduleLineNumbers();
    updateLongLineMarker();
  }

  // =====================================================================
  // File operations
  // =====================================================================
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
    editor.value = '';
    savedContent = '';
    currentFilePath = null;
    currentFileName = 'Untitled';
    dirty = false;
    undoStack.length = 0;
    redoStack.length = 0;
    setLanguage('none');
    lineEndingType = 'CRLF';
    statusEol.textContent = 'CRLF';
    updateTitle();
    onContentChanged();
    editor.focus();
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
      filters: [
        { name: 'Text Files', ext: ['txt', 'md', 'log', 'cfg', 'ini'] },
        { name: 'Source Code', ext: ['js', 'ts', 'jsx', 'tsx', 'py', 'c', 'cpp', 'h', 'hpp', 'java', 'cs', 'go', 'rs', 'rb', 'pl', 'php', 'sh', 'sql', 'html', 'css', 'json', 'xml', 'yml', 'yaml', 'toml'] },
        { name: 'All Files', ext: ['*'] }
      ],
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
        await User32.MessageBox('Could not open file: ' + err.message, 'Notepad', MB_OK);
        return;
      }
    }

    const rawContent = content != null ? String(content) : '';

    // Detect line endings before normalization
    lineEndingType = detectLineEndings(rawContent);
    statusEol.textContent = lineEndingType;

    const normalized = normalizeLineEndings(rawContent);
    editor.value = normalized;
    savedContent = normalized;
    currentFilePath = path;
    const parts = path.split('/');
    currentFileName = parts[parts.length - 1] || 'Untitled';
    dirty = false;
    undoStack.length = 0;
    redoStack.length = 0;

    // Auto-detect language
    const lang = detectLanguageFromExtension(currentFileName);
    setLanguage(lang);

    // Update syntax submenu radio
    rbSyntaxSelect.value = lang;

    updateTitle();
    onContentChanged();
    editor.focus();
  }

  function doSave(callback) {
    if (!currentFilePath) {
      doSaveAs(callback);
      return;
    }
    saveToPath(currentFilePath, callback);
  }

  async function doSaveAs(callback) {
    const saveContent = applyLineEndingsForSave(editor.value);
    const result = await ComDlg32.GetSaveFileName({
      filters: [
        { name: 'Text Files', ext: ['txt', 'md', 'log', 'cfg', 'ini'] },
        { name: 'Source Code', ext: ['js', 'ts', 'py', 'c', 'cpp', 'h', 'java', 'cs', 'go', 'rs', 'rb', 'pl', 'php', 'sh', 'sql', 'html', 'css', 'json', 'xml'] },
        { name: 'All Files', ext: ['*'] }
      ],
      initialDir: '/user/documents',
      defaultName: currentFileName || 'Untitled.txt',
      title: 'Save As',
      content: saveContent,
    });
    if (!result.cancelled && result.path) {
      currentFilePath = result.path;
      const parts = result.path.split('/');
      currentFileName = parts[parts.length - 1] || 'Untitled';

      // Auto-detect language from new file name
      const lang = detectLanguageFromExtension(currentFileName);
      setLanguage(lang);
      rbSyntaxSelect.value = lang;

      await saveToPath(result.path, callback);
    }
  }

  async function saveToPath(path, callback) {
    const saveContent = applyLineEndingsForSave(editor.value);
    try {
      await Kernel32.WriteFile(path, saveContent);
    } catch (err) {
      await User32.MessageBox('Could not save file: ' + err.message, 'Notepad', MB_OK);
      return;
    }
    savedContent = editor.value;
    currentFilePath = path;
    const parts = path.split('/');
    currentFileName = parts[parts.length - 1] || 'Untitled';
    dirty = false;
    updateTitle();
    statusModified.textContent = '';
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

  // =====================================================================
  // Dialog helpers (using shared SZ.Dialog)
  // =====================================================================
  function showDialog(id) {
    SZ.Dialog.show(id);
  }

  function promptSaveChanges(callback) {
    SZ.Dialog.show('dlg-save-changes').then(callback);
  }

  // =====================================================================
  // Go to Line dialog
  // =====================================================================
  function showGotoLine() {
    const input = document.getElementById('goto-line-input');
    const lineCount = editor.value.split('\n').length;
    input.max = lineCount;
    input.value = getCurrentLine();

    function handleKey(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        doGoto();
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        SZ.Dialog.close('dlg-goto');
        input.removeEventListener('keydown', handleKey);
        editor.focus();
      }
    }
    input.addEventListener('keydown', handleKey);

    SZ.Dialog.show('dlg-goto').then((result) => {
      input.removeEventListener('keydown', handleKey);
      if (result === 'ok')
        doGoto();
      editor.focus();
    });

    input.focus();
    input.select();

    function doGoto() {
      let target = parseInt(input.value, 10);
      if (isNaN(target) || target < 1)
        target = 1;
      if (target > lineCount)
        target = lineCount;

      SZ.Dialog.close('dlg-goto');
      gotoLine(target);
    }
  }

  function gotoLine(lineNum) {
    const text = editor.value;
    const lines = text.split('\n');
    let pos = 0;
    for (let i = 0; i < lineNum - 1 && i < lines.length; ++i)
      pos += lines[i].length + 1;

    editor.focus();
    editor.setSelectionRange(pos, pos);
    // Scroll into view
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 18.2;
    const targetScroll = (lineNum - 1) * lineHeight - editor.clientHeight / 2 + lineHeight;
    editor.scrollTop = Math.max(0, targetScroll);
    updateStatusBar();
    updateCurrentLineHighlight();
    scheduleLineNumbers();
  }

  // =====================================================================
  // Font dialog
  // =====================================================================
  function showFontDialog() {
    const familySelect = document.getElementById('font-family');
    const sizeInput = document.getElementById('font-size');
    const boldCheck = document.getElementById('font-bold');
    const italicCheck = document.getElementById('font-italic');
    const preview = document.getElementById('font-preview');

    const cs = getComputedStyle(editor);
    const currentSize = Math.round(parseFloat(cs.fontSize));
    sizeInput.value = currentSize || baseFontSize;
    boldCheck.checked = cs.fontWeight === 'bold' || parseInt(cs.fontWeight, 10) >= 700;
    italicCheck.checked = cs.fontStyle === 'italic';

    const currentFamily = cs.fontFamily;
    let matched = false;
    for (const opt of familySelect.options) {
      const primary = opt.value.split(',')[0].replace(/'/g, '').trim().toLowerCase();
      if (currentFamily.toLowerCase().includes(primary)) {
        opt.selected = true;
        matched = true;
        break;
      }
    }
    if (!matched)
      familySelect.selectedIndex = 0;

    function updatePreview() {
      preview.style.fontFamily = familySelect.value;
      preview.style.fontSize = sizeInput.value + 'px';
      preview.style.fontWeight = boldCheck.checked ? 'bold' : 'normal';
      preview.style.fontStyle = italicCheck.checked ? 'italic' : 'normal';
    }

    updatePreview();
    familySelect.addEventListener('change', updatePreview);
    sizeInput.addEventListener('input', updatePreview);
    boldCheck.addEventListener('change', updatePreview);
    italicCheck.addEventListener('change', updatePreview);

    SZ.Dialog.show('dlg-font').then((result) => {
      familySelect.removeEventListener('change', updatePreview);
      sizeInput.removeEventListener('input', updatePreview);
      boldCheck.removeEventListener('change', updatePreview);
      italicCheck.removeEventListener('change', updatePreview);

      if (result !== 'ok')
        return;

      let size = parseInt(sizeInput.value, 10);
      if (isNaN(size) || size < 8)
        size = 8;
      if (size > 72)
        size = 72;

      baseFontSize = size;
      zoomLevel = 0;
      const font = familySelect.value;
      const weight = boldCheck.checked ? 'bold' : 'normal';
      const style = italicCheck.checked ? 'italic' : 'normal';

      editor.style.fontFamily = font;
      editor.style.fontSize = size + 'px';
      editor.style.fontWeight = weight;
      editor.style.fontStyle = style;

      highlightPre.style.fontFamily = font;
      highlightPre.style.fontSize = size + 'px';
      highlightPre.style.fontWeight = weight;
      highlightPre.style.fontStyle = style;

      lineNumbersEl.style.fontFamily = font;
      lineNumbersEl.style.fontSize = size + 'px';

      syncScroll();
      scheduleHighlight();
      scheduleLineNumbers();
      updateLongLineMarker();
      editor.focus();
    });
  }

  // =====================================================================
  // Tab Settings dialog
  // =====================================================================
  function showTabSettings() {
    const tabWidthSelect = document.getElementById('tab-width-select');
    const tabsAsSpacesCheck = document.getElementById('tabs-as-spaces');
    const longLineColSelect = document.getElementById('long-line-col');

    tabWidthSelect.value = String(tabWidth);
    tabsAsSpacesCheck.checked = tabsAsSpaces;
    longLineColSelect.value = String(longLineColumn);

    SZ.Dialog.show('dlg-tab-settings').then((result) => {
      if (result !== 'ok')
        return;

      tabWidth = parseInt(tabWidthSelect.value, 10);
      tabsAsSpaces = tabsAsSpacesCheck.checked;
      longLineColumn = parseInt(longLineColSelect.value, 10);

      editor.style.tabSize = tabWidth;
      editor.style.MozTabSize = tabWidth;
      highlightPre.style.tabSize = tabWidth;
      highlightPre.style.MozTabSize = tabWidth;

      updateLongLineMarker();
      scheduleHighlight();
      editor.focus();
    });
  }

  // =====================================================================
  // Find / Replace (non-modal panel)
  // =====================================================================
  const frPanel = document.getElementById('find-replace-panel');
  const frFindInput = document.getElementById('fr-find-input');
  const frReplaceInput = document.getElementById('fr-replace-input');
  const frReplaceRow = document.getElementById('fr-replace-row');
  const frStatus = document.getElementById('fr-status');
  const frMatchCase = document.getElementById('fr-match-case');
  const frWholeWord = document.getElementById('fr-whole-word');
  const frRegex = document.getElementById('fr-regex');
  const frReplaceBtn = document.getElementById('fr-replace-btn');
  const frReplaceAllBtn = document.getElementById('fr-replace-all');
  let frLastIndex = 0;
  let frIsReplaceMode = false;

  function showFindReplace(showReplace) {
    frIsReplaceMode = showReplace;
    frPanel.classList.add('visible');
    frReplaceRow.style.display = showReplace ? '' : 'none';
    frReplaceBtn.style.display = showReplace ? '' : 'none';
    frReplaceAllBtn.style.display = showReplace ? '' : 'none';

    document.getElementById('fr-title-text').textContent = showReplace ? 'Find and Replace' : 'Find';

    // Pre-fill with selected text
    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;
    if (selStart !== selEnd) {
      const selText = editor.value.substring(selStart, selEnd);
      if (!selText.includes('\n'))
        frFindInput.value = selText;
    }

    frFindInput.focus();
    frFindInput.select();
    frStatus.textContent = '';
  }

  function closeFindReplace() {
    frPanel.classList.remove('visible');
    editor.focus();
  }

  document.getElementById('fr-close').addEventListener('click', closeFindReplace);

  function buildSearchRegex(needle, forReplace) {
    if (!needle)
      return null;

    let pattern;
    if (frRegex.checked) {
      try {
        pattern = needle;
      } catch (e) {
        frStatus.textContent = 'Invalid regex: ' + e.message;
        return null;
      }
    } else {
      pattern = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    if (frWholeWord.checked)
      pattern = '\\b' + pattern + '\\b';

    const flags = frMatchCase.checked ? 'g' : 'gi';
    try {
      return new RegExp(pattern, flags);
    } catch (e) {
      frStatus.textContent = 'Invalid pattern: ' + e.message;
      return null;
    }
  }

  function findNext(backwards) {
    const needle = frFindInput.value;
    if (!needle) {
      frStatus.textContent = '';
      return false;
    }

    const re = buildSearchRegex(needle);
    if (!re)
      return false;

    const text = editor.value;
    const matches = [];
    let m;

    // Reset lastIndex
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      matches.push({ index: m.index, length: m[0].length });
      if (m[0].length === 0) ++re.lastIndex; // avoid infinite loop on zero-length match
    }

    if (matches.length === 0) {
      frStatus.textContent = 'No matches found.';
      return false;
    }

    const cursorPos = backwards ? editor.selectionStart : editor.selectionEnd;
    let found;

    if (backwards) {
      found = null;
      for (let i = matches.length - 1; i >= 0; --i) {
        if (matches[i].index < cursorPos) {
          found = matches[i];
          break;
        }
      }
      if (!found)
        found = matches[matches.length - 1]; // wrap
    } else {
      found = null;
      for (const match of matches) {
        if (match.index >= cursorPos) {
          found = match;
          break;
        }
      }
      if (!found)
        found = matches[0]; // wrap
    }

    editor.focus();
    editor.setSelectionRange(found.index, found.index + found.length);

    // Count matches
    const matchIdx = matches.indexOf(found) + 1;
    frStatus.textContent = matchIdx + ' of ' + matches.length + ' match' + (matches.length !== 1 ? 'es' : '');

    updateStatusBar();
    updateCurrentLineHighlight();
    scheduleLineNumbers();
    return true;
  }

  function replaceCurrent() {
    const needle = frFindInput.value;
    if (!needle)
      return;

    const re = buildSearchRegex(needle);
    if (!re)
      return;

    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;
    const selected = editor.value.substring(selStart, selEnd);

    // Check if selection matches
    re.lastIndex = 0;
    const m = re.exec(selected);
    if (!m || m[0] !== selected) {
      findNext();
      return;
    }

    const replacement = frRegex.checked
      ? selected.replace(re, frReplaceInput.value)
      : frReplaceInput.value;

    pushUndo();
    editor.setRangeText(replacement, selStart, selEnd, 'end');
    editor.dispatchEvent(new Event('input'));
    findNext();
  }

  function replaceAll() {
    const needle = frFindInput.value;
    if (!needle)
      return;

    const re = buildSearchRegex(needle, true);
    if (!re)
      return;

    const text = editor.value;
    const replacement = frReplaceInput.value;
    const newText = text.replace(re, replacement);

    if (newText === text) {
      frStatus.textContent = 'No matches found.';
      return;
    }

    const count = (text.match(re) || []).length;
    pushUndo();
    editor.value = newText;
    editor.dispatchEvent(new Event('input'));
    frStatus.textContent = count + ' replacement' + (count !== 1 ? 's' : '') + ' made.';
    frLastIndex = 0;
  }

  document.getElementById('fr-find-next').addEventListener('click', () => findNext(false));
  document.getElementById('fr-find-prev').addEventListener('click', () => findNext(true));
  document.getElementById('fr-replace-btn').addEventListener('click', replaceCurrent);
  document.getElementById('fr-replace-all').addEventListener('click', replaceAll);

  frFindInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      findNext(e.shiftKey);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeFindReplace();
    }
  });

  frReplaceInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      replaceCurrent();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeFindReplace();
    }
  });

  frFindInput.addEventListener('input', () => {
    frLastIndex = 0;
    frStatus.textContent = '';
  });

  // =====================================================================
  // Duplicate line (Ctrl+D)
  // =====================================================================
  function doDuplicateLine() {
    const text = editor.value;
    const pos = editor.selectionStart;
    const lines = text.split('\n');

    // Find the line the cursor is on
    let charCount = 0;
    let lineIdx = 0;
    for (let i = 0; i < lines.length; ++i) {
      if (charCount + lines[i].length >= pos) {
        lineIdx = i;
        break;
      }
      charCount += lines[i].length + 1;
    }

    const lineText = lines[lineIdx];
    const lineEnd = charCount + lineText.length;

    pushUndo();
    editor.setRangeText('\n' + lineText, lineEnd, lineEnd, 'end');
    editor.dispatchEvent(new Event('input'));
    editor.focus();
  }

  // =====================================================================
  // Move line up/down (Alt+Up / Alt+Down)
  // =====================================================================
  function moveLineUp() {
    const text = editor.value;
    const pos = editor.selectionStart;
    const lines = text.split('\n');

    let charCount = 0;
    let lineIdx = 0;
    for (let i = 0; i < lines.length; ++i) {
      if (charCount + lines[i].length >= pos) {
        lineIdx = i;
        break;
      }
      charCount += lines[i].length + 1;
    }

    if (lineIdx === 0)
      return;

    const curLine = lines[lineIdx];
    const prevLine = lines[lineIdx - 1];
    lines[lineIdx - 1] = curLine;
    lines[lineIdx] = prevLine;

    const newPos = pos - prevLine.length - 1;
    pushUndo();
    editor.value = lines.join('\n');
    editor.setSelectionRange(newPos, newPos);
    editor.dispatchEvent(new Event('input'));
    editor.focus();
  }

  function moveLineDown() {
    const text = editor.value;
    const pos = editor.selectionStart;
    const lines = text.split('\n');

    let charCount = 0;
    let lineIdx = 0;
    for (let i = 0; i < lines.length; ++i) {
      if (charCount + lines[i].length >= pos) {
        lineIdx = i;
        break;
      }
      charCount += lines[i].length + 1;
    }

    if (lineIdx >= lines.length - 1)
      return;

    const curLine = lines[lineIdx];
    const nextLine = lines[lineIdx + 1];
    lines[lineIdx] = nextLine;
    lines[lineIdx + 1] = curLine;

    const newPos = pos + nextLine.length + 1;
    pushUndo();
    editor.value = lines.join('\n');
    editor.setSelectionRange(newPos, newPos);
    editor.dispatchEvent(new Event('input'));
    editor.focus();
  }

  // =====================================================================
  // Comment / Uncomment (Ctrl+/)
  // =====================================================================
  function doToggleComment() {
    const prefix = COMMENT_PREFIX[currentLanguage];
    if (!prefix)
      return;

    const text = editor.value;
    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;

    // Find line boundaries
    const lines = text.split('\n');
    let startLine = 0, endLine = 0;
    let charCount = 0;
    for (let i = 0; i < lines.length; ++i) {
      if (charCount + lines[i].length >= selStart && startLine === 0 && charCount <= selStart)
        startLine = i;
      if (charCount + lines[i].length >= selEnd - 1 || i === lines.length - 1) {
        endLine = i;
        break;
      }
      charCount += lines[i].length + 1;
    }

    // Check if all selected lines are commented
    let allCommented = true;
    for (let i = startLine; i <= endLine; ++i) {
      const trimmed = lines[i].trimStart();
      if (trimmed.length > 0 && !trimmed.startsWith(prefix)) {
        allCommented = false;
        break;
      }
    }

    // Toggle
    for (let i = startLine; i <= endLine; ++i) {
      if (allCommented) {
        // Remove comment
        const idx = lines[i].indexOf(prefix);
        if (idx >= 0)
          lines[i] = lines[i].substring(0, idx) + lines[i].substring(idx + prefix.length + (lines[i][idx + prefix.length] === ' ' ? 1 : 0));
      } else {
        // Add comment
        const leadingWs = lines[i].match(/^(\s*)/)[1];
        const rest = lines[i].substring(leadingWs.length);
        if (rest.length > 0)
          lines[i] = leadingWs + prefix + ' ' + rest;
      }
    }

    pushUndo();
    editor.value = lines.join('\n');
    editor.setSelectionRange(selStart, selStart);
    editor.dispatchEvent(new Event('input'));
    editor.focus();
  }

  // =====================================================================
  // Indent / Unindent with Tab / Shift+Tab
  // =====================================================================
  function handleTab(e) {
    e.preventDefault();

    const text = editor.value;
    const selStart = editor.selectionStart;
    const selEnd = editor.selectionEnd;

    // Multi-line selection: indent/unindent block
    if (selStart !== selEnd && text.substring(selStart, selEnd).includes('\n')) {
      const lines = text.split('\n');
      let startLine = 0, endLine = 0;
      let charCount = 0;

      for (let i = 0; i < lines.length; ++i) {
        if (charCount <= selStart && charCount + lines[i].length >= selStart)
          startLine = i;
        if (charCount <= selEnd && charCount + lines[i].length >= selEnd - 1) {
          endLine = i;
          break;
        }
        charCount += lines[i].length + 1;
      }

      const indent = tabsAsSpaces ? ' '.repeat(tabWidth) : '\t';
      pushUndo();

      if (e.shiftKey) {
        // Unindent
        for (let i = startLine; i <= endLine; ++i) {
          if (lines[i].startsWith('\t'))
            lines[i] = lines[i].substring(1);
          else if (lines[i].startsWith(' '.repeat(tabWidth)))
            lines[i] = lines[i].substring(tabWidth);
          else {
            // Remove as many leading spaces as possible up to tabWidth
            let spaces = 0;
            while (spaces < tabWidth && lines[i][spaces] === ' ')
              ++spaces;
            if (spaces > 0)
              lines[i] = lines[i].substring(spaces);
          }
        }
      } else {
        // Indent
        for (let i = startLine; i <= endLine; ++i)
          lines[i] = indent + lines[i];
      }

      editor.value = lines.join('\n');
      // Restore selection approximately
      let newStart = 0;
      for (let i = 0; i < startLine; ++i)
        newStart += lines[i].length + 1;
      let newEnd = newStart;
      for (let i = startLine; i <= endLine; ++i)
        newEnd += lines[i].length + (i < endLine ? 1 : 0);

      editor.setSelectionRange(newStart, newEnd);
      editor.dispatchEvent(new Event('input'));
      return;
    }

    // Single cursor: insert tab
    const indent = tabsAsSpaces ? ' '.repeat(tabWidth) : '\t';
    pushUndo();
    editor.setRangeText(indent, selStart, selEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }

  // =====================================================================
  // Auto-indent on Enter
  // =====================================================================
  function handleEnter(e) {
    if (!autoIndent)
      return;

    e.preventDefault();

    const text = editor.value;
    const pos = editor.selectionStart;
    const before = text.substring(0, pos);
    const lines = before.split('\n');
    const currentLine = lines[lines.length - 1];

    // Get leading whitespace
    const leadingMatch = currentLine.match(/^(\s*)/);
    let indent = leadingMatch ? leadingMatch[1] : '';

    // Extra indent after { or : (for block-structured languages)
    const trimmed = currentLine.trimEnd();
    if (trimmed.endsWith('{') || trimmed.endsWith(':') || trimmed.endsWith('(')) {
      const extra = tabsAsSpaces ? ' '.repeat(tabWidth) : '\t';
      indent += extra;
    }

    const insertion = '\n' + indent;
    pushUndo();
    editor.setRangeText(insertion, pos, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }

  // =====================================================================
  // Auto-close brackets
  // =====================================================================
  function handleAutoClose(e) {
    if (!autoCloseBrackets)
      return false;

    const ch = e.key;
    const closeChar = AUTO_CLOSE_MAP[ch];
    if (!closeChar)
      return false;

    const pos = editor.selectionStart;
    const text = editor.value;

    // For quotes, only auto-close if not already inside a quote
    if (ch === '"' || ch === "'" || ch === '`') {
      // Check if cursor is next to the same char (closing)
      if (text[pos] === ch) {
        e.preventDefault();
        editor.setSelectionRange(pos + 1, pos + 1);
        return true;
      }
    }

    // For closing brackets, just skip if next char matches
    if (CLOSE_BRACKETS.includes(ch)) {
      if (text[pos] === ch) {
        e.preventDefault();
        editor.setSelectionRange(pos + 1, pos + 1);
        return true;
      }
      return false;
    }

    e.preventDefault();
    pushUndo();
    editor.setRangeText(ch + closeChar, pos, editor.selectionEnd, 'end');
    editor.setSelectionRange(pos + 1, pos + 1);
    editor.dispatchEvent(new Event('input'));
    return true;
  }

  // =====================================================================
  // Insert / Overwrite mode
  // =====================================================================
  function handleOverwrite(e) {
    if (insertMode)
      return;
    if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey)
      return;

    const pos = editor.selectionStart;
    const text = editor.value;
    if (pos < text.length && text[pos] !== '\n') {
      e.preventDefault();
      pushUndo();
      editor.setRangeText(e.key, pos, pos + 1, 'end');
      editor.dispatchEvent(new Event('input'));
    }
  }

  // =====================================================================
  // Keyboard event handler
  // =====================================================================
  editor.addEventListener('keydown', (e) => {
    // Auto-complete keyboard handling
    if (acVisible) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        acSelectedIndex = Math.min(acSelectedIndex + 1, acItems.length - 1);
        renderAutoComplete();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        acSelectedIndex = Math.max(acSelectedIndex - 1, 0);
        renderAutoComplete();
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        acceptAutoComplete(acSelectedIndex);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        hideAutoComplete();
        return;
      }
    }

    // Tab
    if (e.key === 'Tab') {
      handleTab(e);
      return;
    }

    // Enter with auto-indent
    if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      handleEnter(e);
      return;
    }

    // Auto-close brackets
    if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      if (handleAutoClose(e))
        return;
      handleOverwrite(e);
    }
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    // Insert toggle
    if (e.key === 'Insert' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      insertMode = !insertMode;
      statusMode.textContent = insertMode ? 'INS' : 'OVR';
      return;
    }

    if (e.key === 'F2' && e.ctrlKey && !e.altKey) {
      e.preventDefault();
      toggleBookmark();
      return;
    }
    if (e.key === 'F2' && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey)
        prevBookmark();
      else
        nextBookmark();
      return;
    }
    if (e.key === 'F5' && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      handleAction('time-date');
      return;
    }

    // Alt+Up/Down: move line
    if (e.altKey && !e.ctrlKey && !e.shiftKey) {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveLineUp();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveLineDown();
        return;
      }
    }

    // Ctrl shortcuts
    if (e.ctrlKey && !e.altKey) {
      const key = e.key.toLowerCase();

      // Zoom with Ctrl+= or Ctrl++ and Ctrl+-
      if (key === '=' || key === '+' || (e.key === '+' && e.shiftKey)) {
        e.preventDefault();
        doZoom(1);
        return;
      }
      if (key === '-') {
        e.preventDefault();
        doZoom(-1);
        return;
      }
      if (key === '0') {
        e.preventDefault();
        doZoom(0, true);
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
        case 'p':
          e.preventDefault();
          handleAction('print');
          break;
        case 'z':
          e.preventDefault();
          if (e.shiftKey)
            doRedo();
          else
            doUndo();
          break;
        case 'y':
          e.preventDefault();
          doRedo();
          break;
        case 'f':
          e.preventDefault();
          handleAction('find');
          break;
        case 'h':
          e.preventDefault();
          handleAction('replace');
          break;
        case 'g':
          e.preventDefault();
          handleAction('goto-line');
          break;
        case 'd':
          e.preventDefault();
          handleAction('duplicate-line');
          break;
        case '/':
          e.preventDefault();
          handleAction('comment-toggle');
          break;
        case 'a':
          // Let default select-all work
          break;
      }
    }
  });

  // =====================================================================
  // Status bar click handlers
  // =====================================================================
  statusEol.addEventListener('click', () => {
    // Cycle through line endings
    const types = ['CRLF', 'LF', 'CR'];
    const idx = types.indexOf(lineEndingType);
    const next = types[(idx + 1) % types.length];
    convertLineEndings(next);
  });

  statusEnc.addEventListener('click', () => {
    const encs = ['utf-8', 'ascii'];
    const idx = encs.indexOf(currentEncoding);
    const next = encs[(idx + 1) % encs.length];
    currentEncoding = next;
    statusEnc.textContent = next.toUpperCase();
    for (const el of document.querySelectorAll('[data-action="encoding"]'))
      el.classList.toggle('checked', el.dataset.enc === next);
  });

  statusMode.addEventListener('click', () => {
    insertMode = !insertMode;
    statusMode.textContent = insertMode ? 'INS' : 'OVR';
  });

  statusLang.addEventListener('click', () => {
    // Cycle through languages (simple approach)
    const langs = Object.keys(LANG_NAMES);
    const idx = langs.indexOf(currentLanguage);
    const next = langs[(idx + 1) % langs.length];
    setLanguage(next);
    rbSyntaxSelect.value = next;
  });

  // =====================================================================
  // Minimap
  // =====================================================================
  const minimapEl = document.getElementById('minimap');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapViewport = document.getElementById('minimap-viewport');

  function renderMinimap() {
    if (!showMinimap || !minimapEl) {
      if (minimapEl) minimapEl.classList.add('hidden');
      return;
    }
    minimapEl.classList.remove('hidden');

    const text = editor.value;
    const lines = text.split('\n');
    const ctx = minimapCanvas.getContext('2d');
    const lineH = 2;
    const charW = 1;

    minimapCanvas.width = 80;
    minimapCanvas.height = Math.max(lines.length * lineH, minimapEl.clientHeight);

    ctx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
    ctx.fillStyle = '#888';

    for (let i = 0; i < lines.length; ++i) {
      const len = Math.min(lines[i].length, 80);
      if (len > 0) {
        ctx.globalAlpha = isLineFolded(i + 1) ? 0.15 : 0.35;
        ctx.fillRect(0, i * lineH, len * charW, lineH - 0.5);
      }
    }
    ctx.globalAlpha = 1;
    updateMinimapViewport();
  }

  function updateMinimapViewport() {
    if (!showMinimap || !minimapViewport) return;
    const lineH = 2;
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 18.2;
    const visibleLines = Math.floor(editor.clientHeight / lineHeight);
    const scrollLine = Math.floor(editor.scrollTop / lineHeight);
    minimapViewport.style.top = scrollLine * lineH + 'px';
    minimapViewport.style.height = Math.max(visibleLines * lineH, 10) + 'px';
  }

  if (minimapEl) {
    minimapEl.addEventListener('click', (e) => {
      const rect = minimapCanvas.getBoundingClientRect();
      const y = e.clientY - rect.top;
      const lineH = 2;
      const targetLine = Math.floor(y / lineH) + 1;
      gotoLine(targetLine);
    });
  }

  // =====================================================================
  // Split View
  // =====================================================================
  let splitViewActive = false;
  let splitEditor = null;
  const splitContainer = document.createElement('div');
  splitContainer.className = 'split-container';

  const splitDivider = document.createElement('div');
  splitDivider.className = 'split-divider';

  document.getElementById('rb-split-view').addEventListener('change', (e) => {
    splitViewActive = e.target.checked;
    toggleSplitView();
    scheduleSaveSettings();
  });

  function toggleSplitView() {
    const wrapper = document.querySelector('.editor-wrapper');

    if (splitViewActive) {
      // Disable minimap when split is active
      if (showMinimap) {
        showMinimap = false;
        const minimapCheck = document.getElementById('rb-show-minimap');
        if (minimapCheck) minimapCheck.checked = false;
        renderMinimap();
      }

      // Create split editor
      splitEditor = document.createElement('textarea');
      splitEditor.className = 'editor-input split-editor' + (wordWrap ? ' word-wrap' : '');
      splitEditor.spellcheck = false;
      splitEditor.autocomplete = 'off';
      splitEditor.value = editor.value;
      splitEditor.style.fontSize = editor.style.fontSize || '';
      splitEditor.style.fontFamily = editor.style.fontFamily || '';

      splitContainer.innerHTML = '';
      splitContainer.appendChild(splitDivider);
      splitContainer.appendChild(splitEditor);
      wrapper.appendChild(splitContainer);
      wrapper.classList.add('split-active');

      // Sync content between editors
      splitEditor.addEventListener('input', () => {
        editor.value = splitEditor.value;
        pushUndo();
        onContentChanged();
      });

      editor.addEventListener('input', syncSplitContent);

      // Draggable divider
      let dragging = false;
      splitDivider.addEventListener('pointerdown', (e) => {
        dragging = true;
        splitDivider.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      splitDivider.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = wrapper.getBoundingClientRect();
        const pct = ((e.clientY - rect.top) / rect.height) * 100;
        const clamped = Math.max(20, Math.min(80, pct));
        wrapper.style.setProperty('--split-top', clamped + '%');
      });
      splitDivider.addEventListener('pointerup', () => { dragging = false; });
      splitDivider.addEventListener('lostpointercapture', () => { dragging = false; });
    } else {
      wrapper.classList.remove('split-active');
      if (splitContainer.parentNode)
        splitContainer.parentNode.removeChild(splitContainer);
      editor.removeEventListener('input', syncSplitContent);
      splitEditor = null;
    }
  }

  function syncSplitContent() {
    if (splitEditor && splitEditor.value !== editor.value)
      splitEditor.value = editor.value;
  }

  // =====================================================================
  // Auto-Complete
  // =====================================================================
  let acVisible = false;
  let acItems = [];
  let acSelectedIndex = -1;
  const acDropdown = document.createElement('div');
  acDropdown.className = 'ac-dropdown';
  acDropdown.style.display = 'none';
  document.querySelector('.editor-wrapper').appendChild(acDropdown);

  function getWordAtCursor() {
    const text = editor.value;
    const pos = editor.selectionStart;
    let start = pos;
    while (start > 0 && /\w/.test(text[start - 1]))
      --start;
    return { word: text.substring(start, pos), start };
  }

  function buildWordList() {
    const text = editor.value;
    const words = new Set();
    const re = /\b\w{3,}\b/g;
    let m;
    while ((m = re.exec(text)) !== null)
      words.add(m[0]);
    return [...words];
  }

  function showAutoComplete() {
    const { word, start } = getWordAtCursor();
    if (word.length < 3) {
      hideAutoComplete();
      return;
    }

    const allWords = buildWordList();
    const lower = word.toLowerCase();
    const matches = allWords.filter(w => w.toLowerCase().startsWith(lower) && w.toLowerCase() !== lower).slice(0, 8);

    if (matches.length === 0) {
      hideAutoComplete();
      return;
    }

    acItems = matches;
    acSelectedIndex = 0;
    renderAutoComplete();
    positionAutoComplete();
    acVisible = true;
  }

  function renderAutoComplete() {
    acDropdown.innerHTML = acItems.map((item, i) =>
      '<div class="ac-item' + (i === acSelectedIndex ? ' selected' : '') + '" data-index="' + i + '">' + escapeHtml(item) + '</div>'
    ).join('');
    acDropdown.style.display = 'block';

    for (const el of acDropdown.querySelectorAll('.ac-item')) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        acceptAutoComplete(parseInt(el.dataset.index, 10));
      });
    }
  }

  function positionAutoComplete() {
    const cs = getComputedStyle(editor);
    const text = editor.value.substring(0, editor.selectionStart);
    const lineHeight = parseFloat(cs.lineHeight) || 18.2;
    const line = text.split('\n').length;
    const top = (line) * lineHeight + 4 - editor.scrollTop;

    const lastLine = text.split('\n').pop();
    const charWidth = 7.8;
    const left = lastLine.length * charWidth + 4 - editor.scrollLeft;

    acDropdown.style.top = Math.min(top, editor.clientHeight - 100) + 'px';
    acDropdown.style.left = Math.min(left, editor.clientWidth - 180) + 'px';
  }

  function acceptAutoComplete(index) {
    if (index < 0 || index >= acItems.length) return;
    const { word, start } = getWordAtCursor();
    const replacement = acItems[index];
    pushUndo();
    editor.setRangeText(replacement, start, editor.selectionStart, 'end');
    editor.dispatchEvent(new Event('input'));
    hideAutoComplete();
    editor.focus();
  }

  function hideAutoComplete() {
    acDropdown.style.display = 'none';
    acVisible = false;
    acItems = [];
    acSelectedIndex = -1;
  }

  let acTimeout = null;
  editor.addEventListener('input', () => {
    clearTimeout(acTimeout);
    acTimeout = setTimeout(showAutoComplete, 200);
  });

  editor.addEventListener('blur', () => setTimeout(hideAutoComplete, 150));
  document.addEventListener('pointerdown', (e) => {
    if (acVisible && !acDropdown.contains(e.target))
      hideAutoComplete();
  });

  // =====================================================================
  // Line Bookmarks
  // =====================================================================
  function toggleBookmark() {
    const line = getCurrentLine();
    if (bookmarks.has(line))
      bookmarks.delete(line);
    else
      bookmarks.add(line);
    scheduleLineNumbers();
  }

  function nextBookmark() {
    if (bookmarks.size === 0) return;
    const current = getCurrentLine();
    const sorted = [...bookmarks].sort((a, b) => a - b);
    const next = sorted.find(b => b > current) || sorted[0];
    gotoLine(next);
  }

  function prevBookmark() {
    if (bookmarks.size === 0) return;
    const current = getCurrentLine();
    const sorted = [...bookmarks].sort((a, b) => b - a);
    const prev = sorted.find(b => b < current) || sorted[0];
    gotoLine(prev);
  }

  function clearBookmarks() {
    bookmarks.clear();
    scheduleLineNumbers();
  }

  // =====================================================================
  // Persistent Settings (localStorage)
  // =====================================================================
  const SETTINGS_KEY = 'sz-notepad-settings';

  function saveSettings() {
    try {
      const settings = {
        wordWrap, showLineNumbers, showWhitespace, showLineEndings,
        showLongLineMarker, highlightCurrentLine, autoIndent,
        autoCloseBrackets, tabWidth, tabsAsSpaces, longLineColumn,
        currentEncoding, baseFontSize, showMinimap, zoomLevel,
        splitViewActive,
      };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
  }

  let saveSettingsTimeout = null;
  function scheduleSaveSettings() {
    clearTimeout(saveSettingsTimeout);
    saveSettingsTimeout = setTimeout(saveSettings, 500);
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.wordWrap != null) wordWrap = s.wordWrap;
      if (s.showLineNumbers != null) showLineNumbers = s.showLineNumbers;
      if (s.showWhitespace != null) showWhitespace = s.showWhitespace;
      if (s.showLineEndings != null) showLineEndings = s.showLineEndings;
      if (s.showLongLineMarker != null) showLongLineMarker = s.showLongLineMarker;
      if (s.highlightCurrentLine != null) highlightCurrentLine = s.highlightCurrentLine;
      if (s.autoIndent != null) autoIndent = s.autoIndent;
      if (s.autoCloseBrackets != null) autoCloseBrackets = s.autoCloseBrackets;
      if (s.tabWidth != null) tabWidth = s.tabWidth;
      if (s.tabsAsSpaces != null) tabsAsSpaces = s.tabsAsSpaces;
      if (s.longLineColumn != null) longLineColumn = s.longLineColumn;
      if (s.currentEncoding != null) currentEncoding = s.currentEncoding;
      if (s.baseFontSize != null) baseFontSize = s.baseFontSize;
      if (s.showMinimap != null) showMinimap = s.showMinimap;
      if (s.zoomLevel != null) zoomLevel = s.zoomLevel;
      if (s.splitViewActive != null) splitViewActive = s.splitViewActive;

      const check = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.checked = val;
      };
      check('rb-word-wrap', wordWrap);
      check('rb-line-numbers', showLineNumbers);
      check('rb-show-whitespace', showWhitespace);
      check('rb-show-line-endings', showLineEndings);
      check('rb-long-line-marker', showLongLineMarker);
      check('rb-highlight-current-line', highlightCurrentLine);
      check('rb-auto-indent', autoIndent);
      check('rb-auto-close-brackets', autoCloseBrackets);
      check('rb-show-minimap', showMinimap);
      check('rb-split-view', splitViewActive);

      statusEnc.textContent = currentEncoding.toUpperCase();
      editor.style.tabSize = tabWidth;
      editor.style.MozTabSize = tabWidth;
      highlightPre.style.tabSize = tabWidth;
      highlightPre.style.MozTabSize = tabWidth;
    } catch {}
  }

  // =====================================================================
  // Drag-and-Drop File Open
  // =====================================================================
  const editorContainer = document.getElementById('editor-container');
  const dropOverlay = document.getElementById('drop-overlay');

  editorContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (dropOverlay) dropOverlay.classList.add('visible');
  });

  editorContainer.addEventListener('dragleave', (e) => {
    if (!editorContainer.contains(e.relatedTarget))
      if (dropOverlay) dropOverlay.classList.remove('visible');
  });

  editorContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    if (dropOverlay) dropOverlay.classList.remove('visible');
    const files = e.dataTransfer.files;
    if (files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      loadFile('/user/documents/' + file.name, reader.result);
    };
    reader.readAsText(file);
  });

  // =====================================================================
  // Resize observer for scroll sync
  // =====================================================================
  const resizeObserver = new ResizeObserver(() => {
    syncScroll();
    scheduleLineNumbers();
    updateCurrentLineHighlight();
    updateLongLineMarker();
  });
  resizeObserver.observe(editor);

  // =====================================================================
  // Init
  // =====================================================================
  loadSettings();
  applyWordWrap();
  scheduleLineNumbers();
  updateLongLineMarker();
  renderMinimap();
  if (splitViewActive) toggleSplitView();

  // Push initial undo state
  undoStack.push({
    text: '',
    selStart: 0,
    selEnd: 0,
  });

  const cmd = Kernel32.GetCommandLine();
  if (cmd.path)
    loadFile(cmd.path);
  else {
    updateTitle();
    updateStatusBar();
    scheduleHighlight();
  }
  editor.focus();

  // the desktop's close button asks to save, like File > Exit
  User32.RegisterWindowProc((msg) => {
    if (msg !== WM_CLOSE)
      return false;
    doExit();
    return true;
  });
})();
