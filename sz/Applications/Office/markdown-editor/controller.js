;(function() {
  'use strict';

  const { User32, Kernel32, ComDlg32 } = SZ.Dlls || {};

  // -----------------------------------------------------------------------
  // State
  // -----------------------------------------------------------------------
  let currentFilePath = null;
  let currentFileName = 'Untitled';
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
    return SZ.MarkdownParser.markdownToHtml(md);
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
      case 'print': window.print(); break;
      case 'export-html': doExportHtml(); break;
      case 'zoom-in': doZoom(10); break;
      case 'zoom-out': doZoom(-10); break;
      case 'about': SZ.Dialog.show('dlg-about'); break;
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
    const html = '<!DOCTYPE html>\n<html>\n<head><meta charset="UTF-8"><title>' +
      currentFileName.replace(/\.[^.]+$/, '') +
      '</title></head>\n<body>\n' + markdownToHtml(source.value) + '\n</body>\n</html>';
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
