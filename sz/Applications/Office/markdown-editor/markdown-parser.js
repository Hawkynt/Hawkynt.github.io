;(function(global) {
  'use strict';

  const ASCII_PUNCT_RE = /^[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]$/;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function unescapeBackslashes(str) {
    return str.replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g, '$1');
  }

  // Links and images may only lead to web pages, mail addresses, anchors
  // and relative paths; images may also be inline data images.
  function safeUrl(url, isImage) {
    const t = String(url || '').trim();
    const m = /^([a-z][a-z0-9+.\-]*):/i.exec(t.replace(/[\u0000-\u0020]/g, ''));
    if (!m)
      return t;
    const scheme = m[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https' || (!isImage && scheme === 'mailto'))
      return t;
    if (isImage && /^data:image\/(png|gif|jpe?g|webp|bmp);/i.test(t))
      return t;
    return '#';
  }

  // -----------------------------------------------------------------------
  // Lightweight syntax highlighting for fenced code blocks
  // Operates only on raw text and escapes every emitted slice, so output
  // preserves exact textContent with zero HTML injection risk.
  // -----------------------------------------------------------------------
  const LANG_KEYWORDS = {
    js: /\b(?:async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|with|yield)\b/,
    ts: /\b(?:abstract|any|as|async|await|boolean|break|case|catch|class|const|continue|debugger|declare|default|delete|do|else|enum|export|extends|false|finally|for|from|function|if|implements|import|in|infer|instanceof|interface|keyof|let|module|namespace|never|new|null|number|of|override|private|protected|public|readonly|return|static|string|super|switch|this|throw|true|try|type|typeof|undefined|unknown|var|void|while|yield)\b/,
    py: /\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b/,
    c: /\b(?:auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|inline|int|long|register|restrict|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|bool|true|false|NULL|nullptr|class|namespace|template|typename|public|private|protected|virtual|override|using|new|delete|try|catch|throw)\b/,
    cs: /\b(?:abstract|as|async|await|base|bool|break|byte|case|catch|char|checked|class|const|continue|decimal|default|delegate|do|double|else|enum|event|explicit|extern|false|finally|fixed|float|for|foreach|goto|if|implicit|in|int|interface|internal|is|lock|long|namespace|new|null|object|operator|out|override|params|private|protected|public|readonly|record|ref|return|sbyte|sealed|short|sizeof|stackalloc|static|string|struct|switch|this|throw|true|try|typeof|uint|ulong|unchecked|unsafe|ushort|using|var|virtual|void|volatile|while)\b/,
    java: /\b(?:abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|false|final|finally|float|for|if|implements|import|instanceof|int|interface|long|native|new|null|package|private|protected|public|return|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|true|try|var|void|volatile|while)\b/,
    sh: /\b(?:case|do|done|elif|else|esac|export|fi|for|function|if|in|local|readonly|return|select|set|then|unset|until|while)\b/,
    sql: /\b(?:ADD|ALL|ALTER|AND|AS|ASC|BETWEEN|BY|CASE|CHECK|COLUMN|CONSTRAINT|CREATE|DATABASE|DEFAULT|DELETE|DESC|DISTINCT|DROP|ELSE|END|EXISTS|FOREIGN|FROM|FULL|GROUP|HAVING|IN|INDEX|INNER|INSERT|INTO|IS|JOIN|KEY|LEFT|LIKE|LIMIT|NOT|NULL|OFFSET|ON|OR|ORDER|OUTER|PRIMARY|RIGHT|SELECT|SET|TABLE|THEN|TOP|UNION|UNIQUE|UPDATE|VALUES|VIEW|WHEN|WHERE)\b/i,
    css: /\b(?:important|inherit|initial|unset|none|auto|block|inline|flex|grid|absolute|relative|fixed|sticky|hidden|visible|solid|dashed|dotted)\b/,
    json: /\b(?:true|false|null)\b/
  };

  const LANG_ALIASES = {
    javascript: 'js', mjs: 'js', cjs: 'js', jsx: 'js',
    typescript: 'ts', tsx: 'ts',
    python: 'py',
    cpp: 'c', cxx: 'c', cc: 'c', h: 'c', hpp: 'c',
    csharp: 'cs', 'c#': 'cs',
    bash: 'sh', shell: 'sh', zsh: 'sh',
    html: 'html', xml: 'html', svg: 'html'
  };

  function highlightCode(code, lang) {
    if (!lang)
      return escapeHtml(code);
    const key = LANG_ALIASES[lang.toLowerCase()] || lang.toLowerCase();

    if (key === 'html') {
      const htmlRe = /<!--[\s\S]*?-->|<\/?[a-zA-Z][\w:\-]*|\s+[a-zA-Z_:][\w:.\-]*(?=\s*=)|"[^"]*"|'[^']*'|\/?>/g;
      let out = '';
      let last = 0;
      let m;
      while ((m = htmlRe.exec(code)) !== null) {
        if (m.index > last)
          out += escapeHtml(code.slice(last, m.index));
        const tok = m[0];
        if (tok.startsWith('<!--'))
          out += '<span class="hl-cmt">' + escapeHtml(tok) + '</span>';
        else if (tok.startsWith('"') || tok.startsWith("'"))
          out += '<span class="hl-str">' + escapeHtml(tok) + '</span>';
        else if (tok.startsWith('<') || tok.endsWith('>'))
          out += '<span class="hl-kw">' + escapeHtml(tok) + '</span>';
        else
          out += '<span class="hl-attr">' + escapeHtml(tok) + '</span>';
        last = htmlRe.lastIndex;
      }
      if (last < code.length)
        out += escapeHtml(code.slice(last));
      return out;
    }

    const kwRe = LANG_KEYWORDS[key];
    if (!kwRe)
      return escapeHtml(code);

    const hashComment = key === 'py' || key === 'sh';
    const sqlComment = key === 'sql';
    const tokenPattern = hashComment
      ? /(#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0[xX][0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|[A-Za-z_]\w*)/g
      : sqlComment
        ? /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:\\.|[^"\\])*"|\b\d+(?:\.\d+)?\b|[A-Za-z_]\w*)/g
        : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b0[xX][0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|[A-Za-z_]\w*)/g;

    let out = '';
    let last = 0;
    let m;
    while ((m = tokenPattern.exec(code)) !== null) {
      if (m.index > last)
        out += escapeHtml(code.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith('//') || tok.startsWith('/*') || (hashComment && tok.startsWith('#')) || (sqlComment && tok.startsWith('--')))
        out += '<span class="hl-cmt">' + escapeHtml(tok) + '</span>';
      else if (tok[0] === '"' || tok[0] === "'" || tok[0] === '`')
        out += '<span class="hl-str">' + escapeHtml(tok) + '</span>';
      else if (/^\d/.test(tok))
        out += '<span class="hl-num">' + escapeHtml(tok) + '</span>';
      else if (kwRe.test(tok))
        out += '<span class="hl-kw">' + escapeHtml(tok) + '</span>';
      else
        out += escapeHtml(tok);
      last = tokenPattern.lastIndex;
    }
    if (last < code.length)
      out += escapeHtml(code.slice(last));
    return out;
  }

  // -----------------------------------------------------------------------
  // Column / indentation helpers (CommonMark 4-column tab stops)
  // -----------------------------------------------------------------------
  function countIndent(line) {
    let col = 0;
    for (let i = 0; i < line.length; ++i) {
      if (line[i] === ' ')
        ++col;
      else if (line[i] === '\t')
        col += 4 - (col % 4);
      else
        break;
    }
    return col;
  }

  function stripIndent(line, maxCols) {
    let col = 0;
    let i = 0;
    while (i < line.length && col < maxCols) {
      if (line[i] === ' ') {
        ++col;
        ++i;
      } else if (line[i] === '\t') {
        const nextCol = col + (4 - (col % 4));
        if (nextCol > maxCols)
          return ' '.repeat(nextCol - maxCols) + line.slice(i + 1);
        col = nextCol;
        ++i;
      } else {
        break;
      }
    }
    return line.slice(i);
  }

  function isBlank(line) {
    return /^[ \t]*$/.test(line);
  }

  // -----------------------------------------------------------------------
  // Block matchers
  // -----------------------------------------------------------------------
  function matchFenceOpen(line) {
    const indent = countIndent(line);
    if (indent > 3)
      return null;
    const stripped = stripIndent(line, indent);
    const m = /^(`{3,}|~{3,})(.*)$/.exec(stripped);
    if (!m)
      return null;
    const fence = m[1];
    const ch = fence[0];
    const info = m[2].trim();
    if (ch === '`' && info.indexOf('`') !== -1)
      return null;
    return { indent, ch, len: fence.length, info };
  }

  function isFenceClose(line, fence) {
    const indent = countIndent(line);
    if (indent > 3)
      return false;
    const stripped = stripIndent(line, indent);
    const re = fence.ch === '`' ? /^`{3,}[ \t]*$/ : /^~{3,}[ \t]*$/;
    if (!re.test(stripped))
      return false;
    const count = stripped.replace(/[ \t]+$/, '').length;
    return count >= fence.len;
  }

  function matchAtxHeading(line) {
    const indent = countIndent(line);
    if (indent > 3)
      return null;
    const stripped = stripIndent(line, indent);
    const m = /^(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/.exec(stripped);
    if (!m)
      return null;
    const level = m[1].length;
    let text = (m[2] || '').trim();
    // Strip optional closing sequence of # preceded by space/tab
    text = text.replace(/(?:^|[ \t]+)#+[ \t]*$/, '').trim();
    return { level, text };
  }

  function matchSetextUnderline(line) {
    const indent = countIndent(line);
    if (indent > 3)
      return null;
    const stripped = stripIndent(line, indent);
    const m = /^(=+|-+)[ \t]*$/.exec(stripped);
    if (!m)
      return null;
    return m[1][0] === '=' ? 1 : 2;
  }

  function isThematicBreak(line) {
    const indent = countIndent(line);
    if (indent > 3)
      return false;
    const stripped = stripIndent(line, indent);
    return /^(?:(\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/.test(stripped);
  }

  function matchBlockquote(line) {
    const indent = countIndent(line);
    if (indent > 3)
      return null;
    const stripped = stripIndent(line, indent);
    if (stripped[0] !== '>')
      return null;
    let rest = stripped.slice(1);
    if (rest[0] === ' ')
      rest = rest.slice(1);
    else if (rest[0] === '\t')
      rest = '   ' + rest.slice(1);
    return rest;
  }

  function matchListMarker(line, allowAnyIndent) {
    const indent = countIndent(line);
    if (!allowAnyIndent && indent > 3)
      return null;
    const stripped = stripIndent(line, indent);
    if (!allowAnyIndent && isThematicBreak(line))
      return null;
    if (allowAnyIndent && /^(?:(\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/.test(stripped))
      return null;

    let m = /^([-+*])(?:([ \t]+)(.*)|()())$/.exec(stripped);
    if (m) {
      const markerLen = 1;
      const ws = m[2] || '';
      const rest = m[3] || '';
      const wsCols = countIndent(ws);
      const afterMarker = (rest === '' || wsCols >= 5) ? 1 : Math.max(1, wsCols);
      const content = rest === '' ? '' : (wsCols >= 5 ? stripIndent(ws + rest, 1) : rest);
      return {
        ordered: false,
        delim: m[1],
        start: 1,
        markerIndent: indent,
        contentIndent: indent + markerLen + afterMarker,
        rest: content
      };
    }

    m = /^(\d{1,9})([.)])(?:([ \t]+)(.*)|()())$/.exec(stripped);
    if (m) {
      const numStr = m[1];
      const delim = m[2];
      const markerLen = numStr.length + 1;
      const ws = m[3] || '';
      const rest = m[4] || '';
      const wsCols = countIndent(ws);
      const afterMarker = (rest === '' || wsCols >= 5) ? 1 : Math.max(1, wsCols);
      const content = rest === '' ? '' : (wsCols >= 5 ? stripIndent(ws + rest, 1) : rest);
      return {
        ordered: true,
        delim,
        start: parseInt(numStr, 10),
        markerIndent: indent,
        contentIndent: indent + markerLen + afterMarker,
        rest: content
      };
    }

    return null;
  }

  // -----------------------------------------------------------------------
  // GFM Table helpers
  // -----------------------------------------------------------------------
  function splitTableRow(line) {
    let s = line.trim();
    if (s.startsWith('|'))
      s = s.slice(1);
    if (s.endsWith('|') && !/(?:^|[^\\])(?:\\\\)*\\\|$/.test(s))
      s = s.slice(0, -1);

    const cells = [];
    let current = '';
    for (let i = 0; i < s.length; ++i) {
      if (s[i] === '\\' && i + 1 < s.length && s[i + 1] === '|') {
        current += '|';
        ++i;
      } else if (s[i] === '|') {
        cells.push(current.trim());
        current = '';
      } else {
        current += s[i];
      }
    }
    cells.push(current.trim());
    return cells;
  }

  function parseTableDelimiter(line) {
    const trimmed = line.trim();
    if (trimmed.indexOf('|') === -1 && !/^:?-{1,}:?$/.test(trimmed))
      return null;
    if (trimmed.indexOf('|') === -1)
      return null;
    const cells = splitTableRow(trimmed);
    if (cells.length === 0)
      return null;
    const aligns = [];
    for (let i = 0; i < cells.length; ++i) {
      const c = cells[i];
      if (!/^:?-{1,}:?$/.test(c))
        return null;
      const left = c[0] === ':';
      const right = c[c.length - 1] === ':';
      if (left && right)
        aligns.push('center');
      else if (left)
        aligns.push('left');
      else if (right)
        aligns.push('right');
      else
        aligns.push('');
    }
    return aligns;
  }

  function matchTableStart(lines, idx) {
    if (idx + 1 >= lines.length)
      return null;
    if (countIndent(lines[idx]) > 3 || countIndent(lines[idx + 1]) > 3)
      return null;
    if (lines[idx].indexOf('|') === -1)
      return null;
    const aligns = parseTableDelimiter(lines[idx + 1]);
    if (!aligns)
      return null;
    const headers = splitTableRow(lines[idx]);
    if (headers.length !== aligns.length)
      return null;
    return { headers, aligns };
  }

  function makeFlavor(id, label, group, hint, overrides) {
    return Object.assign({
      id,
      label,
      group,
      hint,
      tables: false,
      taskLists: false,
      strikethrough: false,
      criticDel: false,
      criticIns: false,
      criticMark: false,
      gitlabDiff: false,
      plusIns: false,
      highlight: false,
      supStyle: '',
      subscript: false,
      supSub: false,
      footnotes: false,
      abbreviations: false,
      defLists: false,
      smartTypo: false,
      tocStyle: '',
      math: false,
      mathDollar: false,
      mathLatex: false,
      mathFence: false,
      mathMarkua: false,
      alerts: false,
      obsidianCallouts: false,
      safeHtml: false,
      frontMatter: false,
      wikilinks: false,
      tags: false,
      mermaidNative: false
    }, overrides || {});
  }

  // All 20 dialects from the Markdown Flavors Comparison Table plus CommonMark, Extended, and Obsidian / Wiki
  const FLAVOR_LIST = [
    makeFlavor('commonmark', 'CommonMark', 'Core & Standards', 'Core headings, lists, links & code'),
    makeFlavor('gfm', 'GitHub (GFM)', 'Platforms & Git', 'Tables, Tasks, ~~Del~~, Alerts, Footnotes, Mermaid', {
      tables: true, taskLists: true, strikethrough: true, alerts: true, footnotes: true, safeHtml: true, mermaidNative: true
    }),
    makeFlavor('gitlab', 'GitLab (GLFM)', 'Platforms & Git', 'Tables, Tasks, {-Del-}, {+Ins+}, Footnotes, Math, Mermaid', {
      tables: true, taskLists: true, strikethrough: true, gitlabDiff: true, footnotes: true, alerts: true, safeHtml: true,
      math: true, mathDollar: true, mathFence: true, mermaidNative: true
    }),
    makeFlavor('extramark', 'ExtraMark', 'Standards & Publishing', '^Sup^, ~Sub~, CriticMarkup, Footnotes, Tasks, Tables, Abbr, DefList', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true, criticDel: true, criticIns: true, criticMark: true,
      footnotes: true, taskLists: true, tables: true, abbreviations: true, defLists: true
    }),
    makeFlavor('multimarkdown', 'MultiMarkdown', 'Standards & Publishing', '^Sup^, ~Sub~, CriticMarkup, Abbr, DefList, Smart Typo, {{TOC}}, LaTeX Math', {
      supStyle: 'caret', subscript: true, supSub: true, criticDel: true, criticIns: true, criticMark: true,
      footnotes: true, tables: true, abbreviations: true, defLists: true, smartTypo: true, tocStyle: 'braces',
      math: true, mathLatex: true, frontMatter: true
    }),
    makeFlavor('pandoc', 'Pandoc', 'Standards & Publishing', '^Sup^, ~Sub~, ~~Del~~, Footnotes, Tables, Abbr, DefList, $Math$, YAML', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true, footnotes: true, tables: true,
      abbreviations: true, defLists: true, math: true, mathDollar: true, frontMatter: true
    }),
    makeFlavor('extended', 'Extended (All-in-One)', 'Standards & Publishing', 'GFM + ==Mark==, ^Sup^/~Sub~, DefList, Abbr, Smart Typo, Math, YAML', {
      tables: true, taskLists: true, strikethrough: true, alerts: true, footnotes: true, safeHtml: true,
      highlight: true, supStyle: 'caret', subscript: true, supSub: true, defLists: true, abbreviations: true,
      frontMatter: true, math: true, mathDollar: true, mathFence: true, mermaidNative: true
    }),
    makeFlavor('markdown-extra', 'Markdown Extra', 'Standards & Publishing', 'Footnotes, Tables, Abbreviations, Definition Lists', {
      footnotes: true, tables: true, abbreviations: true, defLists: true
    }),
    makeFlavor('kramdown', 'Kramdown', 'Standards & Publishing', 'Footnotes, Tables, Abbreviations, Definition Lists', {
      footnotes: true, tables: true, abbreviations: true, defLists: true
    }),
    makeFlavor('markua', 'Markua', 'Standards & Publishing', '^Sup^, ~Sub~, CriticMarkup, Footnotes, Tables, DefList, `Math`$', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true, criticDel: true, criticIns: true, criticMark: true,
      footnotes: true, tables: true, defLists: true, math: true, mathDollar: true, mathMarkua: true
    }),
    makeFlavor('maruku', 'Maruku', 'Standards & Publishing', 'Footnotes, Tables, Abbreviations, DefList, $Math$ / $$Math$$', {
      footnotes: true, tables: true, abbreviations: true, defLists: true, math: true, mathDollar: true
    }),
    makeFlavor('scholarly', 'ScholarlyMarkdown', 'Standards & Publishing', '$Math$ and ```math fenced blocks', {
      math: true, mathDollar: true, mathFence: true
    }),
    makeFlavor('obsidian', 'Obsidian / Wiki', 'Apps & Editors', 'GFM + [[Links]], ![[Embeds]], #Tags, Callouts, ==Mark==, Math, Mermaid', {
      tables: true, taskLists: true, strikethrough: true, alerts: true, obsidianCallouts: true, footnotes: true, safeHtml: true,
      highlight: true, frontMatter: true, math: true, mathDollar: true, wikilinks: true, tags: true, mermaidNative: true
    }),
    makeFlavor('ia-writer', 'iA Writer', 'Apps & Editors', 'Footnotes, Tasks, Tables, {{TOC}}, $Math$ & LaTeX Math', {
      footnotes: true, taskLists: true, tables: true, tocStyle: 'braces', math: true, mathDollar: true, mathLatex: true
    }),
    makeFlavor('haroopad', 'Haroopad', 'Apps & Editors', '==Mark==, Task Lists, [TOC], Mermaid', {
      highlight: true, taskLists: true, tocStyle: 'brackets', mermaidNative: true
    }),
    makeFlavor('ghost', 'Ghost', 'Apps & Editors', '^Sup^, ~Sub~, ~~Del~~, ==Mark==', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true, highlight: true
    }),
    makeFlavor('trello', 'Trello', 'Platforms & Git', 'Core Markdown + ~~Strikethrough~~', {
      strikethrough: true
    }),
    makeFlavor('taiga', 'Taiga', 'Platforms & Git', 'Core Markdown + Tables', {
      tables: true
    }),
    makeFlavor('remarkable', 'Remarkable', 'Parsers & Libraries', '^Sup^, ~Sub~, ~~Del~~, ++Ins++, ==Mark==, Smart Typo', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true, plusIns: true, highlight: true, smartTypo: true
    }),
    makeFlavor('showdown', 'Showdown', 'Parsers & Libraries', '~~Del~~, Footnotes, Tasks, Tables, [toc], Math & AsciiMath', {
      strikethrough: true, footnotes: true, taskLists: true, tables: true, tocStyle: 'brackets',
      math: true, mathDollar: true, mathLatex: true, mathFence: true
    }),
    makeFlavor('redcarpet', 'Redcarpet', 'Parsers & Libraries', '^(Sup), ~~Del~~, ==Mark==, Footnotes, Tables', {
      supStyle: 'paren', strikethrough: true, highlight: true, footnotes: true, tables: true
    }),
    makeFlavor('markdown2', 'Markdown2', 'Parsers & Libraries', '^Sup^ and Tables', {
      supStyle: 'caret', tables: true
    }),
    makeFlavor('s9e', 's9e\\TextFormatter', 'Parsers & Libraries', '^Sup^, ~Sub~, ~~Del~~', {
      supStyle: 'caret', subscript: true, supSub: true, strikethrough: true
    })
  ];

  const FLAVOR_PRESETS = Object.create(null);
  for (let i = 0; i < FLAVOR_LIST.length; ++i)
    FLAVOR_PRESETS[FLAVOR_LIST[i].id] = FLAVOR_LIST[i];

  function getFlavorFeatures(flavor) {
    const key = typeof flavor === 'string' ? flavor.toLowerCase() : 'gfm';
    return FLAVOR_PRESETS[key] || FLAVOR_PRESETS.gfm;
  }

  const ALERT_META = {
    note: { icon: '\u2139\uFE0F', title: 'Note', cls: 'note' },
    info: { icon: '\u2139\uFE0F', title: 'Info', cls: 'note' },
    tip: { icon: '\uD83D\uDCA1', title: 'Tip', cls: 'tip' },
    hint: { icon: '\uD83D\uDCA1', title: 'Hint', cls: 'tip' },
    important: { icon: '\u2757', title: 'Important', cls: 'important' },
    warning: { icon: '\u26A0\uFE0F', title: 'Warning', cls: 'warning' },
    caution: { icon: '\uD83D\uDED1', title: 'Caution', cls: 'caution' },
    danger: { icon: '\uD83D\uDED1', title: 'Danger', cls: 'caution' },
    example: { icon: '\uD83D\uDCCC', title: 'Example', cls: 'important' },
    quote: { icon: '\u275D', title: 'Quote', cls: 'quote' },
    todo: { icon: '\u2611\uFE0F', title: 'Todo', cls: 'tip' },
    abstract: { icon: '\uD83D\uDCCB', title: 'Abstract', cls: 'note' },
    summary: { icon: '\uD83D\uDCCB', title: 'Summary', cls: 'note' }
  };

  const LATEX_SYMBOLS = {
    '\\alpha': '\u03B1', '\\beta': '\u03B2', '\\gamma': '\u03B3', '\\delta': '\u03B4',
    '\\epsilon': '\u03B5', '\\theta': '\u03B8', '\\lambda': '\u03BB', '\\mu': '\u03BC',
    '\\pi': '\u03C0', '\\sigma': '\u03C3', '\\phi': '\u03C6', '\\omega': '\u03C9',
    '\\Delta': '\u0394', '\\Sigma': '\u03A3', '\\Omega': '\u03A9', '\\Pi': '\u03A0',
    '\\infty': '\u221E', '\\sum': '\u2211', '\\prod': '\u220F', '\\int': '\u222B',
    '\\sqrt': '\u221A', '\\pm': '\u00B1', '\\mp': '\u2213', '\\times': '\u00D7',
    '\\cdot': '\u00B7', '\\div': '\u00F7', '\\le': '\u2264', '\\leq': '\u2264',
    '\\ge': '\u2265', '\\geq': '\u2265', '\\ne': '\u2260', '\\neq': '\u2260',
    '\\approx': '\u2248', '\\equiv': '\u2261', '\\to': '\u2192', '\\rightarrow': '\u2192',
    '\\leftarrow': '\u2190', '\\Rightarrow': '\u21D2', '\\Leftrightarrow': '\u21D4',
    '\\in': '\u2208', '\\notin': '\u2209', '\\subset': '\u2282', '\\forall': '\u2200',
    '\\exists': '\u2203', '\\partial': '\u2202', '\\nabla': '\u2207'
  };

  function formatMathExpression(raw) {
    let s = escapeHtml(raw.trim());
    // Replace \frac{a}{b} with (a)/(b) styled visually
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="md-math-frac"><span class="md-math-num">$1</span><span class="md-math-den">$2</span></span>');
    // Replace known LaTeX symbols
    s = s.replace(/\\[A-Za-z]+/g, m => LATEX_SYMBOLS[m] || m);
    // Superscripts and subscripts: ^{...} or ^x, _{...} or _x
    s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>').replace(/\^([A-Za-z0-9])/g, '<sup>$1</sup>');
    s = s.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>').replace(/_([A-Za-z0-9])/g, '<sub>$1</sub>');
    return s;
  }

  function slugifyId(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'ref';
  }

  function extractFootnotes(lines) {
    const defs = new Map();
    const out = [];
    let inFence = null;
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!inFence) {
        const f = matchFenceOpen(line);
        if (f) {
          inFence = f;
          out.push(line);
          ++i;
          continue;
        }
        const m = /^\[\^([^\s\]]+)\]:[ \t]*(.*)$/.exec(line);
        if (m) {
          const id = m[1];
          const bodyLines = [m[2]];
          ++i;
          while (i < lines.length) {
            if (isBlank(lines[i])) {
              if (i + 1 < lines.length && countIndent(lines[i + 1]) >= 2) {
                bodyLines.push('');
                ++i;
                continue;
              }
              break;
            }
            if (countIndent(lines[i]) >= 2) {
              bodyLines.push(stripIndent(lines[i], Math.min(4, countIndent(lines[i]))));
              ++i;
            } else {
              break;
            }
          }
          defs.set(id, bodyLines.join('\n').trim());
          continue;
        }
      } else if (isFenceClose(line, inFence)) {
        inFence = null;
      }
      out.push(line);
      ++i;
    }
    return { lines: out, defs };
  }

  function extractAbbreviations(lines) {
    const defs = [];
    const seen = new Map();
    const out = [];
    let inFence = null;
    for (let i = 0; i < lines.length; ++i) {
      const line = lines[i];
      if (!inFence) {
        const f = matchFenceOpen(line);
        if (f) {
          inFence = f;
          out.push(line);
          continue;
        }
        const m = /^\*\[([^\]]+)\]:[ \t]*(.+)$/.exec(line);
        if (m) {
          const term = m[1].trim();
          const def = m[2].trim();
          if (term && def)
            seen.set(term, def);
          continue;
        }
      } else if (isFenceClose(line, inFence)) {
        inFence = null;
      }
      out.push(line);
    }
    seen.forEach((def, term) => defs.push({ term, def }));
    defs.sort((a, b) => b.term.length - a.term.length);
    return { lines: out, defs };
  }

  function applySmartTypography(text) {
    return text
      .replace(/\(c\)/gi, '\u00A9')
      .replace(/\(r\)/gi, '\u00AE')
      .replace(/\(tm\)/gi, '\u2122')
      .replace(/\(p\)/gi, '\u2117')
      .replace(/\+-/g, '\u00B1')
      .replace(/\.\.\./g, '\u2026')
      .replace(/---/g, '\u2014')
      .replace(/--/g, '\u2013')
      .replace(/"([^"\n]+)"/g, '\u201C$1\u201D');
  }

  function applyAbbreviationsHtml(escapedChunk, abbrs) {
    if (!abbrs || abbrs.length === 0)
      return escapedChunk;
    const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp('\\b(' + abbrs.map(a => escRe(escapeHtml(a.term))).join('|') + ')\\b', 'g');
    const byTerm = new Map(abbrs.map(a => [escapeHtml(a.term), a.def]));
    return escapedChunk.replace(pattern, m => {
      const def = byTerm.get(m);
      return def ? '<abbr title="' + escapeHtml(def) + '">' + m + '</abbr>' : m;
    });
  }

  function matchTocMarker(line, tocStyle) {
    const t = line.trim();
    if (tocStyle === 'braces')
      return /^\{\{TOC\}\}$/i.test(t);
    if (tocStyle === 'brackets')
      return /^\[TOC\]$/i.test(t);
    return false;
  }

  function parseFrontMatter(lines) {
    if (lines.length < 3 || !/^---[ \t]*$/.test(lines[0]))
      return null;
    let closeIdx = -1;
    for (let i = 1; i < lines.length; ++i) {
      if (/^(?:---|\.\.\.)[ \t]*$/.test(lines[i])) {
        closeIdx = i;
        break;
      }
      if (i > 40)
        return null;
    }
    if (closeIdx < 2)
      return null;
    const entries = [];
    for (let i = 1; i < closeIdx; ++i) {
      const l = lines[i].trim();
      if (!l || l.startsWith('#'))
        continue;
      const m = /^([A-Za-z0-9_.\-]+)[ \t]*:[ \t]*(.*)$/.exec(l);
      if (m) {
        entries.push({ key: m[1], value: m[2].replace(/^['"]|['"]$/g, '') });
      } else if (l.startsWith('- ') && entries.length > 0) {
        const last = entries[entries.length - 1];
        last.value = last.value ? (last.value + ', ' + l.slice(2).trim()) : l.slice(2).trim();
      } else {
        return null;
      }
    }
    if (entries.length === 0)
      return null;
    let html = '<div class="frontmatter-card"><div class="frontmatter-header">YAML Front Matter</div><dl class="frontmatter-list">';
    for (let i = 0; i < entries.length; ++i)
      html += '<dt>' + escapeHtml(entries[i].key) + '</dt><dd>' + escapeHtml(entries[i].value) + '</dd>';
    html += '</dl></div>';
    return { html, nextIndex: closeIdx + 1 };
  }

  function matchDefListStart(lines, idx) {
    if (idx + 1 >= lines.length)
      return false;
    const term = lines[idx];
    const def = lines[idx + 1];
    if (isBlank(term) || countIndent(term) > 3)
      return false;
    if (matchAtxHeading(term) || matchFenceOpen(term) || isThematicBreak(term) || matchBlockquote(term) !== null || matchListMarker(term, false))
      return false;
    return /^:[ \t]+(.+)$/.test(def);
  }

  function matchDetailsOpen(line) {
    const trimmed = line.trim();
    const m = /^<details(\s+open)?\s*>$/i.exec(trimmed);
    if (!m)
      return null;
    return { open: !!m[1] };
  }

  function canInterruptParagraph(lines, idx, ctx) {
    const line = lines[idx];
    if (isBlank(line))
      return true;
    if (matchAtxHeading(line))
      return true;
    if (matchFenceOpen(line))
      return true;
    if (isThematicBreak(line))
      return true;
    if (matchBlockquote(line) !== null)
      return true;
    if (ctx.features.tables && matchTableStart(lines, idx))
      return true;
    if (ctx.features.math && /^\$\$[ \t]*$/.test(line.trim()))
      return true;
    if (ctx.features.safeHtml && matchDetailsOpen(line))
      return true;
    const list = matchListMarker(line, false);
    if (list && (!list.ordered || list.start === 1) && list.rest !== '')
      return true;
    return false;
  }

  // -----------------------------------------------------------------------
  // Block parser
  // -----------------------------------------------------------------------
  function parseBlocks(lines, ctx) {
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (isBlank(line)) {
        ++i;
        continue;
      }

      // 1. Indented code block (4+ spaces or tab at block start)
      if (countIndent(line) >= 4) {
        const codeLines = [];
        while (i < lines.length && (countIndent(lines[i]) >= 4 || isBlank(lines[i]))) {
          codeLines.push(isBlank(lines[i]) ? '' : stripIndent(lines[i], 4));
          ++i;
        }
        while (codeLines.length > 0 && codeLines[codeLines.length - 1] === '')
          codeLines.pop();
        blocks.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        continue;
      }

      // 2. Fenced code block (``` or ~~~)
      const fence = matchFenceOpen(line);
      if (fence) {
        ++i;
        const codeLines = [];
        while (i < lines.length && !isFenceClose(lines[i], fence)) {
          codeLines.push(stripIndent(lines[i], fence.indent));
          ++i;
        }
        if (i < lines.length)
          ++i;
        const rawInfo = unescapeBackslashes(fence.info);
        const langMatch = /^([^\s]+)/.exec(rawInfo);
        const lang = langMatch ? langMatch[1] : '';
        const safeLang = lang.replace(/[^a-zA-Z0-9_+#.\-]/g, '');
        const codeText = codeLines.join('\n');
        if (safeLang.toLowerCase() === 'mermaid' && ctx.mermaidRenderer && typeof ctx.mermaidRenderer.renderMermaidToSvg === 'function') {
          const rendered = ctx.mermaidRenderer.renderMermaidToSvg(codeText);
          blocks.push('<div class="mermaid-diagram">' + rendered + '</div>');
          continue;
        }
        if (ctx.features.mathFence && (safeLang.toLowerCase() === 'math' || safeLang.toLowerCase() === 'asciimath')) {
          blocks.push('<div class="md-math-block" data-latex="' + escapeHtml(codeText.trim()) + '">' + formatMathExpression(codeText) + '</div>');
          continue;
        }
        const classAttr = safeLang ? ' class="language-' + escapeHtml(safeLang) + '"' : '';
        blocks.push('<pre><code' + classAttr + '>' + highlightCode(codeText, safeLang) + '</code></pre>');
        continue;
      }

      // 2a. Table of Contents marker ({{TOC}} or [TOC])
      if (ctx.features.tocStyle && matchTocMarker(line, ctx.features.tocStyle)) {
        ctx.hasToc = true;
        blocks.push('<!--SZ_TOC-->');
        ++i;
        continue;
      }

      // 2b. Math block ($$ ... $$ or \[ ... \])
      if (ctx.features.math && countIndent(line) <= 3) {
        const trimmed = line.trim();
        if (ctx.features.mathDollar) {
          const singleMath = /^\$\$(.+?)\$\$$/.exec(trimmed);
          if (singleMath) {
            blocks.push('<div class="md-math-block" data-latex="' + escapeHtml(singleMath[1].trim()) + '">' + formatMathExpression(singleMath[1]) + '</div>');
            ++i;
            continue;
          }
          if (trimmed === '$$') {
            let closeIdx = -1;
            for (let j = i + 1; j < lines.length; ++j) {
              if (lines[j].trim() === '$$') {
                closeIdx = j;
                break;
              }
            }
            if (closeIdx !== -1) {
              const mathBody = lines.slice(i + 1, closeIdx).join('\n');
              blocks.push('<div class="md-math-block" data-latex="' + escapeHtml(mathBody.trim()) + '">' + formatMathExpression(mathBody) + '</div>');
              i = closeIdx + 1;
              continue;
            }
          }
        }
        if (ctx.features.mathLatex) {
          const singleLatex = /^\\\[(.+?)\\\]$/.exec(trimmed);
          if (singleLatex) {
            blocks.push('<div class="md-math-block" data-latex="' + escapeHtml(singleLatex[1].trim()) + '">' + formatMathExpression(singleLatex[1]) + '</div>');
            ++i;
            continue;
          }
          if (trimmed === '\\[') {
            let closeIdx = -1;
            for (let j = i + 1; j < lines.length; ++j) {
              if (lines[j].trim() === '\\]') {
                closeIdx = j;
                break;
              }
            }
            if (closeIdx !== -1) {
              const mathBody = lines.slice(i + 1, closeIdx).join('\n');
              blocks.push('<div class="md-math-block" data-latex="' + escapeHtml(mathBody.trim()) + '">' + formatMathExpression(mathBody) + '</div>');
              i = closeIdx + 1;
              continue;
            }
          }
        }
      }

      // 2c. Safe collapsible <details><summary>...</summary>...</details> block (GFM/Extended/Obsidian)
      if (ctx.features.safeHtml) {
        const detOpen = matchDetailsOpen(line);
        if (detOpen) {
          let closeIdx = -1;
          for (let j = i + 1; j < lines.length; ++j) {
            if (/^<\/details\s*>$/i.test(lines[j].trim())) {
              closeIdx = j;
              break;
            }
          }
          if (closeIdx !== -1) {
            const inner = lines.slice(i + 1, closeIdx);
            let summaryHtml = 'Details';
            let bodyStart = 0;
            while (bodyStart < inner.length && isBlank(inner[bodyStart]))
              ++bodyStart;
            if (bodyStart < inner.length) {
              const sm = /^<summary\s*>([\s\S]*?)<\/summary\s*>$/i.exec(inner[bodyStart].trim());
              if (sm) {
                summaryHtml = parseInline(sm[1].trim(), ctx);
                ++bodyStart;
              }
            }
            const bodyHtml = parseBlocks(inner.slice(bodyStart), ctx).join('\n');
            blocks.push('<details class="md-details"' + (detOpen.open ? ' open' : '') + '><summary>' + summaryHtml + '</summary><div class="md-details-body">' + bodyHtml + '</div></details>');
            i = closeIdx + 1;
            continue;
          }
        }
      }

      // 3. ATX Heading
      const atx = matchAtxHeading(line);
      if (atx) {
        const headingId = ctx.features.tocStyle ? slugifyId(atx.text) : '';
        if (ctx.features.tocStyle)
          ctx.headings.push({ level: atx.level, text: atx.text, id: headingId });
        const idAttr = headingId ? ' id="' + escapeHtml(headingId) + '"' : '';
        blocks.push('<h' + atx.level + idAttr + '>' + parseInline(atx.text, ctx) + '</h' + atx.level + '>');
        ++i;
        continue;
      }

      // 4. Thematic break
      if (isThematicBreak(line)) {
        blocks.push('<hr>');
        ++i;
        continue;
      }

      // 5. Blockquote (including GitHub Alerts & Obsidian Callouts)
      if (matchBlockquote(line) !== null) {
        const quoteLines = [];
        while (i < lines.length) {
          const q = matchBlockquote(lines[i]);
          if (q !== null) {
            quoteLines.push(q);
            ++i;
          } else if (
            !isBlank(lines[i]) &&
            quoteLines.length > 0 &&
            !isBlank(quoteLines[quoteLines.length - 1]) &&
            !canInterruptParagraph(lines, i, ctx) &&
            countIndent(lines[i]) < 4
          ) {
            quoteLines.push(lines[i]);
            ++i;
          } else {
            break;
          }
        }
        const firstLine = (quoteLines[0] || '').trim();
        let calloutMatch = null;
        if (ctx.features.obsidianCallouts) {
          const om = /^\[!([A-Za-z]+)\]([+-])?(?:[ \t]+(.*))?$/.exec(firstLine);
          if (om)
            calloutMatch = { kind: om[1].toLowerCase(), fold: om[2] || '', title: (om[3] || '').trim() };
        } else if (ctx.features.alerts) {
          const gm = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*$/i.exec(firstLine);
          if (gm)
            calloutMatch = { kind: gm[1].toLowerCase(), fold: '', title: '' };
        }
        if (calloutMatch) {
          const meta = ALERT_META[calloutMatch.kind] || {
            icon: '\u2139\uFE0F',
            title: calloutMatch.kind.charAt(0).toUpperCase() + calloutMatch.kind.slice(1),
            cls: 'note'
          };
          const titleHtml = calloutMatch.title ? parseInline(calloutMatch.title, ctx) : escapeHtml(meta.title);
          const bodyHtml = parseBlocks(quoteLines.slice(1), ctx).join('\n');
          if (calloutMatch.fold) {
            const openAttr = calloutMatch.fold === '+' ? ' open' : '';
            blocks.push(
              '<details class="md-callout md-callout-' + meta.cls + '"' + openAttr + '>' +
              '<summary class="md-callout-title"><span class="md-callout-icon">' + meta.icon + '</span>' + titleHtml + '</summary>' +
              '<div class="md-callout-body">' + bodyHtml + '</div></details>'
            );
          } else {
            blocks.push(
              '<div class="md-callout md-callout-' + meta.cls + '">' +
              '<div class="md-callout-title"><span class="md-callout-icon">' + meta.icon + '</span>' + titleHtml + '</div>' +
              '<div class="md-callout-body">' + bodyHtml + '</div></div>'
            );
          }
          continue;
        }
        blocks.push('<blockquote>' + parseBlocks(quoteLines, ctx).join('\n') + '</blockquote>');
        continue;
      }

      // 6. GFM Table
      const tableStart = ctx.features.tables ? matchTableStart(lines, i) : null;
      if (tableStart) {
        i += 2;
        const bodyRows = [];
        while (i < lines.length) {
          const rowLine = lines[i];
          if (isBlank(rowLine) || matchAtxHeading(rowLine) || matchFenceOpen(rowLine) || isThematicBreak(rowLine) || matchBlockquote(rowLine) !== null || matchListMarker(rowLine, false))
            break;
          if (rowLine.indexOf('|') === -1)
            break;
          bodyRows.push(splitTableRow(rowLine));
          ++i;
        }
        let html = '<table><thead><tr>';
        for (let c = 0; c < tableStart.headers.length; ++c) {
          const align = tableStart.aligns[c];
          const styleAttr = align ? ' style="text-align:' + align + '"' : '';
          html += '<th' + styleAttr + '>' + parseInline(tableStart.headers[c], ctx) + '</th>';
        }
        html += '</tr></thead>';
        if (bodyRows.length > 0) {
          html += '<tbody>';
          for (let r = 0; r < bodyRows.length; ++r) {
            html += '<tr>';
            for (let c = 0; c < tableStart.aligns.length; ++c) {
              const align = tableStart.aligns[c];
              const styleAttr = align ? ' style="text-align:' + align + '"' : '';
              const cellText = c < bodyRows[r].length ? bodyRows[r][c] : '';
              html += '<td' + styleAttr + '>' + parseInline(cellText, ctx) + '</td>';
            }
            html += '</tr>';
          }
          html += '</tbody>';
        }
        html += '</table>';
        blocks.push(html);
        continue;
      }

      // 6b. Definition Lists (Extended flavor)
      if (ctx.features.defLists && matchDefListStart(lines, i)) {
        let dlHtml = '<dl class="md-deflist">';
        while (i < lines.length && matchDefListStart(lines, i)) {
          dlHtml += '<dt>' + parseInline(lines[i].trim(), ctx) + '</dt>';
          ++i;
          while (i < lines.length && /^:[ \t]+(.+)$/.test(lines[i])) {
            const dm = /^:[ \t]+(.+)$/.exec(lines[i]);
            dlHtml += '<dd>' + parseInline(dm[1].trim(), ctx) + '</dd>';
            ++i;
          }
          while (i < lines.length && isBlank(lines[i]) && i + 1 < lines.length && matchDefListStart(lines, i + 1))
            ++i;
        }
        dlHtml += '</dl>';
        blocks.push(dlHtml);
        continue;
      }

      // 7. Lists (unordered, ordered, nested, task lists, lazy continuation)
      const firstList = matchListMarker(line, false);
      if (firstList) {
        const listResult = parseList(lines, i, firstList, ctx);
        blocks.push(listResult.html);
        i = listResult.nextIndex;
        continue;
      }

      // 8. Paragraph (or Setext heading)
      const paraLines = [line];
      ++i;
      let setextLevel = 0;
      while (i < lines.length) {
        const nextLine = lines[i];
        const setext = matchSetextUnderline(nextLine);
        if (setext) {
          setextLevel = setext;
          ++i;
          break;
        }
        if (canInterruptParagraph(lines, i, ctx))
          break;
        paraLines.push(nextLine);
        ++i;
      }

      const paraText = paraLines.map((l, idx) => idx === 0 ? l.replace(/^[ \t]+/, '') : l).join('\n').replace(/[ \t]+$/, '');
      if (setextLevel)
        blocks.push('<h' + setextLevel + '>' + parseInline(paraText, ctx) + '</h' + setextLevel + '>');
      else
        blocks.push('<p>' + parseInline(paraText, ctx) + '</p>');
    }

    return blocks;
  }

  function parseList(lines, startIdx, firstMarker, ctx) {
    const items = [];
    let i = startIdx;
    let loose = false;
    let marker = firstMarker;

    while (marker) {
      const itemLines = [marker.rest];
      let hasBlankBetweenBlocks = false;
      let trailingBlank = false;
      let lastLineWasLazyParagraph = marker.rest !== '' && !matchFenceOpen(marker.rest) && !matchAtxHeading(marker.rest) && !isThematicBreak(marker.rest) && matchBlockquote(marker.rest) === null;
      ++i;

      while (i < lines.length) {
        const cur = lines[i];

        if (isBlank(cur)) {
          // Look ahead past consecutive blank lines
          let j = i;
          while (j < lines.length && isBlank(lines[j]))
            ++j;
          if (j >= lines.length) {
            i = j;
            break;
          }
          const nextNonBlank = lines[j];
          const nextIndent = countIndent(nextNonBlank);
          if (nextIndent >= marker.contentIndent) {
            for (let k = i; k < j; ++k)
              itemLines.push('');
            hasBlankBetweenBlocks = true;
            lastLineWasLazyParagraph = false;
            i = j;
            continue;
          }
          const nestedAfterBlank = matchListMarker(nextNonBlank, true);
          if (nestedAfterBlank && nestedAfterBlank.markerIndent > marker.markerIndent) {
            for (let k = i; k < j; ++k)
              itemLines.push('');
            hasBlankBetweenBlocks = true;
            lastLineWasLazyParagraph = false;
            i = j;
            continue;
          }
          const nextSibling = matchListMarker(nextNonBlank, false);
          if (nextSibling && nextSibling.ordered === firstMarker.ordered && nextSibling.delim === firstMarker.delim) {
            trailingBlank = true;
            i = j;
            break;
          }
          i = j;
          break;
        }

        const curIndent = countIndent(cur);

        // Indented continuation belonging to this list item
        if (curIndent >= marker.contentIndent) {
          const stripped = stripIndent(cur, marker.contentIndent);
          itemLines.push(stripped);
          lastLineWasLazyParagraph = !matchFenceOpen(stripped) && !matchAtxHeading(stripped) && !isThematicBreak(stripped) && matchBlockquote(stripped) === null && !matchListMarker(stripped, false);
          ++i;
          continue;
        }

        // Relaxed nested list indented strictly deeper than parent marker (e.g. 2 spaces under "1. ")
        const nestedMarker = matchListMarker(cur, true);
        if (nestedMarker && nestedMarker.markerIndent > marker.markerIndent) {
          itemLines.push(stripIndent(cur, nestedMarker.markerIndent));
          lastLineWasLazyParagraph = false;
          ++i;
          continue;
        }

        // Sibling or different list at top level stops this item
        if (matchListMarker(cur, false))
          break;

        // Block-level constructs stop this item
        if (matchAtxHeading(cur) || matchFenceOpen(cur) || isThematicBreak(cur) || matchBlockquote(cur) !== null || (ctx.features.tables && matchTableStart(lines, i)))
          break;

        // CommonMark lazy continuation line for paragraph inside list item
        if (lastLineWasLazyParagraph) {
          itemLines.push(cur.replace(/^[ \t]+/, ''));
          ++i;
          continue;
        }

        break;
      }

      if (hasBlankBetweenBlocks)
        loose = true;
      items.push(itemLines);

      if (i < lines.length) {
        const nextMarker = matchListMarker(lines[i], false);
        if (nextMarker && nextMarker.ordered === firstMarker.ordered && nextMarker.delim === firstMarker.delim) {
          if (trailingBlank)
            loose = true;
          marker = nextMarker;
          continue;
        }
      }
      marker = null;
    }

    const renderedItems = items.map(itemLines => {
      let taskState = null;
      const linesCopy = itemLines.slice();
      if (ctx.features.taskLists && linesCopy.length > 0) {
        const taskMatch = /^\[([ xX])\](?:[ \t]+(.*)|$)/.exec(linesCopy[0]);
        if (taskMatch) {
          taskState = taskMatch[1].toLowerCase() === 'x';
          linesCopy[0] = taskMatch[2] || '';
        }
      }

      const innerBlocks = parseBlocks(linesCopy, ctx);
      const checkbox = taskState === null
        ? ''
        : '<input type="checkbox"' + (taskState ? ' checked' : '') + ' disabled> ';
      const liOpen = taskState === null ? '<li>' : '<li class="task-list-item">';

      if (!loose) {
        // Tight list: unwrap leading/standalone <p> tags
        const unwrapped = innerBlocks.map(b => {
          const pm = /^<p>([\s\S]*)<\/p>$/.exec(b);
          return pm ? pm[1] : b;
        });
        return liOpen + checkbox + unwrapped.join('') + '</li>';
      }

      if (checkbox) {
        if (innerBlocks.length > 0 && innerBlocks[0].startsWith('<p>'))
          innerBlocks[0] = '<p>' + checkbox + innerBlocks[0].slice(3);
        else
          innerBlocks.unshift('<p>' + checkbox.trim() + '</p>');
      }
      return liOpen + innerBlocks.join('\n') + '</li>';
    });

    const tag = firstMarker.ordered
      ? (firstMarker.start === 1 ? '<ol>' : '<ol start="' + firstMarker.start + '">')
      : '<ul>';
    const closeTag = firstMarker.ordered ? '</ol>' : '</ul>';

    return {
      html: tag + renderedItems.join('') + closeTag,
      nextIndex: i
    };
  }

  // -----------------------------------------------------------------------
  // Inline parser (CommonMark escapes, code spans, autolinks, links/images,
  // flanking-aware emphasis, GFM strikethrough, hard/soft line breaks)
  // -----------------------------------------------------------------------
  function isWhitespaceChar(ch) {
    return !ch || /\s/.test(ch);
  }

  function isPunctChar(ch) {
    if (!ch)
      return false;
    return ASCII_PUNCT_RE.test(ch) || /[\u2000-\u206F\u2E00-\u2E7F]/.test(ch);
  }

  function parseLinkDestinationAndTitle(src, openParenIdx) {
    let i = openParenIdx + 1;
    const len = src.length;

    while (i < len && /[ \t\n]/.test(src[i]))
      ++i;

    let dest = '';
    let hasDest = false;

    if (i < len && src[i] === '<') {
      ++i;
      let d = '';
      while (i < len && src[i] !== '>' && src[i] !== '\n') {
        if (src[i] === '\\' && i + 1 < len && ASCII_PUNCT_RE.test(src[i + 1])) {
          d += src[i + 1];
          i += 2;
        } else if (src[i] === '<') {
          return null;
        } else {
          d += src[i];
          ++i;
        }
      }
      if (i >= len || src[i] !== '>')
        return null;
      ++i;
      dest = d;
      hasDest = true;
    } else {
      let d = '';
      let parens = 0;
      while (i < len) {
        const ch = src[i];
        if (ch === '\\' && i + 1 < len && ASCII_PUNCT_RE.test(src[i + 1])) {
          d += src[i + 1];
          i += 2;
        } else if (ch === '(') {
          ++parens;
          d += ch;
          ++i;
        } else if (ch === ')') {
          if (parens === 0)
            break;
          --parens;
          d += ch;
          ++i;
        } else if (/[ \t\n]/.test(ch)) {
          break;
        } else {
          d += ch;
          ++i;
        }
      }
      if (parens !== 0)
        return null;
      dest = d;
      hasDest = d.length > 0;
    }

    const beforeWs = i;
    while (i < len && /[ \t\n]/.test(src[i]))
      ++i;
    const hadWs = i > beforeWs;

    let title = null;
    if (i < len && src[i] !== ')') {
      if (hasDest && !hadWs)
        return null;
      const openQuote = src[i];
      let closeQuote = null;
      if (openQuote === '"' || openQuote === "'")
        closeQuote = openQuote;
      else if (openQuote === '(')
        closeQuote = ')';
      else
        return null;

      ++i;
      let t = '';
      while (i < len && src[i] !== closeQuote) {
        if (src[i] === '\\' && i + 1 < len && ASCII_PUNCT_RE.test(src[i + 1])) {
          t += src[i + 1];
          i += 2;
        } else if (openQuote === '(' && src[i] === '(') {
          return null;
        } else {
          t += src[i];
          ++i;
        }
      }
      if (i >= len || src[i] !== closeQuote)
        return null;
      ++i;
      title = t;

      while (i < len && /[ \t\n]/.test(src[i]))
        ++i;
    }

    if (i >= len || src[i] !== ')')
      return null;

    return { dest, title, endIndex: i + 1 };
  }

  function findClosingBracket(src, openIdx) {
    let depth = 1;
    let i = openIdx + 1;
    const len = src.length;
    while (i < len) {
      const ch = src[i];
      if (ch === '\\' && i + 1 < len) {
        i += 2;
        continue;
      }
      if (ch === '`') {
        let ticks = 1;
        while (i + ticks < len && src[i + ticks] === '`')
          ++ticks;
        let j = i + ticks;
        let found = -1;
        while (j < len) {
          if (src[j] === '`') {
            let closeTicks = 1;
            while (j + closeTicks < len && src[j + closeTicks] === '`')
              ++closeTicks;
            if (closeTicks === ticks) {
              found = j + closeTicks;
              break;
            }
            j += closeTicks;
          } else {
            ++j;
          }
        }
        i = found !== -1 ? found : i + ticks;
        continue;
      }
      if (ch === '[') {
        ++depth;
      } else if (ch === ']') {
        --depth;
        if (depth === 0)
          return i;
      }
      ++i;
    }
    return -1;
  }

  function stripToPlainText(md) {
    return unescapeBackslashes(md).replace(/[`*_~]/g, '');
  }

  function parseInline(src, ctx) {
    if (!src)
      return '';
    const features = ctx ? ctx.features : FLAVOR_PRESETS.gfm;

    // Nodes: { type: 'html', value } | { type: 'delim', ch, count, origCount, canOpen, canClose }
    const nodes = [];
    const len = src.length;
    let i = 0;

    while (i < len) {
      const ch = src[i];

      // 1. LaTeX inline math \(...\) & Backslash escape or backslash hard break
      if (ch === '\\') {
        if (features.mathLatex && i + 1 < len && src[i + 1] === '(') {
          const closeLatex = src.indexOf('\\)', i + 2);
          if (closeLatex !== -1 && src.slice(i + 2, closeLatex).indexOf('\n') === -1) {
            const expr = src.slice(i + 2, closeLatex);
            nodes.push({
              type: 'html',
              value: '<span class="md-math-inline" data-latex="' + escapeHtml(expr) + '">' + formatMathExpression(expr) + '</span>'
            });
            i = closeLatex + 2;
            continue;
          }
        }
        if (i + 1 < len && src[i + 1] === '\n') {
          nodes.push({ type: 'html', value: '<br>\n' });
          i += 2;
          while (i < len && (src[i] === ' ' || src[i] === '\t'))
            ++i;
          continue;
        }
        if (i + 1 < len && ASCII_PUNCT_RE.test(src[i + 1])) {
          nodes.push({ type: 'html', value: escapeHtml(src[i + 1]) });
          i += 2;
          continue;
        }
        nodes.push({ type: 'html', value: '\\' });
        ++i;
        continue;
      }

      // 2. Line break (hard break on 2+ trailing spaces, soft break otherwise)
      if (ch === '\n') {
        let trailingSpaces = 0;
        let back = nodes.length - 1;
        if (back >= 0 && nodes[back].type === 'html') {
          const m = /( +)$/.exec(nodes[back].value);
          if (m) {
            trailingSpaces = m[1].length;
            nodes[back].value = nodes[back].value.slice(0, -trailingSpaces);
          }
        }
        nodes.push({ type: 'html', value: trailingSpaces >= 2 ? '<br>\n' : '\n' });
        ++i;
        while (i < len && (src[i] === ' ' || src[i] === '\t'))
          ++i;
        continue;
      }

      // 3. Code span
      if (ch === '`') {
        let ticks = 1;
        while (i + ticks < len && src[i + ticks] === '`')
          ++ticks;
        let j = i + ticks;
        let closePos = -1;
        while (j < len) {
          if (src[j] === '`') {
            let closeTicks = 1;
            while (j + closeTicks < len && src[j + closeTicks] === '`')
              ++closeTicks;
            if (closeTicks === ticks) {
              closePos = j;
              break;
            }
            j += closeTicks;
          } else {
            ++j;
          }
        }
        if (closePos !== -1) {
          let content = src.slice(i + ticks, closePos).replace(/\n/g, ' ');
          if (content.length >= 2 && content[0] === ' ' && content[content.length - 1] === ' ' && /[^ ]/.test(content))
            content = content.slice(1, -1);
          if (features.mathMarkua && ticks === 1 && closePos + 1 < len && src[closePos + 1] === '$') {
            nodes.push({
              type: 'html',
              value: '<span class="md-math-inline" data-latex="' + escapeHtml(content) + '">' + formatMathExpression(content) + '</span>'
            });
            i = closePos + 2;
            continue;
          }
          nodes.push({ type: 'html', value: '<code>' + escapeHtml(content) + '</code>' });
          i = closePos + ticks;
          continue;
        }
        nodes.push({ type: 'html', value: '`'.repeat(ticks) });
        i += ticks;
        continue;
      }

      // 3b. Inline math ($...$)
      if (features.mathDollar && ch === '$' && src[i + 1] !== '$' && i + 1 < len && !/\s/.test(src[i + 1])) {
        let closePos = -1;
        for (let j = i + 1; j < len; ++j) {
          if (src[j] === '\\' && j + 1 < len) {
            ++j;
            continue;
          }
          if (src[j] === '\n')
            break;
          if (src[j] === '$') {
            if (!/\s/.test(src[j - 1]) && (j + 1 >= len || !/\d/.test(src[j + 1])))
              closePos = j;
            break;
          }
        }
        if (closePos !== -1) {
          const expr = src.slice(i + 1, closePos);
          nodes.push({
            type: 'html',
            value: '<span class="md-math-inline" data-latex="' + escapeHtml(expr) + '">' + formatMathExpression(expr) + '</span>'
          });
          i = closePos + 1;
          continue;
        }
      }

      // 4. Autolinks (<http://...>, <https://...>, <mailto:...>, <user@domain.tld>) & safe <kbd>
      if (ch === '<') {
        if (features.safeHtml && /^<kbd>/i.test(src.slice(i, i + 5))) {
          const closeKbd = src.toLowerCase().indexOf('</kbd>', i + 5);
          if (closeKbd !== -1) {
            const innerKbd = src.slice(i + 5, closeKbd);
            if (innerKbd.indexOf('<') === -1 && innerKbd.indexOf('\n') === -1) {
              nodes.push({ type: 'html', value: '<kbd>' + escapeHtml(innerKbd) + '</kbd>' });
              i = closeKbd + 6;
              continue;
            }
          }
        }
        const closeIdx = src.indexOf('>', i + 1);
        if (closeIdx !== -1) {
          const inside = src.slice(i + 1, closeIdx);
          if (!/[\s<>]/.test(inside)) {
            if (/^https?:\/\/[^\s<>]+$/i.test(inside)) {
              const href = safeUrl(inside, false);
              nodes.push({
                type: 'html',
                value: '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(inside) + '</a>'
              });
              i = closeIdx + 1;
              continue;
            }
            if (/^mailto:[^\s<>]+$/i.test(inside)) {
              const href = safeUrl(inside, false);
              const label = inside.slice(7);
              nodes.push({
                type: 'html',
                value: '<a href="' + escapeHtml(href) + '">' + escapeHtml(label) + '</a>'
              });
              i = closeIdx + 1;
              continue;
            }
            if (/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(inside)) {
              nodes.push({
                type: 'html',
                value: '<a href="mailto:' + escapeHtml(inside) + '">' + escapeHtml(inside) + '</a>'
              });
              i = closeIdx + 1;
              continue;
            }
          }
        }
        nodes.push({ type: 'html', value: '&lt;' });
        ++i;
        continue;
      }

      // 4b. Obsidian Embed: ![[Target]] or ![[Target|Alias]]
      if (features.wikilinks && ch === '!' && src[i + 1] === '[' && src[i + 2] === '[') {
        const closeWiki = src.indexOf(']]', i + 3);
        if (closeWiki !== -1 && src.slice(i + 3, closeWiki).indexOf('\n') === -1) {
          const inside = src.slice(i + 3, closeWiki).trim();
          const pipeIdx = inside.indexOf('|');
          const target = (pipeIdx !== -1 ? inside.slice(0, pipeIdx) : inside).trim();
          const alias = (pipeIdx !== -1 ? inside.slice(pipeIdx + 1) : target).trim();
          if (target) {
            nodes.push({
              type: 'html',
              value: '<span class="wiki-embed" data-embed="' + escapeHtml(target) + '">\uD83D\uDCCE ' + escapeHtml(alias) + '</span>'
            });
            i = closeWiki + 2;
            continue;
          }
        }
      }

      // 5. Image: ![alt](dest "title")
      if (ch === '!' && i + 1 < len && src[i + 1] === '[') {
        const closeBracket = findClosingBracket(src, i + 1);
        if (closeBracket !== -1 && closeBracket + 1 < len && src[closeBracket + 1] === '(') {
          const parsed = parseLinkDestinationAndTitle(src, closeBracket + 1);
          if (parsed) {
            const altRaw = src.slice(i + 2, closeBracket);
            const alt = stripToPlainText(altRaw);
            const href = safeUrl(parsed.dest, true);
            const titleAttr = parsed.title !== null ? ' title="' + escapeHtml(parsed.title) + '"' : '';
            nodes.push({
              type: 'html',
              value: '<img src="' + escapeHtml(href) + '" alt="' + escapeHtml(alt) + '"' + titleAttr + '>'
            });
            i = parsed.endIndex;
            continue;
          }
        }
        nodes.push({ type: 'html', value: '!' });
        ++i;
        continue;
      }

      // 5b. Obsidian Wikilink: [[Page]] or [[Page|Alias]]
      if (features.wikilinks && ch === '[' && src[i + 1] === '[') {
        const closeWiki = src.indexOf(']]', i + 2);
        if (closeWiki !== -1 && src.slice(i + 2, closeWiki).indexOf('\n') === -1) {
          const inside = src.slice(i + 2, closeWiki).trim();
          const pipeIdx = inside.indexOf('|');
          const target = (pipeIdx !== -1 ? inside.slice(0, pipeIdx) : inside).trim();
          const alias = (pipeIdx !== -1 ? inside.slice(pipeIdx + 1) : target).trim();
          if (target) {
            nodes.push({
              type: 'html',
              value: '<a class="wikilink" href="#wiki-' + escapeHtml(slugifyId(target)) + '" data-wikilink="' + escapeHtml(target) + '">' + escapeHtml(alias) + '</a>'
            });
            i = closeWiki + 2;
            continue;
          }
        }
      }

      // 5c. Footnote reference: [^id]
      if (features.footnotes && ctx && ctx.footnotes && ch === '[' && src[i + 1] === '^') {
        const closeFn = src.indexOf(']', i + 2);
        if (closeFn !== -1) {
          const fnId = src.slice(i + 2, closeFn);
          if (fnId && !/\s/.test(fnId) && ctx.footnotes.has(fnId)) {
            let num = ctx.footnoteNumbers.get(fnId);
            if (!num) {
              num = ctx.usedFootnotes.length + 1;
              ctx.footnoteNumbers.set(fnId, num);
              ctx.usedFootnotes.push(fnId);
            }
            const safeId = slugifyId(fnId);
            nodes.push({
              type: 'html',
              value: '<sup class="footnote-ref"><a href="#fn-' + escapeHtml(safeId) + '" id="fnref-' + escapeHtml(safeId) + '">[' + num + ']</a></sup>'
            });
            i = closeFn + 1;
            continue;
          }
        }
      }

      // 6. Link: [text](dest "title")
      if (ch === '[') {
        const closeBracket = findClosingBracket(src, i);
        if (closeBracket !== -1 && closeBracket + 1 < len && src[closeBracket + 1] === '(') {
          const parsed = parseLinkDestinationAndTitle(src, closeBracket + 1);
          if (parsed) {
            const labelRaw = src.slice(i + 1, closeBracket);
            const href = safeUrl(parsed.dest, false);
            const titleAttr = parsed.title !== null ? ' title="' + escapeHtml(parsed.title) + '"' : '';
            nodes.push({
              type: 'html',
              value: '<a href="' + escapeHtml(href) + '"' + titleAttr + ' target="_blank" rel="noopener noreferrer">' + parseInline(labelRaw, ctx) + '</a>'
            });
            i = parsed.endIndex;
            continue;
          }
        }
        nodes.push({ type: 'html', value: '[' });
        ++i;
        continue;
      }

      // 6a. CriticMarkup ({--del--}, {++ins++}, {==mark==}) & GitLab inline diff ({-del-}, {+ins+})
      if (ch === '{' && (features.criticDel || features.criticIns || features.criticMark || features.gitlabDiff)) {
        if (features.criticDel && src.startsWith('{--', i)) {
          const endIdx = src.indexOf('--}', i + 3);
          if (endIdx !== -1 && endIdx > i + 3) {
            nodes.push({ type: 'html', value: '<del class="md-critic-del">' + parseInline(src.slice(i + 3, endIdx), ctx) + '</del>' });
            i = endIdx + 3;
            continue;
          }
        }
        if (features.criticIns && src.startsWith('{++', i)) {
          const endIdx = src.indexOf('++}', i + 3);
          if (endIdx !== -1 && endIdx > i + 3) {
            nodes.push({ type: 'html', value: '<ins class="md-critic-ins">' + parseInline(src.slice(i + 3, endIdx), ctx) + '</ins>' });
            i = endIdx + 3;
            continue;
          }
        }
        if (features.criticMark && src.startsWith('{==', i)) {
          const endIdx = src.indexOf('==}', i + 3);
          if (endIdx !== -1 && endIdx > i + 3) {
            nodes.push({ type: 'html', value: '<mark class="md-critic-mark">' + parseInline(src.slice(i + 3, endIdx), ctx) + '</mark>' });
            i = endIdx + 3;
            continue;
          }
        }
        if (features.gitlabDiff && src.startsWith('{-', i) && !src.startsWith('{--', i)) {
          const endIdx = src.indexOf('-}', i + 2);
          if (endIdx !== -1 && endIdx > i + 2) {
            nodes.push({ type: 'html', value: '<del class="md-gitlab-del">' + parseInline(src.slice(i + 2, endIdx).trim(), ctx) + '</del>' });
            i = endIdx + 2;
            continue;
          }
        }
        if (features.gitlabDiff && src.startsWith('{+', i) && !src.startsWith('{++', i)) {
          const endIdx = src.indexOf('+}', i + 2);
          if (endIdx !== -1 && endIdx > i + 2) {
            nodes.push({ type: 'html', value: '<ins class="md-gitlab-ins">' + parseInline(src.slice(i + 2, endIdx).trim(), ctx) + '</ins>' });
            i = endIdx + 2;
            continue;
          }
        }
        nodes.push({ type: 'html', value: '{' });
        ++i;
        continue;
      }

      // 6a2. Remarkable insertion ++text++
      if (features.plusIns && ch === '+' && src[i + 1] === '+') {
        const endIdx = src.indexOf('++', i + 2);
        if (endIdx !== -1 && endIdx > i + 2 && src.slice(i + 2, endIdx).indexOf('\n') === -1) {
          nodes.push({ type: 'html', value: '<ins>' + parseInline(src.slice(i + 2, endIdx), ctx) + '</ins>' });
          i = endIdx + 2;
          continue;
        }
        nodes.push({ type: 'html', value: '++' });
        i += 2;
        continue;
      }

      // 6b. Highlight ==mark==
      if (features.highlight && ch === '=' && src[i + 1] === '=') {
        const closeMark = src.indexOf('==', i + 2);
        if (closeMark !== -1 && closeMark > i + 2 && src.slice(i + 2, closeMark).indexOf('\n') === -1) {
          const inner = src.slice(i + 2, closeMark);
          nodes.push({ type: 'html', value: '<mark>' + parseInline(inner, ctx) + '</mark>' });
          i = closeMark + 2;
          continue;
        }
        nodes.push({ type: 'html', value: '==' });
        i += 2;
        continue;
      }

      // 6c. Superscript ^text^ or Redcarpet ^(text)
      if ((features.supStyle || features.supSub) && ch === '^' && i + 1 < len) {
        if (features.supStyle === 'paren' && src[i + 1] === '(') {
          const closeParen = src.indexOf(')', i + 2);
          if (closeParen !== -1 && closeParen > i + 2 && src.slice(i + 2, closeParen).indexOf('\n') === -1) {
            nodes.push({ type: 'html', value: '<sup>' + escapeHtml(src.slice(i + 2, closeParen)) + '</sup>' });
            i = closeParen + 1;
            continue;
          }
        } else if (features.supStyle !== 'paren' && !/\s/.test(src[i + 1])) {
          const closeSup = src.indexOf('^', i + 1);
          if (closeSup !== -1 && closeSup > i + 1) {
            const inner = src.slice(i + 1, closeSup);
            if (!/[\s\n]/.test(inner)) {
              nodes.push({ type: 'html', value: '<sup>' + escapeHtml(inner) + '</sup>' });
              i = closeSup + 1;
              continue;
            }
          }
        }
        nodes.push({ type: 'html', value: '^' });
        ++i;
        continue;
      }

      // 6d. Obsidian inline #tag
      if (features.tags && ch === '#' && (i === 0 || /[\s(]/.test(src[i - 1]))) {
        const tm = /^#([A-Za-z][A-Za-z0-9_\/-]*)/.exec(src.slice(i));
        if (tm) {
          nodes.push({ type: 'html', value: '<span class="md-tag">#' + escapeHtml(tm[1]) + '</span>' });
          i += tm[0].length;
          continue;
        }
      }

      // 7. Delimiters: *, _, ~~, ~sub~
      if (ch === '*' || ch === '_') {
        let run = 1;
        while (i + run < len && src[i + run] === ch)
          ++run;
        const before = i > 0 ? src[i - 1] : '';
        const after = i + run < len ? src[i + run] : '';
        const beforeWs = isWhitespaceChar(before);
        const afterWs = isWhitespaceChar(after);
        const beforePunct = isPunctChar(before);
        const afterPunct = isPunctChar(after);
        const leftFlanking = !afterWs && (!afterPunct || beforeWs || beforePunct);
        const rightFlanking = !beforeWs && (!beforePunct || afterWs || afterPunct);
        const canOpen = leftFlanking && (ch === '*' || !rightFlanking || beforePunct);
        const canClose = rightFlanking && (ch === '*' || !leftFlanking || afterPunct);

        if (canOpen || canClose) {
          nodes.push({ type: 'delim', ch, count: run, origCount: run, canOpen, canClose });
        } else {
          nodes.push({ type: 'html', value: ch.repeat(run) });
        }
        i += run;
        continue;
      }

      if (ch === '~') {
        if (features.strikethrough && i + 1 < len && src[i + 1] === '~') {
          let run = 2;
          while (i + run < len && src[i + run] === '~')
            ++run;
          if (run === 2) {
            const before = i > 0 ? src[i - 1] : '';
            const after = i + run < len ? src[i + run] : '';
            const beforeWs = isWhitespaceChar(before);
            const afterWs = isWhitespaceChar(after);
            const beforePunct = isPunctChar(before);
            const afterPunct = isPunctChar(after);
            const leftFlanking = !afterWs && (!afterPunct || beforeWs || beforePunct);
            const rightFlanking = !beforeWs && (!beforePunct || afterWs || afterPunct);
            if (leftFlanking || rightFlanking) {
              nodes.push({ type: 'delim', ch: '~', count: 2, origCount: 2, canOpen: leftFlanking, canClose: rightFlanking });
              i += 2;
              continue;
            }
          }
          nodes.push({ type: 'html', value: '~'.repeat(run) });
          i += run;
          continue;
        }
        if ((features.subscript || features.supSub) && i + 1 < len && src[i + 1] !== '~' && !/\s/.test(src[i + 1])) {
          const closeSub = src.indexOf('~', i + 1);
          if (closeSub !== -1 && closeSub > i + 1 && src[closeSub + 1] !== '~') {
            const inner = src.slice(i + 1, closeSub);
            if (!/[\s\n]/.test(inner)) {
              nodes.push({ type: 'html', value: '<sub>' + escapeHtml(inner) + '</sub>' });
              i = closeSub + 1;
              continue;
            }
          }
        }
        nodes.push({ type: 'html', value: '~' });
        ++i;
        continue;
      }

      // 8. Plain text chunk
      let j = i + 1;
      const hasBraceOps = features.criticDel || features.criticIns || features.criticMark || features.gitlabDiff;
      while (j < len) {
        const c = src[j];
        if (
          c === '\\' || c === '\n' || c === '`' || c === '<' || c === '!' ||
          c === '[' || c === '*' || c === '_' || c === '~' ||
          (features.mathDollar && c === '$') ||
          (features.highlight && c === '=') ||
          ((features.supStyle || features.supSub) && c === '^') ||
          (features.tags && c === '#') ||
          (hasBraceOps && c === '{') ||
          (features.plusIns && c === '+')
        )
          break;
        ++j;
      }
      let rawChunk = src.slice(i, j);
      if (features.smartTypo)
        rawChunk = applySmartTypography(rawChunk);
      let chunk = escapeHtml(rawChunk);
      if (features.abbreviations && ctx && ctx.abbreviations && ctx.abbreviations.length > 0)
        chunk = applyAbbreviationsHtml(chunk, ctx.abbreviations);
      if (nodes.length > 0 && nodes[nodes.length - 1].type === 'html')
        nodes[nodes.length - 1].value += chunk;
      else
        nodes.push({ type: 'html', value: chunk });
      i = j;
    }

    // Resolve delimiter stack (CommonMark emphasis + GFM ~~strikethrough~~)
    let closerIdx = 0;
    while (closerIdx < nodes.length) {
      const closer = nodes[closerIdx];
      if (closer.type !== 'delim' || !closer.canClose || closer.count === 0) {
        ++closerIdx;
        continue;
      }

      let openerIdx = -1;
      for (let j = closerIdx - 1; j >= 0; --j) {
        const cand = nodes[j];
        if (cand.type !== 'delim' || !cand.canOpen || cand.count === 0 || cand.ch !== closer.ch)
          continue;
        if (cand.ch === '~') {
          openerIdx = j;
          break;
        }
        // CommonMark rule of 3 for intraword emphasis delimiters
        if ((cand.canClose || closer.canOpen) && closer.origCount % 3 !== 0 && (cand.origCount + closer.origCount) % 3 === 0)
          continue;
        openerIdx = j;
        break;
      }

      if (openerIdx === -1) {
        ++closerIdx;
        continue;
      }

      const opener = nodes[openerIdx];
      const useCount = opener.ch === '~' ? 2 : (opener.count >= 2 && closer.count >= 2 ? 2 : 1);
      const openTag = opener.ch === '~' ? '<del>' : (useCount === 2 ? '<strong>' : '<em>');
      const closeTag = opener.ch === '~' ? '</del>' : (useCount === 2 ? '</strong>' : '</em>');

      opener.count -= useCount;
      closer.count -= useCount;

      // Any delimiters strictly between opener and closer can no longer open/close across this span
      for (let k = openerIdx + 1; k < closerIdx; ++k) {
        if (nodes[k].type === 'delim' && nodes[k].count > 0)
          nodes[k] = { type: 'html', value: nodes[k].ch.repeat(nodes[k].count) };
      }

      nodes.splice(closerIdx, 0, { type: 'html', value: closeTag });
      nodes.splice(openerIdx + 1, 0, { type: 'html', value: openTag });
      closerIdx += 2;

      if (closer.count === 0)
        ++closerIdx;
    }

    let out = '';
    for (let k = 0; k < nodes.length; ++k) {
      const n = nodes[k];
      if (n.type === 'html')
        out += n.value;
      else if (n.count > 0)
        out += n.ch.repeat(n.count);
    }
    return out;
  }

  function markdownToHtml(md, options) {
    if (!md)
      return '';
    const opts = typeof options === 'string' ? { flavor: options } : (options || {});
    const features = getFlavorFeatures(opts.flavor);
    const normalized = String(md).replace(/\r\n?/g, '\n');
    let lines = normalized.split('\n');
    const prefixBlocks = [];

    if (features.frontMatter) {
      const fm = parseFrontMatter(lines);
      if (fm) {
        prefixBlocks.push(fm.html);
        lines = lines.slice(fm.nextIndex);
      }
    }

    let footnotes = null;
    if (features.footnotes) {
      const extracted = extractFootnotes(lines);
      lines = extracted.lines;
      footnotes = extracted.defs;
    }

    let abbreviations = null;
    if (features.abbreviations) {
      const extractedAbbr = extractAbbreviations(lines);
      lines = extractedAbbr.lines;
      abbreviations = extractedAbbr.defs;
    }

    const mermaidRenderer = opts.mermaidRenderer || (global && global.SZ && global.SZ.MermaidRenderer) || null;
    const ctx = {
      features,
      footnotes,
      abbreviations,
      footnoteNumbers: new Map(),
      usedFootnotes: [],
      headings: [],
      hasToc: false,
      mermaidRenderer
    };

    const blocks = prefixBlocks.concat(parseBlocks(lines, ctx));

    if (features.footnotes && ctx.usedFootnotes.length > 0) {
      let fnHtml = '<section class="footnotes"><hr><ol>';
      for (let idx = 0; idx < ctx.usedFootnotes.length; ++idx) {
        const id = ctx.usedFootnotes[idx];
        const safeId = slugifyId(id);
        const body = footnotes.get(id) || '';
        fnHtml += '<li id="fn-' + escapeHtml(safeId) + '">' + parseInline(body, ctx) +
          ' <a class="footnote-backref" href="#fnref-' + escapeHtml(safeId) + '">\u21A9</a></li>';
      }
      fnHtml += '</ol></section>';
      blocks.push(fnHtml);
    }

    let outHtml = blocks.join('\n');
    if (ctx.hasToc) {
      let tocHtml = '<nav class="md-toc"><div class="md-toc-title">Table of Contents</div><ul>';
      for (let hi = 0; hi < ctx.headings.length; ++hi) {
        const h = ctx.headings[hi];
        tocHtml += '<li class="md-toc-l' + h.level + '"><a href="#' + escapeHtml(h.id) + '">' + escapeHtml(stripToPlainText(h.text)) + '</a></li>';
      }
      tocHtml += '</ul></nav>';
      outHtml = outHtml.replace(/<!--SZ_TOC-->/g, tocHtml);
    }

    return outHtml;
  }

  const api = {
    markdownToHtml,
    safeUrl,
    highlightCode,
    FLAVORS: FLAVOR_PRESETS,
    FLAVOR_LIST,
    getFlavorFeatures
  };

  if (typeof global !== 'undefined') {
    global.SZ = global.SZ || {};
    global.SZ.MarkdownParser = api;
  }
  if (typeof module !== 'undefined' && module.exports)
    module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
