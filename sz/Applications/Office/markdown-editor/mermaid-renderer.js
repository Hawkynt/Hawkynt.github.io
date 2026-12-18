;(function(global) {
  'use strict';

  const PALETTE = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
    '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1'
  ];

  const PALETTE_SOFT = [
    '#dbeafe', '#d1fae5', '#fef3c7', '#fee2e2', '#ede9fe',
    '#cffafe', '#fce7f3', '#ecfccb', '#ffedd5', '#e0e7ff'
  ];

  const SUPPORTED_TYPES = [
    'flowchart', 'swimlane', 'agentflow', 'sequence', 'zenuml', 'class', 'state', 'er', 'usecase', 'requirement',
    'c4', 'architecture', 'block', 'packet', 'eventmodeling', 'gitGraph',
    'gantt', 'kanban', 'timeline', 'journey', 'mindmap', 'treeView', 'ishikawa',
    'pie', 'xychart', 'radar', 'sankey', 'treemap', 'quadrant', 'venn', 'wardley', 'cynefin',
    'railroad', 'railroad-ebnf', 'railroad-abnf', 'railroad-peg', 'json', 'yaml'
  ];

  const THEMES = {
    default: { bg: '#f8fafc', border: '#cbd5e1', arrow: '#475569', text: '#0f172a', muted: '#64748b' },
    dark: { bg: '#0f172a', border: '#334155', arrow: '#94a3b8', text: '#f1f5f9', muted: '#94a3b8' },
    forest: { bg: '#f0fdf4', border: '#86efac', arrow: '#166534', text: '#14532d', muted: '#4d7c0f' },
    neutral: { bg: '#fafafa', border: '#d4d4d8', arrow: '#52525b', text: '#18181b', muted: '#71717a' },
    base: { bg: '#fffbeb', border: '#fcd34d', arrow: '#92400e', text: '#451a03', muted: '#92400e' }
  };

  let activeThemeName = 'default';
  let activeFrontmatterTitle = '';

  function detectTheme(src) {
    const m = /%%\{\s*init\s*:\s*\{[\s\S]*?['"]?theme['"]?\s*:\s*['"]([a-zA-Z]+)['"]/i.exec(String(src || ''));
    if (m && THEMES[m[1].toLowerCase()])
      return m[1].toLowerCase();
    return 'default';
  }

  function safeCssColor(val) {
    const v = String(val || '').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(v) || /^[a-zA-Z]{3,20}$/.test(v) || /^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[0-9.]+)?\s*\)$/.test(v))
      return v;
    return '';
  }

  function parseCssPairs(str) {
    const out = {};
    const parts = String(str || '').split(',');
    for (let i = 0; i < parts.length; ++i) {
      const colon = parts[i].indexOf(':');
      if (colon === -1) continue;
      const k = parts[i].slice(0, colon).trim().toLowerCase();
      const v = parts[i].slice(colon + 1).trim();
      if (k === 'fill' || k === 'stroke' || k === 'color') {
        const c = safeCssColor(v);
        if (c) out[k] = c;
      } else if (k === 'stroke-width') {
        const n = parseFloat(v);
        if (!isNaN(n) && n > 0 && n <= 10) out.strokeWidth = n;
      }
    }
    return out;
  }

  function parseNodeStyles(lines) {
    const classDefs = new Map();
    const styles = new Map();
    for (let i = 0; i < lines.length; ++i) {
      const line = lines[i].replace(/;$/, '').trim();
      let m;
      if ((m = /^classDef\s+([A-Za-z0-9_-]+)\s+(.+)$/i.exec(line))) {
        classDefs.set(m[1], parseCssPairs(m[2]));
      } else if ((m = /^style\s+([A-Za-z0-9_.-]+)\s+(.+)$/i.exec(line))) {
        const prev = styles.get(m[1]) || {};
        styles.set(m[1], Object.assign({}, prev, parseCssPairs(m[2])));
      } else if ((m = /^class\s+([A-Za-z0-9_,.\s-]+)\s+([A-Za-z0-9_-]+)$/i.exec(line))) {
        const def = classDefs.get(m[2]);
        if (def) {
          const ids = m[1].split(',').map(s => s.trim()).filter(Boolean);
          for (const id of ids)
            styles.set(id, Object.assign({}, def, styles.get(id) || {}));
        }
      }
    }
    return { classDefs, styles };
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function trimText(str, maxLen) {
    const s = String(str || '').trim();
    if (s.length <= maxLen)
      return s;
    return s.slice(0, Math.max(1, maxLen - 1)) + '\u2026';
  }

  function stripMermaidFrontmatter(src) {
    const normalized = String(src || '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    let start = 0;
    while (start < lines.length && (!lines[start].trim() || /^[ \t]*%%/.test(lines[start])))
      ++start;
    let title = '';
    let bitsPerRow = 32;
    let showBits = true;
    if (start < lines.length && /^---[ \t]*$/.test(lines[start])) {
      let closeIdx = -1;
      for (let i = start + 1; i < lines.length; ++i) {
        if (/^---[ \t]*$/.test(lines[i])) {
          closeIdx = i;
          break;
        }
        const tm = /^[ \t]*title[ \t]*:[ \t]*(.+)$/i.exec(lines[i]);
        if (tm)
          title = tm[1].trim().replace(/^["']|["']$/g, '');
        const bm = /^[ \t]*bitsPerRow[ \t]*:[ \t]*(\d+)/i.exec(lines[i]);
        if (bm) {
          const n = parseInt(bm[1], 10);
          if (n >= 4 && n <= 64)
            bitsPerRow = n;
        }
        const sm = /^[ \t]*showBits[ \t]*:[ \t]*(true|false)/i.exec(lines[i]);
        if (sm)
          showBits = sm[1].toLowerCase() !== 'false';
      }
      if (closeIdx !== -1)
        return { body: lines.slice(closeIdx + 1).join('\n'), title, bitsPerRow, showBits };
    }
    return { body: normalized, title, bitsPerRow, showBits };
  }

  function cleanLines(src) {
    const stripped = stripMermaidFrontmatter(src).body;
    const raw = stripped.split('\n');
    const out = [];
    for (let i = 0; i < raw.length; ++i) {
      const line = raw[i];
      if (/^[ \t]*%%/.test(line))
        continue;
      out.push(line);
    }
    return out;
  }

  function detectDiagramType(src) {
    const lines = cleanLines(src);
    let first = '';
    for (let i = 0; i < lines.length; ++i) {
      const t = lines[i].trim();
      if (t) {
        first = t;
        break;
      }
    }
    if (!first)
      return null;
    if (/^(?:flowchart|graph)(?:\s+(?:TB|TD|BT|RL|LR))?\b/i.test(first))
      return 'flowchart';
    if (/^swimlane(?:-beta)?(?:\s+(?:TB|TD|BT|RL|LR))?\b/i.test(first))
      return 'swimlane';
    if (/^agentflow(?:\s+(?:TB|TD|BT|RL|LR))?\b/i.test(first))
      return 'agentflow';
    if (/^sequenceDiagram\b/i.test(first))
      return 'sequence';
    if (/^zenuml\b/i.test(first))
      return 'zenuml';
    if (/^classDiagram(?:-v2)?\b/i.test(first))
      return 'class';
    if (/^stateDiagram(?:-v2)?\b/i.test(first))
      return 'state';
    if (/^erDiagram\b/i.test(first))
      return 'er';
    if (/^usecase(?:-beta)?\b/i.test(first))
      return 'usecase';
    if (/^requirementDiagram\b/i.test(first))
      return 'requirement';
    if (/^C4(?:Context|Container|Component|Dynamic|Deployment)\b/i.test(first))
      return 'c4';
    if (/^architecture(?:-beta)?\b/i.test(first))
      return 'architecture';
    if (/^block(?:-beta)?\b/i.test(first))
      return 'block';
    if (/^packet(?:-beta)?\b/i.test(first))
      return 'packet';
    if (/^eventmodeling\b/i.test(first))
      return 'eventmodeling';
    if (/^gitGraph\b/i.test(first))
      return 'gitGraph';
    if (/^gantt\b/i.test(first))
      return 'gantt';
    if (/^kanban\b/i.test(first))
      return 'kanban';
    if (/^timeline\b/i.test(first))
      return 'timeline';
    if (/^journey\b/i.test(first))
      return 'journey';
    if (/^mindmap\b/i.test(first))
      return 'mindmap';
    if (/^treeView(?:-beta)?\b/i.test(first))
      return 'treeView';
    if (/^ishikawa(?:-beta)?\b/i.test(first))
      return 'ishikawa';
    if (/^pie\b/i.test(first))
      return 'pie';
    if (/^xychart(?:-beta)?\b/i.test(first))
      return 'xychart';
    if (/^radar(?:-beta)?\b/i.test(first))
      return 'radar';
    if (/^sankey(?:-beta)?\b/i.test(first))
      return 'sankey';
    if (/^treemap(?:-beta)?\b/i.test(first))
      return 'treemap';
    if (/^quadrantChart\b/i.test(first))
      return 'quadrant';
    if (/^venn(?:-beta)?\b/i.test(first))
      return 'venn';
    if (/^wardley(?:-beta)?\b/i.test(first))
      return 'wardley';
    if (/^cynefin(?:-beta)?\b/i.test(first))
      return 'cynefin';
    if (/^railroad-ebnf(?:-beta)?\b/i.test(first))
      return 'railroad-ebnf';
    if (/^railroad-abnf(?:-beta)?\b/i.test(first))
      return 'railroad-abnf';
    if (/^railroad-peg(?:-beta)?\b/i.test(first))
      return 'railroad-peg';
    if (/^railroad(?:-beta)?\b/i.test(first))
      return 'railroad';
    if (/^json\b/i.test(first))
      return 'json';
    if (/^yaml\b/i.test(first))
      return 'yaml';
    return null;
  }

  let svgIdSeq = 0;

  function svgWrap(w, h, type, body, defs) {
    const uid = 'mm' + (++svgIdSeq);
    const titleOffset = activeFrontmatterTitle ? 26 : 0;
    const width = Math.max(120, Math.ceil(w));
    const height = Math.max(80, Math.ceil(h) + titleOffset);
    const d = defs || '';
    const themeKey = THEMES[activeThemeName] ? activeThemeName : 'default';
    const th = THEMES[themeKey];
    const scopedBody = body
      .replace(/url\(#mm-arrow\)/g, 'url(#' + uid + '-arrow)')
      .replace(/url\(#mm-arrow-open\)/g, 'url(#' + uid + '-arrow-open)')
      .replace(/url\(#mm-tri\)/g, 'url(#' + uid + '-tri)');
    const titleSvg = titleOffset
      ? '<text x="' + (width / 2) + '" y="20" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="' + th.text + '">' + esc(activeFrontmatterTitle) + '</text>'
      : '';
    const innerBody = titleOffset
      ? '<g transform="translate(0,' + titleOffset + ')">' + scopedBody + '</g>'
      : scopedBody;
    return '<svg xmlns="http://www.w3.org/2000/svg" class="mermaid-svg mermaid-' + esc(type) + '" ' +
      'data-diagram-type="' + esc(type) + '" data-mermaid-theme="' + esc(themeKey) + '" viewBox="0 0 ' + width + ' ' + height + '" ' +
      'width="' + width + '" height="' + height + '" role="img" aria-label="Mermaid ' + esc(type) + ' diagram">' +
      '<defs>' +
      '<marker id="' + uid + '-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
      '<path d="M 0 1 L 10 5 L 0 9 z" fill="' + th.arrow + '"/></marker>' +
      '<marker id="' + uid + '-arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="' + th.arrow + '" stroke-width="1.6"/></marker>' +
      '<marker id="' + uid + '-tri" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse">' +
      '<path d="M 1 1 L 11 6 L 1 11 z" fill="#ffffff" stroke="' + th.arrow + '" stroke-width="1.4"/></marker>' +
      d + '</defs>' +
      '<rect x="0" y="0" width="' + width + '" height="' + height + '" rx="6" fill="' + th.bg + '" stroke="' + th.border + '" stroke-width="1"/>' +
      titleSvg + innerBody + '</svg>';
  }

  function errorFallback(message, src) {
    return '<div class="mermaid-error">' +
      '<div class="mermaid-error-title">\u26A0\uFE0F Mermaid Diagram Notice: ' + esc(message) + '</div>' +
      '<pre class="mermaid-error-source"><code>' + esc(src) + '</code></pre></div>';
  }

  function computeDagRanks(nodeIds, edges, startHintId) {
    const adj = new Map();
    const indeg = new Map();
    for (const id of nodeIds) {
      adj.set(id, []);
      indeg.set(id, 0);
    }
    for (const e of edges) {
      if (e.from !== e.to && adj.has(e.from) && adj.has(e.to))
        adj.get(e.from).push(e.to);
    }

    // DFS to break cycle back-edges before longest-path ranking
    const state = new Map(); // 0=unvisited, 1=onStack, 2=done
    const dagAdj = new Map(nodeIds.map(id => [id, []]));
    const roots = startHintId && adj.has(startHintId) ? [startHintId].concat(nodeIds.filter(id => id !== startHintId)) : nodeIds;

    function dfs(u) {
      state.set(u, 1);
      const nexts = adj.get(u) || [];
      for (let i = 0; i < nexts.length; ++i) {
        const v = nexts[i];
        const st = state.get(v) || 0;
        if (st === 1)
          continue; // skip back-edge (cycle)
        dagAdj.get(u).push(v);
        indeg.set(v, (indeg.get(v) || 0) + 1);
        if (st === 0)
          dfs(v);
      }
      state.set(u, 2);
    }

    for (const id of roots) {
      if (!state.get(id))
        dfs(id);
    }

    // Kahn's topological longest-path ranking on the resulting DAG
    const rank = new Map();
    const queue = [];
    for (const id of nodeIds) {
      if ((indeg.get(id) || 0) === 0) {
        rank.set(id, 0);
        queue.push(id);
      }
    }
    let qi = 0;
    while (qi < queue.length) {
      const u = queue[qi++];
      const r = rank.get(u) || 0;
      const nexts = dagAdj.get(u) || [];
      for (let i = 0; i < nexts.length; ++i) {
        const v = nexts[i];
        if (!rank.has(v) || r + 1 > rank.get(v))
          rank.set(v, r + 1);
        const rem = indeg.get(v) - 1;
        indeg.set(v, rem);
        if (rem === 0)
          queue.push(v);
      }
    }
    for (const id of nodeIds) {
      if (!rank.has(id))
        rank.set(id, 0);
    }
    return rank;
  }

  // -------------------------------------------------------------------------
  // 1. Flowchart / Graph renderer
  // -------------------------------------------------------------------------
  function parseNodeToken(raw) {
    const t = raw.trim();
    const patterns = [
      { shape: 'stadium', re: /^([A-Za-z0-9_.-]+)\(\[([^\]]*)\]\)$/ },
      { shape: 'database', re: /^([A-Za-z0-9_.-]+)\[\(([^)]*)\)\]$/ },
      { shape: 'hexagon', re: /^([A-Za-z0-9_.-]+)\{\{([^}]*)\}\}$/ },
      { shape: 'circle', re: /^([A-Za-z0-9_.-]+)\(\(([^)]*)\)\)$/ },
      { shape: 'diamond', re: /^([A-Za-z0-9_.-]+)\{([^}]*)\}$/ },
      { shape: 'round', re: /^([A-Za-z0-9_.-]+)\(([^)]*)\)$/ },
      { shape: 'rect', re: /^([A-Za-z0-9_.-]+)\[([^\]]*)\]$/ },
      { shape: 'rect', re: /^([A-Za-z0-9_.-]+)$/ }
    ];
    for (let i = 0; i < patterns.length; ++i) {
      const m = patterns[i].re.exec(t);
      if (m) {
        const id = m[1];
        const label = (m[2] !== undefined ? m[2] : id).replace(/^["']|["']$/g, '').trim() || id;
        return { id, label, shape: patterns[i].shape, explicit: m[2] !== undefined };
      }
    }
    return null;
  }

  function renderFlowchart(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const headMatch = /^(?:flowchart|graph)(?:\s+(TB|TD|BT|RL|LR))?/i.exec(lines[0] || '');
    const dir = (headMatch && headMatch[1] ? headMatch[1] : 'TD').toUpperCase();
    const horizontal = dir === 'LR' || dir === 'RL';
    const reversed = dir === 'BT' || dir === 'RL';

    const nodeMap = new Map();
    const nodeOrder = [];
    const edges = [];
    const subgraphs = [];
    let activeSubgraph = null;

    function ensureNode(tok) {
      if (!tok)
        return null;
      let existing = nodeMap.get(tok.id);
      if (!existing) {
        existing = { id: tok.id, label: tok.label, shape: tok.shape, subgraph: activeSubgraph ? activeSubgraph.id : null };
        nodeMap.set(tok.id, existing);
        nodeOrder.push(existing);
      } else if (tok.explicit) {
        existing.label = tok.label;
        existing.shape = tok.shape;
      }
      if (activeSubgraph && !existing.subgraph)
        existing.subgraph = activeSubgraph.id;
      return existing;
    }

    const edgeTokenRe = /(<-->|==>|-\.->|-->|---|-\.-|===|==\s*[^=\n]+?\s*==>|-\.\s*[^.\n]+?\s*\.->|--\s*[^-\n]+?\s*-->|--\s*[^-\n]+?\s*---)/;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i].replace(/;$/, '').trim();
      if (!line || /^(?:style|classDef|class|linkStyle|click)\b/i.test(line))
        continue;
      const sgMatch = /^subgraph\s+([^\[\n]+?)(?:\s*\[([^\]]+)\])?$/i.exec(line);
      if (sgMatch) {
        const sgId = sgMatch[1].trim();
        const sgTitle = (sgMatch[2] || sgId).replace(/^["']|["']$/g, '').trim();
        activeSubgraph = { id: sgId, title: sgTitle };
        subgraphs.push(activeSubgraph);
        continue;
      }
      if (/^end$/i.test(line)) {
        activeSubgraph = null;
        continue;
      }

      if (edgeTokenRe.test(line)) {
        // Split chained edges A --> B --> C
        const parts = [];
        let rem = line;
        while (rem) {
          const m = edgeTokenRe.exec(rem);
          if (!m) {
            parts.push({ kind: 'node', raw: rem.trim() });
            break;
          }
          const left = rem.slice(0, m.index).trim();
          if (left)
            parts.push({ kind: 'node', raw: left });
          let op = m[1].trim();
          let after = rem.slice(m.index + m[0].length).trim();
          let label = '';
          if (after.startsWith('|')) {
            const closePipe = after.indexOf('|', 1);
            if (closePipe !== -1) {
              label = after.slice(1, closePipe).trim();
              after = after.slice(closePipe + 1).trim();
            }
          } else {
            const inlineLbl = /^(?:--|-\.|==)\s*(.+?)\s*(?:-->|---|\.->|==>)$/.exec(op);
            if (inlineLbl)
              label = inlineLbl[1].trim();
          }
          let style = 'solid';
          let bidir = false;
          let arrow = true;
          if (op.indexOf('-.') !== -1)
            style = 'dotted';
          else if (op.indexOf('==') !== -1)
            style = 'thick';
          if (op === '<-->')
            bidir = true;
          if (op === '---' || op === '-.-' || op === '===')
            arrow = false;
          parts.push({ kind: 'edge', style, bidir, arrow, label });
          rem = after;
        }
        for (let p = 0; p + 2 < parts.length; p += 2) {
          if (parts[p].kind === 'node' && parts[p + 1].kind === 'edge' && parts[p + 2].kind === 'node') {
            const from = ensureNode(parseNodeToken(parts[p].raw));
            const to = ensureNode(parseNodeToken(parts[p + 2].raw));
            if (from && to) {
              edges.push({
                from: from.id,
                to: to.id,
                label: parts[p + 1].label,
                style: parts[p + 1].style,
                bidir: parts[p + 1].bidir,
                arrow: parts[p + 1].arrow
              });
            }
          }
        }
      } else {
        const single = parseNodeToken(line);
        if (single)
          ensureNode(single);
      }
    }

    if (nodeOrder.length === 0)
      return errorFallback('No nodes found in flowchart.', src);

    // Assign cycle-safe DAG topological ranks
    const rank = computeDagRanks(nodeOrder.map(n => n.id), edges, nodeOrder[0].id);

    const maxRank = Math.max(...Array.from(rank.values()), 0);
    const layers = Array.from({ length: maxRank + 1 }, () => []);
    for (const n of nodeOrder) {
      const r = reversed ? (maxRank - rank.get(n.id)) : rank.get(n.id);
      layers[r].push(n);
    }

    // Measure node sizes
    for (const n of nodeOrder) {
      const textW = Math.max(66, Math.min(200, n.label.length * 7.4 + 26));
      n.w = n.shape === 'diamond' ? Math.max(96, textW + 20) : (n.shape === 'circle' ? Math.max(58, textW * 0.72) : textW);
      n.h = n.shape === 'diamond' ? 54 : (n.shape === 'circle' ? n.w : (n.shape === 'database' ? 48 : 38));
    }

    const padX = 36;
    const padY = 34;
    const gapMain = horizontal ? 64 : 52;
    const gapCross = horizontal ? 34 : 36;

    const layerMainSizes = layers.map(layer => Math.max(...layer.map(n => horizontal ? n.w : n.h), 40));
    const layerCrossSizes = layers.map(layer => layer.reduce((acc, n) => acc + (horizontal ? n.h : n.w), 0) + Math.max(0, layer.length - 1) * gapCross);
    const maxCross = Math.max(...layerCrossSizes, 80);

    let mainCursor = horizontal ? padX : padY;
    for (let li = 0; li < layers.length; ++li) {
      const layer = layers[li];
      const totalCross = layerCrossSizes[li];
      let crossCursor = (horizontal ? padY : padX) + (maxCross - totalCross) / 2;
      for (let ni = 0; ni < layer.length; ++ni) {
        const n = layer[ni];
        if (horizontal) {
          n.cx = mainCursor + layerMainSizes[li] / 2;
          n.cy = crossCursor + n.h / 2;
          crossCursor += n.h + gapCross;
        } else {
          n.cx = crossCursor + n.w / 2;
          n.cy = mainCursor + layerMainSizes[li] / 2;
          crossCursor += n.w + gapCross;
        }
      }
      mainCursor += layerMainSizes[li] + gapMain;
    }

    const totalMain = mainCursor - gapMain + (horizontal ? padX : padY);
    const svgW = horizontal ? totalMain : (maxCross + padX * 2);
    const svgH = horizontal ? (maxCross + padY * 2) : totalMain;

    let body = '';

    // Subgraph frames
    for (let si = 0; si < subgraphs.length; ++si) {
      const sg = subgraphs[si];
      const members = nodeOrder.filter(n => n.subgraph === sg.id);
      if (members.length === 0)
        continue;
      const minX = Math.min(...members.map(n => n.cx - n.w / 2)) - 14;
      const maxX = Math.max(...members.map(n => n.cx + n.w / 2)) + 14;
      const minY = Math.min(...members.map(n => n.cy - n.h / 2)) - 24;
      const maxY = Math.max(...members.map(n => n.cy + n.h / 2)) + 14;
      body += '<rect x="' + minX + '" y="' + minY + '" width="' + (maxX - minX) + '" height="' + (maxY - minY) +
        '" rx="6" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.2" stroke-dasharray="5,3"/>' +
        '<text x="' + (minX + 8) + '" y="' + (minY + 14) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="600" fill="#1e40af">' +
        esc(sg.title) + '</text>';
    }

    // Edges
    for (let ei = 0; ei < edges.length; ++ei) {
      const e = edges[ei];
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b)
        continue;
      let x1, y1, x2, y2;
      if (horizontal) {
        const right = b.cx >= a.cx;
        x1 = a.cx + (right ? a.w / 2 : -a.w / 2);
        y1 = a.cy;
        x2 = b.cx + (right ? -b.w / 2 : b.w / 2);
        y2 = b.cy;
      } else {
        const down = b.cy >= a.cy;
        x1 = a.cx;
        y1 = a.cy + (down ? a.h / 2 : -a.h / 2);
        x2 = b.cx;
        y2 = b.cy + (down ? -b.h / 2 : b.h / 2);
      }
      const strokeW = e.style === 'thick' ? '2.6' : '1.5';
      const dash = e.style === 'dotted' ? ' stroke-dasharray="5,4"' : '';
      const mEnd = e.arrow ? ' marker-end="url(#mm-arrow)"' : '';
      const mStart = e.bidir ? ' marker-start="url(#mm-arrow)"' : '';
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const pathD = horizontal
        ? 'M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2
        : 'M ' + x1 + ' ' + y1 + ' C ' + x1 + ' ' + my + ', ' + x2 + ' ' + my + ', ' + x2 + ' ' + y2;
      body += '<path d="' + pathD + '" fill="none" stroke="#475569" stroke-width="' + strokeW + '"' + dash + mStart + mEnd + '/>';
      if (e.label) {
        const lw = Math.max(24, e.label.length * 6.5 + 12);
        body += '<rect x="' + (mx - lw / 2) + '" y="' + (my - 9) + '" width="' + lw + '" height="18" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.9"/>' +
          '<text x="' + mx + '" y="' + (my + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#334155">' +
          esc(e.label) + '</text>';
      }
    }

    // Nodes (honoring style / classDef overrides)
    const { styles: nodeStyles } = parseNodeStyles(lines);
    for (let ni = 0; ni < nodeOrder.length; ++ni) {
      const n = nodeOrder[ni];
      const st = nodeStyles.get(n.id) || {};
      const x = n.cx - n.w / 2;
      const y = n.cy - n.h / 2;
      const fill = st.fill || (n.shape === 'diamond' ? '#fef3c7' : (n.shape === 'database' ? '#e0f2fe' : (n.shape === 'hexagon' ? '#ede9fe' : (n.shape === 'circle' ? '#ecfdf5' : '#ffffff'))));
      const stroke = st.stroke || (n.shape === 'diamond' ? '#d97706' : (n.shape === 'database' ? '#0284c7' : (n.shape === 'hexagon' ? '#7c3aed' : (n.shape === 'circle' ? '#059669' : '#3b82f6'))));
      const textColor = st.color || '#0f172a';
      const sw = st.strokeWidth || 1.6;
      if (n.shape === 'diamond') {
        const pts = n.cx + ',' + y + ' ' + (x + n.w) + ',' + n.cy + ' ' + n.cx + ',' + (y + n.h) + ' ' + x + ',' + n.cy;
        body += '<polygon data-node-id="' + esc(n.id) + '" points="' + pts + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      } else if (n.shape === 'hexagon') {
        const dx = 12;
        const pts = (x + dx) + ',' + y + ' ' + (x + n.w - dx) + ',' + y + ' ' + (x + n.w) + ',' + n.cy + ' ' +
          (x + n.w - dx) + ',' + (y + n.h) + ' ' + (x + dx) + ',' + (y + n.h) + ' ' + x + ',' + n.cy;
        body += '<polygon data-node-id="' + esc(n.id) + '" points="' + pts + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      } else if (n.shape === 'circle') {
        body += '<circle data-node-id="' + esc(n.id) + '" cx="' + n.cx + '" cy="' + n.cy + '" r="' + (n.w / 2) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      } else if (n.shape === 'database') {
        const ry = 7;
        body += '<path data-node-id="' + esc(n.id) + '" d="M ' + x + ' ' + (y + ry) + ' L ' + x + ' ' + (y + n.h - ry) +
          ' A ' + (n.w / 2) + ' ' + ry + ' 0 0 0 ' + (x + n.w) + ' ' + (y + n.h - ry) +
          ' L ' + (x + n.w) + ' ' + (y + ry) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
          '<ellipse cx="' + n.cx + '" cy="' + (y + ry) + '" rx="' + (n.w / 2) + '" ry="' + ry + '" fill="' + (st.fill || '#bae6fd') + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      } else {
        const rx = n.shape === 'stadium' ? (n.h / 2) : (n.shape === 'round' ? 10 : 4);
        body += '<rect data-node-id="' + esc(n.id) + '" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h + '" rx="' + rx + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      }
      body += '<text x="' + n.cx + '" y="' + (n.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="500" fill="' + textColor + '">' +
        esc(trimText(n.label, 28)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'flowchart', body);
  }

  // -------------------------------------------------------------------------
  // 2. Sequence Diagram renderer
  // -------------------------------------------------------------------------
  function renderSequence(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const participants = [];
    const pMap = new Map();
    const events = [];
    const blockStack = [];
    const blocks = [];

    function ensureParticipant(id, alias, isActor) {
      let p = pMap.get(id);
      if (!p) {
        p = { id, label: alias || id, isActor: !!isActor, idx: participants.length };
        pMap.set(id, p);
        participants.push(p);
      } else {
        if (alias)
          p.label = alias;
        if (isActor)
          p.isActor = true;
      }
      return p;
    }

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const pm = /^(participant|actor)\s+([^\s]+)(?:\s+as\s+(.+))?$/i.exec(line);
      if (pm) {
        ensureParticipant(pm[2], pm[3] ? pm[3].trim() : pm[2], pm[1].toLowerCase() === 'actor');
        continue;
      }
      const blkOpen = /^(alt|loop|opt|par|critical|rect)\b(.*)$/i.exec(line);
      if (blkOpen) {
        const blk = { kind: blkOpen[1].toLowerCase(), label: blkOpen[2].trim(), startIdx: events.length, endIdx: events.length, dividers: [] };
        blockStack.push(blk);
        blocks.push(blk);
        continue;
      }
      const blkElse = /^(else|and)\b(.*)$/i.exec(line);
      if (blkElse && blockStack.length > 0) {
        blockStack[blockStack.length - 1].dividers.push({ idx: events.length, label: blkElse[2].trim() });
        continue;
      }
      if (/^end$/i.test(line) && blockStack.length > 0) {
        const blk = blockStack.pop();
        blk.endIdx = Math.max(blk.startIdx + 1, events.length);
        continue;
      }
      const noteM = /^Note\s+(left of|right of|over)\s+([^:]+):(.*)$/i.exec(line);
      if (noteM) {
        const targets = noteM[2].split(',').map(s => s.trim()).filter(Boolean);
        for (const t of targets)
          ensureParticipant(t);
        events.push({ kind: 'note', pos: noteM[1].toLowerCase(), targets, text: noteM[3].trim() });
        continue;
      }
      const msgM = /^([^-<>\s]+)\s*(-->>|->>|-->|->|--x|-x)\s*([^:\s]+)\s*:(.*)$/.exec(line);
      if (msgM) {
        const from = ensureParticipant(msgM[1]);
        const to = ensureParticipant(msgM[3]);
        const arrow = msgM[2];
        events.push({
          kind: 'msg',
          from: from.idx,
          to: to.idx,
          dashed: arrow.startsWith('--'),
          text: msgM[4].trim()
        });
      }
    }

    if (participants.length === 0)
      return errorFallback('No participants or messages found in sequence diagram.', src);

    const colW = 148;
    const padX = 40;
    const topY = 24;
    const boxH = 34;
    const rowH = 42;
    const firstRowY = topY + boxH + 34;
    const bottomY = firstRowY + Math.max(1, events.length) * rowH + 22;
    const svgW = Math.max(320, padX * 2 + (participants.length - 1) * colW + 116);
    const svgH = bottomY + boxH + 24;

    const px = idx => padX + 58 + idx * colW;
    let body = '';

    // Lifelines
    for (let i = 0; i < participants.length; ++i) {
      const x = px(i);
      body += '<line x1="' + x + '" y1="' + (topY + boxH) + '" x2="' + x + '" y2="' + bottomY + '" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="5,4"/>';
    }

    // Alt / Loop / Opt frames
    for (const blk of blocks) {
      const y1 = firstRowY + blk.startIdx * rowH - 22;
      const y2 = firstRowY + Math.max(blk.startIdx + 1, blk.endIdx) * rowH - 8;
      const x1 = padX - 10;
      const bw = svgW - padX * 2 + 20;
      body += '<rect x="' + x1 + '" y="' + y1 + '" width="' + bw + '" height="' + (y2 - y1) + '" rx="4" fill="rgba(59,130,246,0.05)" stroke="#60a5fa" stroke-width="1.2"/>' +
        '<rect x="' + x1 + '" y="' + y1 + '" width="48" height="17" fill="#3b82f6"/>' +
        '<text x="' + (x1 + 24) + '" y="' + (y1 + 12) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" font-weight="700" fill="#ffffff">' + esc(blk.kind) + '</text>' +
        (blk.label ? '<text x="' + (x1 + 56) + '" y="' + (y1 + 12) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#1e40af">[' + esc(blk.label) + ']</text>' : '');
      for (const div of blk.dividers) {
        const dy = firstRowY + div.idx * rowH - 16;
        body += '<line x1="' + x1 + '" y1="' + dy + '" x2="' + (x1 + bw) + '" y2="' + dy + '" stroke="#60a5fa" stroke-width="1" stroke-dasharray="4,3"/>' +
          (div.label ? '<text x="' + (x1 + 12) + '" y="' + (dy + 13) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#1e40af">[' + esc(div.label) + ']</text>' : '');
      }
    }

    // Top and bottom participant headers
    for (const yPos of [topY, bottomY]) {
      for (let i = 0; i < participants.length; ++i) {
        const p = participants[i];
        const cx = px(i);
        const bw = Math.max(88, Math.min(134, p.label.length * 7.2 + 22));
        body += '<rect x="' + (cx - bw / 2) + '" y="' + yPos + '" width="' + bw + '" height="' + boxH + '" rx="5" fill="' +
          (p.isActor ? '#fef3c7' : '#dbeafe') + '" stroke="' + (p.isActor ? '#d97706' : '#2563eb') + '" stroke-width="1.5"/>' +
          '<text x="' + cx + '" y="' + (yPos + 21) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="600" fill="#0f172a">' +
          esc((p.isActor ? '\uD83D\uDC64 ' : '') + trimText(p.label, 18)) + '</text>';
      }
    }

    // Messages and Notes
    for (let ei = 0; ei < events.length; ++ei) {
      const ev = events[ei];
      const y = firstRowY + ei * rowH + 6;
      if (ev.kind === 'msg') {
        const x1 = px(ev.from);
        const x2 = px(ev.to);
        const dash = ev.dashed ? ' stroke-dasharray="5,4"' : '';
        if (ev.from === ev.to) {
          body += '<path d="M ' + x1 + ' ' + y + ' L ' + (x1 + 36) + ' ' + y + ' L ' + (x1 + 36) + ' ' + (y + 18) + ' L ' + x1 + ' ' + (y + 18) +
            '" fill="none" stroke="#334155" stroke-width="1.5"' + dash + ' marker-end="url(#mm-arrow)"/>' +
            '<text x="' + (x1 + 42) + '" y="' + (y + 12) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#1e293b">' + esc(ev.text) + '</text>';
        } else {
          body += '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke="#334155" stroke-width="1.5"' + dash + ' marker-end="url(#mm-arrow)"/>' +
            '<text x="' + ((x1 + x2) / 2) + '" y="' + (y - 6) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#0f172a">' + esc(trimText(ev.text, 34)) + '</text>';
        }
      } else if (ev.kind === 'note') {
        const idxs = ev.targets.map(t => pMap.get(t).idx);
        const minX = px(Math.min(...idxs));
        const maxX = px(Math.max(...idxs));
        const nw = Math.max(100, (maxX - minX) + 56, ev.text.length * 6.4 + 18);
        let nx = (minX + maxX) / 2 - nw / 2;
        if (ev.pos === 'left of')
          nx = minX - nw - 8;
        else if (ev.pos === 'right of')
          nx = maxX + 8;
        nx = Math.max(10, Math.min(svgW - nw - 10, nx));
        body += '<rect x="' + nx + '" y="' + (y - 12) + '" width="' + nw + '" height="24" rx="3" fill="#fef9c3" stroke="#eab308" stroke-width="1.2"/>' +
          '<text x="' + (nx + nw / 2) + '" y="' + (y + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#713f12">' + esc(trimText(ev.text, 34)) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'sequence', body);
  }

  // -------------------------------------------------------------------------
  // 3. Class Diagram renderer
  // -------------------------------------------------------------------------
  function renderClassDiagram(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const classes = [];
    const cMap = new Map();
    const rels = [];
    let activeClass = null;

    function ensureClass(name) {
      let c = cMap.get(name);
      if (!c) {
        c = { name, fields: [], methods: [] };
        cMap.set(name, c);
        classes.push(c);
      }
      return c;
    }

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      if (activeClass) {
        if (line === '}') {
          activeClass = null;
          continue;
        }
        if (line.indexOf('(') !== -1)
          activeClass.methods.push(line);
        else
          activeClass.fields.push(line);
        continue;
      }
      const clsOpen = /^class\s+([A-Za-z0-9_~<>-]+)\s*\{?$/i.exec(line);
      if (clsOpen) {
        const c = ensureClass(clsOpen[1]);
        if (line.endsWith('{'))
          activeClass = c;
        continue;
      }
      const relM = /^([A-Za-z0-9_-]+)\s*(<\|--|--\|>|<\|..|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|<\.\.|--|\.\.)\s*([A-Za-z0-9_-]+)(?:\s*:\s*(.*))?$/.exec(line);
      if (relM) {
        ensureClass(relM[1]);
        ensureClass(relM[3]);
        rels.push({ from: relM[1], op: relM[2], to: relM[3], label: (relM[4] || '').trim() });
        continue;
      }
      const memM = /^([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(line);
      if (memM) {
        const c = ensureClass(memM[1]);
        if (memM[2].indexOf('(') !== -1)
          c.methods.push(memM[2].trim());
        else
          c.fields.push(memM[2].trim());
      }
    }

    if (classes.length === 0)
      return errorFallback('No classes found in class diagram.', src);

    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(classes.length))));
    const padX = 30;
    const padY = 28;
    const gapX = 56;
    const gapY = 56;

    for (const c of classes) {
      const allLines = [c.name].concat(c.fields, c.methods);
      const maxChars = Math.max(14, ...allLines.map(s => s.length));
      c.w = Math.max(130, Math.min(230, maxChars * 6.8 + 24));
      c.headerH = 26;
      c.fieldsH = Math.max(18, c.fields.length * 16 + 10);
      c.methodsH = Math.max(18, c.methods.length * 16 + 10);
      c.h = c.headerH + c.fieldsH + c.methodsH;
    }

    const rowHeights = [];
    const colWidths = [];
    for (let i = 0; i < classes.length; ++i) {
      const r = Math.floor(i / cols);
      const col = i % cols;
      rowHeights[r] = Math.max(rowHeights[r] || 0, classes[i].h);
      colWidths[col] = Math.max(colWidths[col] || 0, classes[i].w);
    }

    for (let i = 0; i < classes.length; ++i) {
      const r = Math.floor(i / cols);
      const col = i % cols;
      let x = padX;
      for (let k = 0; k < col; ++k) x += colWidths[k] + gapX;
      let y = padY;
      for (let k = 0; k < r; ++k) y += rowHeights[k] + gapY;
      classes[i].x = x + (colWidths[col] - classes[i].w) / 2;
      classes[i].y = y;
      classes[i].cx = classes[i].x + classes[i].w / 2;
      classes[i].cy = classes[i].y + classes[i].h / 2;
    }

    const svgW = padX * 2 + colWidths.reduce((a, b) => a + b, 0) + Math.max(0, colWidths.length - 1) * gapX;
    const svgH = padY * 2 + rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, rowHeights.length - 1) * gapY;
    let body = '';

    for (const rel of rels) {
      const a = cMap.get(rel.from);
      const b = cMap.get(rel.to);
      if (!a || !b)
        continue;
      const dashed = rel.op.indexOf('..') !== -1 ? ' stroke-dasharray="5,4"' : '';
      const markerEnd = (rel.op.endsWith('>') || rel.op.endsWith('|>')) ? (rel.op.indexOf('|') !== -1 ? ' marker-end="url(#mm-tri)"' : ' marker-end="url(#mm-arrow)"') : '';
      const markerStart = (rel.op.startsWith('<|') ? ' marker-start="url(#mm-tri)"' : (rel.op.startsWith('<') ? ' marker-start="url(#mm-arrow)"' : ''));
      body += '<line x1="' + a.cx + '" y1="' + a.cy + '" x2="' + b.cx + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.5"' + dashed + markerStart + markerEnd + '/>';
      if (rel.label) {
        const mx = (a.cx + b.cx) / 2;
        const my = (a.cy + b.cy) / 2;
        body += '<rect x="' + (mx - rel.label.length * 3.4 - 6) + '" y="' + (my - 9) + '" width="' + (rel.label.length * 6.8 + 12) + '" height="17" rx="3" fill="#ffffff" stroke="#cbd5e1"/>' +
          '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#334155">' + esc(rel.label) + '</text>';
      }
    }

    for (const c of classes) {
      body += '<rect x="' + c.x + '" y="' + c.y + '" width="' + c.w + '" height="' + c.h + '" rx="4" fill="#ffffff" stroke="#4f46e5" stroke-width="1.5"/>' +
        '<rect x="' + c.x + '" y="' + c.y + '" width="' + c.w + '" height="' + c.headerH + '" rx="4" fill="#e0e7ff" stroke="#4f46e5" stroke-width="1.2"/>' +
        '<text x="' + c.cx + '" y="' + (c.y + 17) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="12" font-weight="700" fill="#1e1b4b">' + esc(c.name) + '</text>' +
        '<line x1="' + c.x + '" y1="' + (c.y + c.headerH + c.fieldsH) + '" x2="' + (c.x + c.w) + '" y2="' + (c.y + c.headerH + c.fieldsH) + '" stroke="#c7d2fe" stroke-width="1"/>';
      for (let fi = 0; fi < c.fields.length; ++fi) {
        body += '<text x="' + (c.x + 8) + '" y="' + (c.y + c.headerH + 14 + fi * 16) + '" font-family="Consolas,monospace" font-size="10.5" fill="#334155">' + esc(trimText(c.fields[fi], 30)) + '</text>';
      }
      for (let mi = 0; mi < c.methods.length; ++mi) {
        body += '<text x="' + (c.x + 8) + '" y="' + (c.y + c.headerH + c.fieldsH + 14 + mi * 16) + '" font-family="Consolas,monospace" font-size="10.5" fill="#1e40af">' + esc(trimText(c.methods[mi], 30)) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'class', body);
  }

  // -------------------------------------------------------------------------
  // 4. State Diagram renderer
  // -------------------------------------------------------------------------
  function renderStateDiagram(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const states = [];
    const sMap = new Map();
    const transitions = [];
    let endCount = 0;

    function ensureState(id, kind, label) {
      let s = sMap.get(id);
      if (!s) {
        s = { id, kind: kind || 'state', label: label || id, notes: [] };
        sMap.set(id, s);
        states.push(s);
      } else if (label) {
        s.label = label;
      }
      return s;
    }

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const aliasM = /^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_-]+)$/i.exec(line);
      if (aliasM) {
        ensureState(aliasM[2], 'state', aliasM[1]);
        continue;
      }
      const trM = /^(\[\*\]|[A-Za-z0-9_-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_-]+)(?:\s*:\s*(.*))?$/.exec(line);
      if (trM) {
        const fromId = trM[1] === '[*]' ? '__start__' : trM[1];
        const toId = trM[2] === '[*]' ? ('__end_' + (++endCount) + '__') : trM[2];
        ensureState(fromId, fromId === '__start__' ? 'start' : 'state');
        ensureState(toId, trM[2] === '[*]' ? 'end' : 'state');
        transitions.push({ from: fromId, to: toId, label: (trM[3] || '').trim() });
        continue;
      }
      const descM = /^([A-Za-z0-9_-]+)\s*:\s*(.+)$/.exec(line);
      if (descM) {
        const s = ensureState(descM[1], 'state');
        s.notes.push(descM[2].trim());
      }
    }

    if (states.length === 0)
      return errorFallback('No states found in state diagram.', src);

    // Cycle-safe DAG topological placement
    const startNode = states.find(s => s.kind === 'start') || states[0];
    const rank = computeDagRanks(states.map(s => s.id), transitions, startNode.id);

    const maxRank = Math.max(...Array.from(rank.values()), 0);
    const layers = Array.from({ length: maxRank + 1 }, () => []);
    for (const s of states) {
      s.w = s.kind === 'state' ? Math.max(88, Math.min(170, s.label.length * 7.4 + 28)) : 26;
      s.h = s.kind === 'state' ? (36 + s.notes.length * 14) : 26;
      layers[rank.get(s.id)].push(s);
    }

    const padX = 36;
    const padY = 34;
    const gapX = 68;
    const gapY = 36;
    const colW = layers.map(l => Math.max(...l.map(s => s.w), 30));
    const colH = layers.map(l => l.reduce((a, s) => a + s.h, 0) + Math.max(0, l.length - 1) * gapY);
    const maxH = Math.max(...colH, 80);

    let cx = padX;
    for (let li = 0; li < layers.length; ++li) {
      let cy = padY + (maxH - colH[li]) / 2;
      for (const s of layers[li]) {
        s.cx = cx + colW[li] / 2;
        s.cy = cy + s.h / 2;
        cy += s.h + gapY;
      }
      cx += colW[li] + gapX;
    }

    const svgW = cx - gapX + padX;
    const svgH = maxH + padY * 2;
    let body = '';

    for (const t of transitions) {
      const a = sMap.get(t.from);
      const b = sMap.get(t.to);
      if (!a || !b) continue;
      const forward = b.cx >= a.cx;
      const x1 = a.cx + (forward ? a.w / 2 : -a.w / 2);
      const y1 = a.cy;
      const x2 = b.cx + (forward ? -b.w / 2 : b.w / 2);
      const y2 = b.cy;
      const mx = (x1 + x2) / 2;
      const curveY = forward ? (y1 + y2) / 2 : Math.min(y1, y2) - 34;
      body += '<path d="M ' + x1 + ' ' + y1 + ' Q ' + mx + ' ' + curveY + ' ' + x2 + ' ' + y2 +
        '" fill="none" stroke="#475569" stroke-width="1.5" marker-end="url(#mm-arrow)"/>';
      if (t.label) {
        const ly = forward ? ((y1 + y2) / 2 - 8) : (curveY - 4);
        body += '<text x="' + mx + '" y="' + ly + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#334155">' + esc(t.label) + '</text>';
      }
    }

    for (const s of states) {
      if (s.kind === 'start') {
        body += '<circle cx="' + s.cx + '" cy="' + s.cy + '" r="10" fill="#1e293b"/>';
      } else if (s.kind === 'end') {
        body += '<circle cx="' + s.cx + '" cy="' + s.cy + '" r="12" fill="#ffffff" stroke="#1e293b" stroke-width="2"/>' +
          '<circle cx="' + s.cx + '" cy="' + s.cy + '" r="7" fill="#1e293b"/>';
      } else {
        const x = s.cx - s.w / 2;
        const y = s.cy - s.h / 2;
        body += '<rect x="' + x + '" y="' + y + '" width="' + s.w + '" height="' + s.h + '" rx="12" fill="#ecfeff" stroke="#0891b2" stroke-width="1.6"/>' +
          '<text x="' + s.cx + '" y="' + (y + 22) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="600" fill="#164e63">' + esc(s.label) + '</text>';
        for (let ni = 0; ni < s.notes.length; ++ni)
          body += '<text x="' + s.cx + '" y="' + (y + 38 + ni * 14) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#334155">' + esc(trimText(s.notes[ni], 22)) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'state', body);
  }

  // -------------------------------------------------------------------------
  // 5. ER Diagram renderer
  // -------------------------------------------------------------------------
  function renderErDiagram(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const entities = [];
    const eMap = new Map();
    const rels = [];
    let activeEnt = null;

    function ensureEnt(name) {
      let e = eMap.get(name);
      if (!e) {
        e = { name, attrs: [] };
        eMap.set(name, e);
        entities.push(e);
      }
      return e;
    }

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      if (activeEnt) {
        if (line === '}') {
          activeEnt = null;
          continue;
        }
        activeEnt.attrs.push(line);
        continue;
      }
      const openM = /^([A-Za-z0-9_-]+)\s*\{$/.exec(line);
      if (openM) {
        activeEnt = ensureEnt(openM[1]);
        continue;
      }
      const relM = /^([A-Za-z0-9_-]+)\s+([|o}{]+--[|o}{]+|[|o}{]+\.\.[|o}{]+)\s+([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
      if (relM) {
        ensureEnt(relM[1]);
        ensureEnt(relM[3]);
        rels.push({ from: relM[1], card: relM[2], to: relM[3], label: relM[4].replace(/^["']|["']$/g, '').trim() });
      }
    }

    if (entities.length === 0)
      return errorFallback('No entities found in ER diagram.', src);

    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(entities.length))));
    const padX = 32;
    const padY = 28;
    const gapX = 88;
    const gapY = 58;

    for (const e of entities) {
      const maxLen = Math.max(e.name.length, ...e.attrs.map(a => a.length), 10);
      e.w = Math.max(124, Math.min(220, maxLen * 6.8 + 24));
      e.h = 28 + Math.max(1, e.attrs.length) * 16 + 8;
    }

    const rowH = [];
    const colW = [];
    for (let i = 0; i < entities.length; ++i) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      rowH[r] = Math.max(rowH[r] || 0, entities[i].h);
      colW[c] = Math.max(colW[c] || 0, entities[i].w);
    }

    for (let i = 0; i < entities.length; ++i) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      let x = padX;
      for (let k = 0; k < c; ++k) x += colW[k] + gapX;
      let y = padY;
      for (let k = 0; k < r; ++k) y += rowH[k] + gapY;
      entities[i].x = x + (colW[c] - entities[i].w) / 2;
      entities[i].y = y;
      entities[i].cx = entities[i].x + entities[i].w / 2;
      entities[i].cy = entities[i].y + entities[i].h / 2;
    }

    const svgW = padX * 2 + colW.reduce((a, b) => a + b, 0) + Math.max(0, colW.length - 1) * gapX;
    const svgH = padY * 2 + rowH.reduce((a, b) => a + b, 0) + Math.max(0, rowH.length - 1) * gapY;
    let body = '';

    for (const rel of rels) {
      const a = eMap.get(rel.from);
      const b = eMap.get(rel.to);
      if (!a || !b) continue;
      const dashed = rel.card.indexOf('..') !== -1 ? ' stroke-dasharray="5,4"' : '';
      body += '<line x1="' + a.cx + '" y1="' + a.cy + '" x2="' + b.cx + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.6"' + dashed + '/>';
      const mx = (a.cx + b.cx) / 2;
      const my = (a.cy + b.cy) / 2;
      const tag = rel.label || rel.card;
      const tw = Math.max(36, tag.length * 6.4 + 14);
      body += '<rect x="' + (mx - tw / 2) + '" y="' + (my - 9) + '" width="' + tw + '" height="18" rx="4" fill="#ffffff" stroke="#94a3b8"/>' +
        '<text x="' + mx + '" y="' + (my + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#334155">' + esc(tag) + '</text>';
    }

    for (const e of entities) {
      body += '<rect x="' + e.x + '" y="' + e.y + '" width="' + e.w + '" height="' + e.h + '" rx="4" fill="#ffffff" stroke="#0f766e" stroke-width="1.5"/>' +
        '<rect x="' + e.x + '" y="' + e.y + '" width="' + e.w + '" height="26" rx="4" fill="#ccfbf1" stroke="#0f766e" stroke-width="1.2"/>' +
        '<text x="' + e.cx + '" y="' + (e.y + 17) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#134e4a">' + esc(e.name) + '</text>';
      if (e.attrs.length === 0) {
        body += '<text x="' + e.cx + '" y="' + (e.y + 42) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#64748b">(entity)</text>';
      } else {
        for (let ai = 0; ai < e.attrs.length; ++ai) {
          body += '<text x="' + (e.x + 8) + '" y="' + (e.y + 42 + ai * 16) + '" font-family="Consolas,monospace" font-size="10.5" fill="#1e293b">' + esc(trimText(e.attrs[ai], 28)) + '</text>';
        }
      }
    }

    return svgWrap(svgW, svgH, 'er', body);
  }

  // -------------------------------------------------------------------------
  // 6. Pie Chart renderer
  // -------------------------------------------------------------------------
  function renderPie(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    const headTitle = /^pie(?:\s+showData)?\s+title\s+(.+)$/i.exec(lines[0] || '');
    if (headTitle)
      title = headTitle[1].trim();

    const slices = [];
    for (let i = 1; i < lines.length; ++i) {
      const tm = /^title\s+(.+)$/i.exec(lines[i]);
      if (tm) {
        title = tm[1].trim();
        continue;
      }
      const sm = /^"([^"]+)"\s*:\s*([0-9]+(?:\.[0-9]+)?)$/.exec(lines[i]);
      if (sm) {
        const val = parseFloat(sm[2]);
        if (val > 0)
          slices.push({ label: sm[1], value: val });
      }
    }

    if (slices.length === 0)
      return errorFallback('No valid "Label" : value slices found in pie chart.', src);

    const total = slices.reduce((s, d) => s + d.value, 0);
    const titleH = title ? 30 : 12;
    const r = 82;
    const cx = 118;
    const cy = titleH + r + 18;
    const legendX = cx + r + 34;
    const maxLbl = Math.max(...slices.map(s => s.label.length), 8);
    const svgW = Math.max(380, legendX + maxLbl * 6.8 + 84);
    const svgH = Math.max(cy + r + 24, titleH + 26 + slices.length * 22 + 16);

    let body = '';
    if (title) {
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';
    }

    let angle = -Math.PI / 2;
    for (let i = 0; i < slices.length; ++i) {
      const sl = slices[i];
      const frac = sl.value / total;
      const sweep = frac * Math.PI * 2;
      const color = PALETTE[i % PALETTE.length];
      if (slices.length === 1) {
        body += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + color + '" stroke="#ffffff" stroke-width="2"/>';
      } else {
        const x1 = cx + r * Math.cos(angle);
        const y1 = cy + r * Math.sin(angle);
        const x2 = cx + r * Math.cos(angle + sweep);
        const y2 = cy + r * Math.sin(angle + sweep);
        const largeArc = sweep > Math.PI ? 1 : 0;
        body += '<path d="M ' + cx + ' ' + cy + ' L ' + x1.toFixed(2) + ' ' + y1.toFixed(2) +
          ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + x2.toFixed(2) + ' ' + y2.toFixed(2) +
          ' Z" fill="' + color + '" stroke="#ffffff" stroke-width="1.8"/>';
      }
      if (frac >= 0.07) {
        const mid = angle + sweep / 2;
        const lx = cx + r * 0.62 * Math.cos(mid);
        const ly = cy + r * 0.62 * Math.sin(mid);
        body += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#ffffff">' +
          Math.round(frac * 100) + '%</text>';
      }
      angle += sweep;

      const ly = titleH + 28 + i * 22;
      body += '<rect x="' + legendX + '" y="' + (ly - 10) + '" width="12" height="12" rx="2" fill="' + color + '"/>' +
        '<text x="' + (legendX + 18) + '" y="' + ly + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" fill="#1e293b">' +
        esc(trimText(sl.label, 24)) + ' (' + sl.value + ' \u2014 ' + Math.round(frac * 100) + '%)</text>';
    }

    return svgWrap(svgW, svgH, 'pie', body);
  }

  // -------------------------------------------------------------------------
  // 7. Gantt Chart renderer
  // -------------------------------------------------------------------------
  function parseDurationDays(tok) {
    const m = /^(\d+(?:\.\d+)?)\s*([dhw])?$/i.exec((tok || '').trim());
    if (!m) return 2;
    const n = parseFloat(m[1]);
    const unit = (m[2] || 'd').toLowerCase();
    if (unit === 'w') return n * 7;
    if (unit === 'h') return Math.max(0.5, n / 24);
    return Math.max(1, n);
  }

  function renderGantt(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = 'Gantt Schedule';
    let currentSection = 'Tasks';
    const tasks = [];
    const byId = new Map();
    let baseDateMs = null;
    let cursorDay = 0;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      if (/^(?:dateFormat|axisFormat|excludes|tickInterval)\b/i.test(line))
        continue;
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      const sm = /^section\s+(.+)$/i.exec(line);
      if (sm) { currentSection = sm[1].trim(); continue; }

      const colon = line.indexOf(':');
      if (colon === -1)
        continue;
      const name = line.slice(0, colon).trim();
      const parts = line.slice(colon + 1).split(',').map(p => p.trim()).filter(Boolean);
      let status = 'normal';
      let id = null;
      let startDay = cursorDay;
      let duration = 3;
      const nonStatus = [];
      for (const p of parts) {
        const pl = p.toLowerCase();
        if (pl === 'done' || pl === 'active' || pl === 'crit' || pl === 'milestone') {
          status = pl;
        } else {
          nonStatus.push(p);
        }
      }
      for (let k = 0; k < nonStatus.length; ++k) {
        const p = nonStatus[k];
        if (/^after\s+/i.test(p)) {
          const ref = byId.get(p.replace(/^after\s+/i, '').trim());
          if (ref) startDay = ref.start + ref.duration;
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(p)) {
          const ms = Date.parse(p + 'T00:00:00Z');
          if (!isNaN(ms)) {
            if (baseDateMs === null) baseDateMs = ms;
            startDay = Math.max(0, Math.round((ms - baseDateMs) / 86400000));
          }
        } else if (/^\d+(?:\.\d+)?[dhw]$/i.test(p)) {
          duration = parseDurationDays(p);
        } else if (k === 0 && /^[A-Za-z0-9_-]+$/.test(p)) {
          id = p;
        }
      }
      const task = { name, section: currentSection, status, id, start: startDay, duration };
      tasks.push(task);
      if (id) byId.set(id, task);
      cursorDay = Math.max(cursorDay, startDay + duration);
    }

    if (tasks.length === 0)
      return errorFallback('No tasks found in Gantt chart.', src);

    const maxDay = Math.max(5, ...tasks.map(t => t.start + t.duration));
    const labelCol = 155;
    const chartW = 360;
    const padX = 16;
    const topY = 46;
    const rowH = 26;
    const svgW = labelCol + chartW + padX * 2;
    const svgH = topY + tasks.length * rowH + 24;

    let body = '<text x="' + (svgW / 2) + '" y="22" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';

    // Gridlines
    const ticks = Math.min(8, Math.ceil(maxDay));
    for (let ti = 0; ti <= ticks; ++ti) {
      const day = Math.round((ti / ticks) * maxDay);
      const x = labelCol + (ti / ticks) * chartW;
      body += '<line x1="' + x + '" y1="' + (topY - 6) + '" x2="' + x + '" y2="' + (svgH - 16) + '" stroke="#e2e8f0" stroke-width="1"/>' +
        '<text x="' + x + '" y="' + (topY - 10) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#64748b">D' + day + '</text>';
    }

    const statusColors = {
      done: { fill: '#94a3b8', stroke: '#64748b' },
      active: { fill: '#3b82f6', stroke: '#1d4ed8' },
      crit: { fill: '#ef4444', stroke: '#b91c1c' },
      milestone: { fill: '#8b5cf6', stroke: '#6d28d9' },
      normal: { fill: '#10b981', stroke: '#047857' }
    };

    for (let i = 0; i < tasks.length; ++i) {
      const t = tasks[i];
      const y = topY + i * rowH;
      if (i % 2 === 1)
        body += '<rect x="6" y="' + y + '" width="' + (svgW - 12) + '" height="' + rowH + '" fill="#f1f5f9"/>';
      body += '<text x="' + (labelCol - 8) + '" y="' + (y + 16) + '" text-anchor="end" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" fill="#1e293b">' + esc(trimText(t.name, 22)) + '</text>';
      const bx = labelCol + (t.start / maxDay) * chartW;
      const bw = Math.max(10, (t.duration / maxDay) * chartW);
      const c = statusColors[t.status] || statusColors.normal;
      body += '<rect x="' + bx.toFixed(1) + '" y="' + (y + 4) + '" width="' + bw.toFixed(1) + '" height="17" rx="3" fill="' + c.fill + '" stroke="' + c.stroke + '" stroke-width="1"/>';
    }

    return svgWrap(svgW, svgH, 'gantt', body);
  }

  // -------------------------------------------------------------------------
  // 8. Mindmap renderer
  // -------------------------------------------------------------------------
  function cleanMindmapLabel(raw) {
    let s = raw.trim();
    s = s.replace(/^root\s*/i, '');
    const wrappers = [
      [/^\(\((.+)\)\)$/, 'circle'],
      [/^\)\)(.+)\(\($/, 'cloud'],
      [/^\((.+)\)$/, 'round'],
      [/^\[(.+)\]$/, 'rect'],
      [/^\{\{(.+)\}\}$/, 'hex']
    ];
    for (const [re] of wrappers) {
      const m = re.exec(s);
      if (m) return m[1].trim();
    }
    return s;
  }

  function renderMindmap(src) {
    const lines = cleanLines(src);
    const items = [];
    for (let i = 1; i < lines.length; ++i) {
      const raw = lines[i];
      if (!raw.trim()) continue;
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 2;
        else break;
      }
      items.push({ indent, label: cleanMindmapLabel(raw), children: [], branchIdx: 0 });
    }
    if (items.length === 0)
      return errorFallback('No nodes found in mindmap.', src);

    const root = items[0];
    const stack = [root];
    let topBranches = 0;
    for (let i = 1; i < items.length; ++i) {
      const node = items[i];
      while (stack.length > 1 && stack[stack.length - 1].indent >= node.indent)
        stack.pop();
      const parent = stack[stack.length - 1];
      if (parent === root)
        node.branchIdx = topBranches++;
      else
        node.branchIdx = parent.branchIdx;
      parent.children.push(node);
      stack.push(node);
    }

    // Assign tree layout (left-to-right hierarchical mindmap)
    let leafCursor = 0;
    const rowH = 38;
    const colGap = 152;
    let maxDepth = 0;

    function layout(node, depth) {
      maxDepth = Math.max(maxDepth, depth);
      node.depth = depth;
      node.w = Math.max(74, Math.min(136, node.label.length * 7 + 22));
      node.h = depth === 0 ? 36 : 28;
      if (node.children.length === 0) {
        node.cy = 34 + leafCursor * rowH;
        ++leafCursor;
      } else {
        for (const ch of node.children)
          layout(ch, depth + 1);
        const first = node.children[0].cy;
        const last = node.children[node.children.length - 1].cy;
        node.cy = (first + last) / 2;
      }
      node.cx = 76 + depth * colGap;
    }

    layout(root, 0);
    const svgW = Math.max(320, 150 + maxDepth * colGap + 80);
    const svgH = Math.max(120, 34 + leafCursor * rowH + 24);
    let body = '';

    function drawEdges(node) {
      for (const ch of node.children) {
        const col = PALETTE[ch.branchIdx % PALETTE.length];
        const x1 = node.cx + node.w / 2;
        const y1 = node.cy;
        const x2 = ch.cx - ch.w / 2;
        const y2 = ch.cy;
        const mx = (x1 + x2) / 2;
        body += '<path d="M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2 +
          '" fill="none" stroke="' + col + '" stroke-width="2"/>';
        drawEdges(ch);
      }
    }

    function drawNodes(node) {
      const col = node.depth === 0 ? '#1d4ed8' : PALETTE[node.branchIdx % PALETTE.length];
      const bg = node.depth === 0 ? '#1d4ed8' : PALETTE_SOFT[node.branchIdx % PALETTE_SOFT.length];
      const fg = node.depth === 0 ? '#ffffff' : '#0f172a';
      body += '<rect x="' + (node.cx - node.w / 2) + '" y="' + (node.cy - node.h / 2) + '" width="' + node.w + '" height="' + node.h +
        '" rx="' + (node.h / 2) + '" fill="' + bg + '" stroke="' + col + '" stroke-width="1.8"/>' +
        '<text x="' + node.cx + '" y="' + (node.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="' +
        (node.depth === 0 ? '700' : '500') + '" fill="' + fg + '">' + esc(trimText(node.label, 18)) + '</text>';
      for (const ch of node.children)
        drawNodes(ch);
    }

    drawEdges(root);
    drawNodes(root);
    return svgWrap(svgW, svgH, 'mindmap', body);
  }

  // -------------------------------------------------------------------------
  // 9. Git Graph renderer
  // -------------------------------------------------------------------------
  function renderGitGraph(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const branches = ['main'];
    let current = 'main';
    const commits = [];
    const branchTips = new Map([['main', -1]]);

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const brM = /^branch\s+([A-Za-z0-9_./-]+)$/i.exec(line);
      if (brM) {
        const name = brM[1];
        if (branches.indexOf(name) === -1)
          branches.push(name);
        branchTips.set(name, branchTips.get(current));
        current = name;
        continue;
      }
      const coM = /^(?:checkout|switch)\s+([A-Za-z0-9_./-]+)$/i.exec(line);
      if (coM) {
        const name = coM[1];
        if (branches.indexOf(name) === -1)
          branches.push(name);
        current = name;
        continue;
      }
      const mgM = /^merge\s+([A-Za-z0-9_./-]+)(.*)$/i.exec(line);
      if (mgM) {
        const fromBranch = mgM[1];
        const tagM = /tag:\s*"([^"]+)"/.exec(mgM[2] || '');
        const idM = /id:\s*"([^"]+)"/.exec(mgM[2] || '');
        const idx = commits.length;
        commits.push({
          idx,
          branch: current,
          parent: branchTips.get(current),
          mergeParent: branchTips.has(fromBranch) ? branchTips.get(fromBranch) : -1,
          id: idM ? idM[1] : ('M' + (idx + 1)),
          tag: tagM ? tagM[1] : ''
        });
        branchTips.set(current, idx);
        continue;
      }
      if (/^commit\b/i.test(line)) {
        const idM = /id:\s*"([^"]+)"/.exec(line);
        const tagM = /tag:\s*"([^"]+)"/.exec(line);
        const idx = commits.length;
        commits.push({
          idx,
          branch: current,
          parent: branchTips.get(current),
          mergeParent: -1,
          id: idM ? idM[1] : ('c' + (idx + 1)),
          tag: tagM ? tagM[1] : ''
        });
        branchTips.set(current, idx);
      }
    }

    if (commits.length === 0)
      return errorFallback('No commits found in gitGraph.', src);

    const leftPad = 94;
    const stepX = 62;
    const laneH = 44;
    const topY = 34;
    const svgW = Math.max(300, leftPad + commits.length * stepX + 32);
    const svgH = topY + branches.length * laneH + 20;

    const laneY = b => topY + branches.indexOf(b) * laneH;
    const commitX = idx => leftPad + idx * stepX;
    let body = '';

    // Branch rails & labels
    for (let bi = 0; bi < branches.length; ++bi) {
      const y = topY + bi * laneH;
      const col = PALETTE[bi % PALETTE.length];
      body += '<rect x="10" y="' + (y - 10) + '" width="70" height="20" rx="10" fill="' + PALETTE_SOFT[bi % PALETTE_SOFT.length] + '" stroke="' + col + '" stroke-width="1.2"/>' +
        '<text x="45" y="' + (y + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' + esc(trimText(branches[bi], 10)) + '</text>' +
        '<line x1="' + leftPad + '" y1="' + y + '" x2="' + (svgW - 20) + '" y2="' + y + '" stroke="' + col + '" stroke-opacity="0.28" stroke-width="2"/>';
    }

    // Commit links
    for (const c of commits) {
      const cx = commitX(c.idx);
      const cy = laneY(c.branch);
      const col = PALETTE[branches.indexOf(c.branch) % PALETTE.length];
      if (c.parent >= 0) {
        const p = commits[c.parent];
        const px = commitX(p.idx);
        const py = laneY(p.branch);
        if (py === cy) {
          body += '<line x1="' + px + '" y1="' + py + '" x2="' + cx + '" y2="' + cy + '" stroke="' + col + '" stroke-width="2.5"/>';
        } else {
          body += '<path d="M ' + px + ' ' + py + ' C ' + ((px + cx) / 2) + ' ' + py + ', ' + ((px + cx) / 2) + ' ' + cy + ', ' + cx + ' ' + cy + '" fill="none" stroke="' + col + '" stroke-width="2.2"/>';
        }
      }
      if (c.mergeParent >= 0) {
        const mp = commits[c.mergeParent];
        const mpx = commitX(mp.idx);
        const mpy = laneY(mp.branch);
        const mcol = PALETTE[branches.indexOf(mp.branch) % PALETTE.length];
        body += '<path d="M ' + mpx + ' ' + mpy + ' C ' + ((mpx + cx) / 2) + ' ' + mpy + ', ' + ((mpx + cx) / 2) + ' ' + cy + ', ' + cx + ' ' + cy + '" fill="none" stroke="' + mcol + '" stroke-width="2" stroke-dasharray="4,3"/>';
      }
    }

    // Commit nodes & labels
    for (const c of commits) {
      const cx = commitX(c.idx);
      const cy = laneY(c.branch);
      const col = PALETTE[branches.indexOf(c.branch) % PALETTE.length];
      body += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (c.mergeParent >= 0 ? 8 : 6.5) + '" fill="' + (c.mergeParent >= 0 ? '#ffffff' : col) + '" stroke="' + col + '" stroke-width="2.4"/>' +
        '<text x="' + cx + '" y="' + (cy + 19) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="9.5" fill="#334155">' + esc(trimText(c.id, 9)) + '</text>';
      if (c.tag) {
        const tw = Math.max(28, c.tag.length * 6.2 + 10);
        body += '<rect x="' + (cx - tw / 2) + '" y="' + (cy - 24) + '" width="' + tw + '" height="14" rx="3" fill="#fef08a" stroke="#ca8a04"/>' +
          '<text x="' + cx + '" y="' + (cy - 14) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9" font-weight="600" fill="#713f12">' + esc(c.tag) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'gitGraph', body);
  }

  // -------------------------------------------------------------------------
  // 10. Timeline renderer
  // -------------------------------------------------------------------------
  function renderTimeline(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    const periods = [];
    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      if (/^section\s+/i.test(line))
        continue;
      if (line.startsWith(':') && periods.length > 0) {
        periods[periods.length - 1].events.push(line.slice(1).trim());
        continue;
      }
      const parts = line.split(':').map(s => s.trim()).filter(Boolean);
      if (parts.length >= 1) {
        periods.push({ label: parts[0], events: parts.slice(1) });
      }
    }

    if (periods.length === 0)
      return errorFallback('No timeline periods found.', src);

    const colW = 136;
    const gap = 18;
    const padX = 24;
    const topY = title ? 44 : 22;
    const maxEvents = Math.max(1, ...periods.map(p => p.events.length));
    const svgW = Math.max(320, padX * 2 + periods.length * colW + Math.max(0, periods.length - 1) * gap);
    const svgH = topY + 46 + maxEvents * 34 + 20;

    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';

    const spineY = topY + 18;
    body += '<line x1="' + padX + '" y1="' + spineY + '" x2="' + (svgW - padX) + '" y2="' + spineY + '" stroke="#94a3b8" stroke-width="2.5"/>';

    for (let i = 0; i < periods.length; ++i) {
      const p = periods[i];
      const x = padX + i * (colW + gap);
      const cx = x + colW / 2;
      const col = PALETTE[i % PALETTE.length];
      const soft = PALETTE_SOFT[i % PALETTE_SOFT.length];
      body += '<rect x="' + x + '" y="' + topY + '" width="' + colW + '" height="34" rx="6" fill="' + col + '"/>' +
        '<text x="' + cx + '" y="' + (topY + 21) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">' + esc(trimText(p.label, 18)) + '</text>';
      for (let ei = 0; ei < p.events.length; ++ei) {
        const ey = topY + 46 + ei * 34;
        body += '<rect x="' + x + '" y="' + ey + '" width="' + colW + '" height="26" rx="4" fill="' + soft + '" stroke="' + col + '" stroke-width="1"/>' +
          '<text x="' + cx + '" y="' + (ey + 17) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#0f172a">' + esc(trimText(p.events[ei], 20)) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'timeline', body);
  }

  // -------------------------------------------------------------------------
  // 11. XY Chart renderer (xychart-beta)
  // -------------------------------------------------------------------------
  function renderXyChart(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    let xLabels = [];
    let yTitle = '';
    let yMin = null;
    let yMax = null;
    const bars = [];
    const lineSeries = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+"?([^"]+)"?$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      const xm = /^x-axis\s+(?:"[^"]*"\s*)?\[([^\]]+)\]$/i.exec(line);
      if (xm) {
        xLabels = xm[1].split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
        continue;
      }
      const ym = /^y-axis\s+(?:"([^"]*)"\s*)?(?:(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?))?$/i.exec(line);
      if (ym) {
        if (ym[1]) yTitle = ym[1];
        if (ym[2] !== undefined) yMin = parseFloat(ym[2]);
        if (ym[3] !== undefined) yMax = parseFloat(ym[3]);
        continue;
      }
      const bm = /^bar\s+\[([^\]]+)\]$/i.exec(line);
      if (bm) {
        bars.push(bm[1].split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v)));
        continue;
      }
      const lm = /^line\s+\[([^\]]+)\]$/i.exec(line);
      if (lm) {
        lineSeries.push(lm[1].split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v)));
      }
    }

    const allVals = [].concat(...bars, ...lineSeries);
    if (allVals.length === 0)
      return errorFallback('No bar or line data found in XY chart.', src);

    const count = Math.max(xLabels.length, ...bars.map(b => b.length), ...lineSeries.map(l => l.length));
    if (xLabels.length === 0)
      xLabels = Array.from({ length: count }, (_, idx) => String(idx + 1));
    if (yMin === null) yMin = Math.min(0, ...allVals);
    if (yMax === null) yMax = Math.max(...allVals) * 1.1 || 10;
    if (yMax <= yMin) yMax = yMin + 10;

    const svgW = 480;
    const svgH = 260;
    const left = 58;
    const right = 24;
    const top = title ? 40 : 22;
    const bottom = 38;
    const plotW = svgW - left - right;
    const plotH = svgH - top - bottom;
    const mapY = v => top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';
    if (yTitle)
      body += '<text x="16" y="' + (top + plotH / 2) + '" text-anchor="middle" transform="rotate(-90 16 ' + (top + plotH / 2) + ')" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#475569">' + esc(yTitle) + '</text>';

    for (let t = 0; t <= 4; ++t) {
      const val = yMin + (t / 4) * (yMax - yMin);
      const y = mapY(val);
      body += '<line x1="' + left + '" y1="' + y.toFixed(1) + '" x2="' + (left + plotW) + '" y2="' + y.toFixed(1) + '" stroke="#e2e8f0" stroke-width="1"/>' +
        '<text x="' + (left - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#64748b">' + Math.round(val * 10) / 10 + '</text>';
    }

    body += '<line x1="' + left + '" y1="' + top + '" x2="' + left + '" y2="' + (top + plotH) + '" stroke="#475569" stroke-width="1.4"/>' +
      '<line x1="' + left + '" y1="' + (top + plotH) + '" x2="' + (left + plotW) + '" y2="' + (top + plotH) + '" stroke="#475569" stroke-width="1.4"/>';

    const slotW = plotW / Math.max(1, count);
    for (let i = 0; i < count; ++i) {
      const cx = left + (i + 0.5) * slotW;
      body += '<text x="' + cx.toFixed(1) + '" y="' + (top + plotH + 16) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#334155">' + esc(trimText(xLabels[i] || '', 10)) + '</text>';
    }

    // Bars
    for (let bi = 0; bi < bars.length; ++bi) {
      const series = bars[bi];
      const bw = Math.min(34, (slotW * 0.62) / bars.length);
      const col = PALETTE[bi % PALETTE.length];
      for (let i = 0; i < series.length; ++i) {
        const yVal = mapY(series[i]);
        const yZero = mapY(Math.max(yMin, 0));
        const x = left + (i + 0.5) * slotW - (bars.length * bw) / 2 + bi * bw;
        body += '<rect x="' + x.toFixed(1) + '" y="' + Math.min(yVal, yZero).toFixed(1) + '" width="' + bw.toFixed(1) +
          '" height="' + Math.max(2, Math.abs(yZero - yVal)).toFixed(1) + '" rx="2" fill="' + col + '" fill-opacity="0.78"/>';
      }
    }

    // Line series
    for (let li = 0; li < lineSeries.length; ++li) {
      const series = lineSeries[li];
      const col = PALETTE[(bars.length + li + 1) % PALETTE.length];
      const pts = series.map((v, i) => (left + (i + 0.5) * slotW).toFixed(1) + ',' + mapY(v).toFixed(1));
      body += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2.4"/>';
      for (let i = 0; i < series.length; ++i) {
        const cx = left + (i + 0.5) * slotW;
        const cy = mapY(series[i]);
        body += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.8" fill="#ffffff" stroke="' + col + '" stroke-width="2"/>';
      }
    }

    return svgWrap(svgW, svgH, 'xychart', body);
  }

  // -------------------------------------------------------------------------
  // 12. Quadrant Chart renderer
  // -------------------------------------------------------------------------
  function renderQuadrant(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    let xLow = 'Low', xHigh = 'High', yLow = 'Low', yHigh = 'High';
    const qLabels = ['', '', '', ''];
    const points = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^title\s+(.+)$/i.exec(line))) { title = m[1].trim(); continue; }
      if ((m = /^x-axis\s+(.+?)\s*-->\s*(.+)$/i.exec(line))) { xLow = m[1].trim(); xHigh = m[2].trim(); continue; }
      if ((m = /^y-axis\s+(.+?)\s*-->\s*(.+)$/i.exec(line))) { yLow = m[1].trim(); yHigh = m[2].trim(); continue; }
      if ((m = /^quadrant-([1-4])\s+(.+)$/i.exec(line))) { qLabels[parseInt(m[1], 10) - 1] = m[2].trim(); continue; }
      if ((m = /^(.+?):\s*\[\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\]$/.exec(line))) {
        const x = Math.max(0, Math.min(1, parseFloat(m[2])));
        const y = Math.max(0, Math.min(1, parseFloat(m[3])));
        if (!isNaN(x) && !isNaN(y))
          points.push({ label: m[1].trim(), x, y });
      }
    }

    if (points.length === 0 && !qLabels.some(Boolean))
      return errorFallback('No quadrants or points found in quadrantChart.', src);

    const svgW = 420;
    const svgH = 320;
    const left = 54;
    const top = title ? 40 : 24;
    const sizeW = 330;
    const sizeH = 230;
    const midX = left + sizeW / 2;
    const midY = top + sizeH / 2;

    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';

    // 4 quadrant fills: Q2 (top-left), Q1 (top-right), Q3 (bottom-left), Q4 (bottom-right)
    body += '<rect x="' + left + '" y="' + top + '" width="' + (sizeW / 2) + '" height="' + (sizeH / 2) + '" fill="#eff6ff" stroke="#cbd5e1"/>' +
      '<rect x="' + midX + '" y="' + top + '" width="' + (sizeW / 2) + '" height="' + (sizeH / 2) + '" fill="#ecfdf5" stroke="#cbd5e1"/>' +
      '<rect x="' + left + '" y="' + midY + '" width="' + (sizeW / 2) + '" height="' + (sizeH / 2) + '" fill="#fef2f2" stroke="#cbd5e1"/>' +
      '<rect x="' + midX + '" y="' + midY + '" width="' + (sizeW / 2) + '" height="' + (sizeH / 2) + '" fill="#fffbeb" stroke="#cbd5e1"/>';

    const qPos = [
      [midX + sizeW / 4, top + 16],       // Q1 top-right
      [left + sizeW / 4, top + 16],       // Q2 top-left
      [left + sizeW / 4, midY + 16],      // Q3 bottom-left
      [midX + sizeW / 4, midY + 16]       // Q4 bottom-right
    ];
    for (let qi = 0; qi < 4; ++qi) {
      if (qLabels[qi])
        body += '<text x="' + qPos[qi][0] + '" y="' + qPos[qi][1] + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#475569">' + esc(qLabels[qi]) + '</text>';
    }

    body += '<text x="' + (left + 4) + '" y="' + (top + sizeH + 18) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#475569">' + esc(xLow) + '</text>' +
      '<text x="' + (left + sizeW - 4) + '" y="' + (top + sizeH + 18) + '" text-anchor="end" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#475569">' + esc(xHigh) + '</text>' +
      '<text x="16" y="' + (top + sizeH - 4) + '" transform="rotate(-90 16 ' + (top + sizeH - 4) + ')" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#475569">' + esc(yLow) + '</text>' +
      '<text x="16" y="' + (top + 4) + '" text-anchor="end" transform="rotate(-90 16 ' + (top + 4) + ')" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#475569">' + esc(yHigh) + '</text>';

    for (let pi = 0; pi < points.length; ++pi) {
      const pt = points[pi];
      const px = left + pt.x * sizeW;
      const py = top + (1 - pt.y) * sizeH;
      const col = PALETTE[pi % PALETTE.length];
      body += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="5.5" fill="' + col + '" stroke="#ffffff" stroke-width="1.5"/>' +
        '<text x="' + px.toFixed(1) + '" y="' + (py - 9).toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" font-weight="600" fill="#0f172a">' + esc(trimText(pt.label, 18)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'quadrant', body);
  }

  // -------------------------------------------------------------------------
  // 13. C4 Diagram renderer
  // -------------------------------------------------------------------------
  function splitCallArgs(argStr) {
    const args = [];
    let cur = '';
    let quote = '';
    for (let i = 0; i < argStr.length; ++i) {
      const ch = argStr[i];
      if (quote) {
        if (ch === quote) quote = '';
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ',') {
        args.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) args.push(cur.trim());
    return args;
  }

  function renderC4(src) {
    const fm = stripMermaidFrontmatter(src);
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = fm.title || '';
    const nodes = [];
    const nMap = new Map();
    const rels = [];
    const boundaries = [];
    const bStack = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      if (line === '}') { bStack.pop(); continue; }
      const bm = /^(?:Enterprise_Boundary|System_Boundary|Container_Boundary|Boundary)\s*\(([^)]+)\)/i.exec(line);
      if (bm) {
        const a = splitCallArgs(bm[1]);
        const b = { id: a[0] || ('b' + boundaries.length), label: a[1] || a[0] || 'Boundary' };
        boundaries.push(b);
        bStack.push(b);
        continue;
      }
      const nm = /^(Person|Person_Ext|System|System_Ext|SystemDb|Container|Container_Ext|ContainerDb|Component|Component_Ext)\s*\(([^)]+)\)/i.exec(line);
      if (nm) {
        const kind = nm[1];
        const a = splitCallArgs(nm[2]);
        const id = a[0] || ('n' + nodes.length);
        const label = (a[1] || id).replace(/<br\s*\/?>/gi, ' ');
        const desc = (a[a.length > 3 ? 3 : 2] || '').replace(/<br\s*\/?>/gi, ' ');
        const node = { id, kind, label, desc, boundary: bStack.length ? bStack[bStack.length - 1].id : null };
        nMap.set(id, node);
        nodes.push(node);
        continue;
      }
      const rm = /^(?:Rel|BiRel|Rel_D|Rel_U|Rel_L|Rel_R|Rel_Back)\s*\(([^)]+)\)/i.exec(line);
      if (rm) {
        const a = splitCallArgs(rm[1]);
        if (a.length >= 2)
          rels.push({ from: a[0], to: a[1], label: a[2] || '', tech: a[3] || '' });
      }
    }

    if (nodes.length === 0)
      return errorFallback('No C4 elements found.', src);

    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(nodes.length))));
    const cardW = 166;
    const cardH = 74;
    const gapX = 52;
    const gapY = 58;
    const padX = 36;
    const topY = title ? 48 : 26;

    for (let i = 0; i < nodes.length; ++i) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      nodes[i].x = padX + c * (cardW + gapX);
      nodes[i].y = topY + r * (cardH + gapY);
      nodes[i].cx = nodes[i].x + cardW / 2;
      nodes[i].cy = nodes[i].y + cardH / 2;
    }

    const rows = Math.ceil(nodes.length / cols);
    const svgW = Math.max(360, padX * 2 + Math.min(cols, nodes.length) * cardW + Math.max(0, Math.min(cols, nodes.length) - 1) * gapX);
    const svgH = topY + rows * cardH + Math.max(0, rows - 1) * gapY + 30;
    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';

    for (const b of boundaries) {
      const members = nodes.filter(n => n.boundary === b.id);
      if (!members.length) continue;
      const minX = Math.min(...members.map(n => n.x)) - 14;
      const maxX = Math.max(...members.map(n => n.x + cardW)) + 14;
      const minY = Math.min(...members.map(n => n.y)) - 22;
      const maxY = Math.max(...members.map(n => n.y + cardH)) + 14;
      body += '<rect x="' + minX + '" y="' + minY + '" width="' + (maxX - minX) + '" height="' + (maxY - minY) +
        '" rx="6" fill="rgba(59,130,246,0.05)" stroke="#64748b" stroke-width="1.3" stroke-dasharray="6,4"/>' +
        '<text x="' + (minX + 8) + '" y="' + (minY + 14) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#475569">' + esc(b.label) + '</text>';
    }

    for (const rel of rels) {
      const a = nMap.get(rel.from);
      const b = nMap.get(rel.to);
      if (!a || !b) continue;
      body += '<line x1="' + a.cx + '" y1="' + a.cy + '" x2="' + b.cx + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#mm-arrow)"/>';
      const lbl = rel.label + (rel.tech ? ' [' + rel.tech + ']' : '');
      if (lbl) {
        const mx = (a.cx + b.cx) / 2;
        const my = (a.cy + b.cy) / 2;
        const lw = Math.max(40, lbl.length * 5.8 + 12);
        body += '<rect x="' + (mx - lw / 2) + '" y="' + (my - 9) + '" width="' + lw + '" height="17" rx="3" fill="#ffffff" stroke="#cbd5e1"/>' +
          '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#334155">' + esc(trimText(lbl, 26)) + '</text>';
      }
    }

    for (const n of nodes) {
      const isExt = /_Ext$/i.test(n.kind);
      const isPerson = /^Person/i.test(n.kind);
      const fill = isExt ? '#64748b' : (isPerson ? '#08427b' : '#1168bd');
      const stroke = isExt ? '#475569' : '#073b6e';
      body += '<rect x="' + n.x + '" y="' + n.y + '" width="' + cardW + '" height="' + cardH + '" rx="' + (isPerson ? 14 : 6) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.4"/>' +
        '<text x="' + n.cx + '" y="' + (n.y + 18) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9" fill="#cbd5e1">&lt;&lt;' + esc(n.kind) + '&gt;&gt;</text>' +
        '<text x="' + n.cx + '" y="' + (n.y + 36) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">' + esc(trimText(n.label, 22)) + '</text>' +
        (n.desc ? '<text x="' + n.cx + '" y="' + (n.y + 56) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#e2e8f0">' + esc(trimText(n.desc, 26)) + '</text>' : '');
    }

    return svgWrap(svgW, svgH, 'c4', body);
  }

  // -------------------------------------------------------------------------
  // 14. Ishikawa (Fishbone) Diagram renderer
  // -------------------------------------------------------------------------
  function renderIshikawa(src) {
    const lines = cleanLines(src);
    const items = [];
    for (let i = 1; i < lines.length; ++i) {
      const raw = lines[i];
      if (!raw.trim()) continue;
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 4;
        else break;
      }
      items.push({ indent, label: raw.trim(), children: [] });
    }
    if (items.length === 0)
      return errorFallback('No effect or causes found in Ishikawa diagram.', src);

    const root = items[0];
    const stack = [root];
    for (let i = 1; i < items.length; ++i) {
      const node = items[i];
      while (stack.length > 1 && stack[stack.length - 1].indent >= node.indent)
        stack.pop();
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    }

    const cats = root.children;
    const pairs = Math.max(1, Math.ceil(cats.length / 2));
    const colGap = 155;
    const headW = 128;
    const svgW = Math.max(460, 80 + pairs * colGap + headW + 30);
    const svgH = 310;
    const spineY = svgH / 2;
    const headX = svgW - headW - 18;
    let body = '';

    // Main horizontal spine
    body += '<line x1="28" y1="' + spineY + '" x2="' + headX + '" y2="' + spineY + '" stroke="#1e293b" stroke-width="2.6" marker-end="url(#mm-arrow)"/>' +
      '<rect x="' + headX + '" y="' + (spineY - 24) + '" width="' + headW + '" height="48" rx="8" fill="#1d4ed8" stroke="#1e40af" stroke-width="1.6"/>' +
      '<text x="' + (headX + headW / 2) + '" y="' + (spineY + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">' + esc(trimText(root.label, 18)) + '</text>';

    for (let ci = 0; ci < cats.length; ++ci) {
      const cat = cats[ci];
      const isTop = ci % 2 === 0;
      const slot = Math.floor(ci / 2);
      const joinX = headX - 36 - (pairs - 1 - slot) * colGap;
      const tipX = joinX - 58;
      const tipY = isTop ? 36 : (svgH - 36);
      const col = PALETTE[ci % PALETTE.length];
      body += '<line x1="' + tipX + '" y1="' + tipY + '" x2="' + joinX + '" y2="' + spineY + '" stroke="' + col + '" stroke-width="2"/>' +
        '<rect x="' + (tipX - 52) + '" y="' + (isTop ? 12 : svgH - 34) + '" width="104" height="22" rx="4" fill="' + PALETTE_SOFT[ci % PALETTE_SOFT.length] + '" stroke="' + col + '" stroke-width="1.3"/>' +
        '<text x="' + tipX + '" y="' + (isTop ? 27 : svgH - 19) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#0f172a">' + esc(trimText(cat.label, 15)) + '</text>';

      const causes = cat.children.slice(0, 4);
      for (let ki = 0; ki < causes.length; ++ki) {
        const t = (ki + 1) / (causes.length + 1);
        const rx = tipX + (joinX - tipX) * t;
        const ry = tipY + (spineY - tipY) * t;
        body += '<line x1="' + (rx - 52) + '" y1="' + ry.toFixed(1) + '" x2="' + rx.toFixed(1) + '" y2="' + ry.toFixed(1) + '" stroke="#64748b" stroke-width="1.2"/>' +
          '<text x="' + (rx - 55) + '" y="' + (ry + 3).toFixed(1) + '" text-anchor="end" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#334155">' + esc(trimText(causes[ki].label, 18)) + '</text>';
      }
    }

    return svgWrap(svgW, svgH, 'ishikawa', body);
  }

  // -------------------------------------------------------------------------
  // 15. Kanban Board renderer
  // -------------------------------------------------------------------------
  function renderKanban(src) {
    const lines = cleanLines(src);
    const cols = [];
    let colIndent = null;
    for (let i = 1; i < lines.length; ++i) {
      const raw = lines[i];
      if (!raw.trim()) continue;
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 2;
        else break;
      }
      const trimmed = raw.trim();
      const metaM = /@\{([^}]*)\}/.exec(trimmed);
      const metaStr = metaM ? metaM[1] : '';
      const clean = trimmed.replace(/@\{[^}]*\}/, '').trim();
      const nm = /^([A-Za-z0-9_-]+)\[([^\]]+)\]$/.exec(clean);
      const label = nm ? nm[2].trim() : clean;
      if (colIndent === null || indent <= colIndent) {
        colIndent = indent;
        cols.push({ title: label, cards: [] });
      } else if (cols.length > 0) {
        const prioM = /priority\s*:\s*['"]([^'"]+)['"]/i.exec(metaStr);
        const assignM = /assigned\s*:\s*['"]([^'"]+)['"]/i.exec(metaStr);
        cols[cols.length - 1].cards.push({
          title: label,
          priority: prioM ? prioM[1] : '',
          assigned: assignM ? assignM[1] : ''
        });
      }
    }

    if (cols.length === 0)
      return errorFallback('No columns found in Kanban diagram.', src);

    const colW = 166;
    const gap = 14;
    const pad = 16;
    const maxCards = Math.max(1, ...cols.map(c => c.cards.length));
    const cardH = 48;
    const svgW = Math.max(300, pad * 2 + cols.length * colW + Math.max(0, cols.length - 1) * gap);
    const svgH = 60 + maxCards * (cardH + 10) + 18;
    let body = '';

    for (let ci = 0; ci < cols.length; ++ci) {
      const c = cols[ci];
      const x = pad + ci * (colW + gap);
      const accent = PALETTE[ci % PALETTE.length];
      body += '<rect x="' + x + '" y="14" width="' + colW + '" height="' + (svgH - 28) + '" rx="6" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1"/>' +
        '<rect x="' + x + '" y="14" width="' + colW + '" height="28" rx="6" fill="' + accent + '"/>' +
        '<text x="' + (x + colW / 2) + '" y="32" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">' + esc(trimText(c.title, 20)) + ' (' + c.cards.length + ')</text>';
      for (let ki = 0; ki < c.cards.length; ++ki) {
        const card = c.cards[ki];
        const cy = 50 + ki * (cardH + 10);
        const pCol = /high/i.test(card.priority) ? '#ef4444' : (/low/i.test(card.priority) ? '#10b981' : '#3b82f6');
        body += '<rect x="' + (x + 8) + '" y="' + cy + '" width="' + (colW - 16) + '" height="' + cardH + '" rx="4" fill="#ffffff" stroke="#cbd5e1"/>' +
          '<rect x="' + (x + 8) + '" y="' + cy + '" width="4" height="' + cardH + '" rx="2" fill="' + pCol + '"/>' +
          '<text x="' + (x + 18) + '" y="' + (cy + 18) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' + esc(trimText(card.title, 20)) + '</text>';
        if (card.assigned || card.priority) {
          const metaTxt = [card.priority, card.assigned ? '@' + card.assigned : ''].filter(Boolean).join(' \u00B7 ');
          body += '<text x="' + (x + 18) + '" y="' + (cy + 36) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#64748b">' + esc(trimText(metaTxt, 22)) + '</text>';
        }
      }
    }

    return svgWrap(svgW, svgH, 'kanban', body);
  }

  // -------------------------------------------------------------------------
  // 16. User Journey renderer
  // -------------------------------------------------------------------------
  function renderJourney(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = 'User Journey';
    const sections = [];
    let curSec = null;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      const sm = /^section\s+(.+)$/i.exec(line);
      if (sm) {
        curSec = { name: sm[1].trim(), steps: [] };
        sections.push(curSec);
        continue;
      }
      const parts = line.split(':').map(s => s.trim());
      if (parts.length >= 2) {
        if (!curSec) {
          curSec = { name: 'Journey', steps: [] };
          sections.push(curSec);
        }
        const score = Math.max(1, Math.min(5, parseInt(parts[1], 10) || 3));
        curSec.steps.push({ task: parts[0], score, actors: parts[2] || '' });
      }
    }

    const totalSteps = sections.reduce((s, sec) => s + sec.steps.length, 0);
    if (totalSteps === 0)
      return errorFallback('No steps found in User Journey diagram.', src);

    const stepW = 124;
    const gap = 14;
    const padX = 24;
    const topY = 44;
    const svgW = Math.max(360, padX * 2 + totalSteps * stepW + Math.max(0, totalSteps - 1) * gap);
    const svgH = 216;
    const scoreColors = ['#ef4444', '#f97316', '#eab308', '#14b8a6', '#22c55e'];
    const scoreFaces = ['\uD83D\uDE1F', '\uD83D\uDE15', '\uD83D\uDE10', '\uD83D\uDE42', '\uD83D\uDE04'];

    let body = '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';
    let stepIdx = 0;
    for (let si = 0; si < sections.length; ++si) {
      const sec = sections[si];
      if (!sec.steps.length) continue;
      const sx = padX + stepIdx * (stepW + gap);
      const sw = sec.steps.length * stepW + Math.max(0, sec.steps.length - 1) * gap;
      const col = PALETTE[si % PALETTE.length];
      body += '<rect x="' + sx + '" y="' + topY + '" width="' + sw + '" height="24" rx="4" fill="' + col + '"/>' +
        '<text x="' + (sx + sw / 2) + '" y="' + (topY + 16) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="700" fill="#ffffff">' + esc(trimText(sec.name, 22)) + '</text>';
      for (const st of sec.steps) {
        const x = padX + stepIdx * (stepW + gap);
        const y = topY + 34 + (5 - st.score) * 14;
        const sc = scoreColors[st.score - 1];
        body += '<rect x="' + x + '" y="' + y + '" width="' + stepW + '" height="54" rx="5" fill="#ffffff" stroke="' + sc + '" stroke-width="1.8"/>' +
          '<text x="' + (x + stepW / 2) + '" y="' + (y + 18) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' + esc(trimText(st.task, 16)) + '</text>' +
          '<text x="' + (x + stepW / 2) + '" y="' + (y + 34) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" fill="' + sc + '">' + scoreFaces[st.score - 1] + ' ' + st.score + '/5</text>' +
          (st.actors ? '<text x="' + (x + stepW / 2) + '" y="' + (y + 47) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9" fill="#64748b">' + esc(trimText(st.actors, 18)) + '</text>' : '');
        ++stepIdx;
      }
    }

    return svgWrap(svgW, svgH, 'journey', body);
  }

  // -------------------------------------------------------------------------
  // 17. Requirement Diagram renderer
  // -------------------------------------------------------------------------
  function renderRequirement(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const items = [];
    const map = new Map();
    const rels = [];
    let cur = null;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      if (cur) {
        if (line === '}') { cur = null; continue; }
        const kv = /^([A-Za-z]+)\s*:\s*(.+)$/.exec(line);
        if (kv) cur.props[kv[1].toLowerCase()] = kv[2].trim();
        continue;
      }
      const openM = /^(requirement|functionalRequirement|interfaceRequirement|performanceRequirement|physicalRequirement|designConstraint|element)\s+([A-Za-z0-9_-]+)\s*\{$/i.exec(line);
      if (openM) {
        cur = { kind: openM[1], name: openM[2], props: {} };
        map.set(cur.name, cur);
        items.push(cur);
        continue;
      }
      const relM = /^([A-Za-z0-9_-]+)\s*-\s*([A-Za-z]+)\s*->\s*([A-Za-z0-9_-]+)$/.exec(line);
      if (relM)
        rels.push({ from: relM[1], label: relM[2], to: relM[3] });
    }

    if (items.length === 0)
      return errorFallback('No requirements or elements found.', src);

    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(items.length))));
    const w = 186;
    const h = 84;
    const gapX = 56;
    const gapY = 54;
    const pad = 28;

    for (let i = 0; i < items.length; ++i) {
      items[i].x = pad + (i % cols) * (w + gapX);
      items[i].y = pad + Math.floor(i / cols) * (h + gapY);
      items[i].cx = items[i].x + w / 2;
      items[i].cy = items[i].y + h / 2;
    }

    const rows = Math.ceil(items.length / cols);
    const svgW = Math.max(320, pad * 2 + Math.min(cols, items.length) * w + Math.max(0, Math.min(cols, items.length) - 1) * gapX);
    const svgH = pad * 2 + rows * h + Math.max(0, rows - 1) * gapY;
    let body = '';

    for (const r of rels) {
      const a = map.get(r.from);
      const b = map.get(r.to);
      if (!a || !b) continue;
      body += '<line x1="' + a.cx + '" y1="' + a.cy + '" x2="' + b.cx + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#mm-arrow)"/>' +
        '<rect x="' + ((a.cx + b.cx) / 2 - 36) + '" y="' + ((a.cy + b.cy) / 2 - 9) + '" width="72" height="17" rx="3" fill="#ffffff" stroke="#cbd5e1"/>' +
        '<text x="' + ((a.cx + b.cx) / 2) + '" y="' + ((a.cy + b.cy) / 2 + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#1e293b">&lt;&lt;' + esc(r.label) + '&gt;&gt;</text>';
    }

    for (const it of items) {
      const isEl = it.kind.toLowerCase() === 'element';
      const stroke = isEl ? '#0f766e' : '#7c3aed';
      const hdrFill = isEl ? '#ccfbf1' : '#ede9fe';
      body += '<rect x="' + it.x + '" y="' + it.y + '" width="' + w + '" height="' + h + '" rx="5" fill="#ffffff" stroke="' + stroke + '" stroke-width="1.5"/>' +
        '<rect x="' + it.x + '" y="' + it.y + '" width="' + w + '" height="30" rx="5" fill="' + hdrFill + '"/>' +
        '<text x="' + it.cx + '" y="' + (it.y + 12) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="8.5" fill="#475569">&lt;&lt;' + esc(it.kind) + '&gt;&gt;</text>' +
        '<text x="' + it.cx + '" y="' + (it.y + 25) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="700" fill="#0f172a">' + esc(trimText(it.name, 22)) + '</text>';
      const line1 = it.props.id ? ('ID: ' + it.props.id + (it.props.risk ? ' | Risk: ' + it.props.risk : '')) : (it.props.type ? 'Type: ' + it.props.type : '');
      const line2 = it.props.text || it.props.verifymethod || '';
      if (line1)
        body += '<text x="' + (it.x + 8) + '" y="' + (it.y + 48) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#334155">' + esc(trimText(line1, 28)) + '</text>';
      if (line2)
        body += '<text x="' + (it.x + 8) + '" y="' + (it.y + 66) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#475569">' + esc(trimText(line2, 28)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'requirement', body);
  }

  // -------------------------------------------------------------------------
  // 18. Radar Chart renderer
  // -------------------------------------------------------------------------
  function renderRadar(src) {
    const fm = stripMermaidFrontmatter(src);
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = fm.title || '';
    const axes = [];
    const curves = [];
    let minVal = 0;
    let maxVal = null;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^title\s+"?([^"]+)"?$/i.exec(line))) { title = m[1].trim(); continue; }
      if ((m = /^min\s+(-?\d+(?:\.\d+)?)$/i.exec(line))) { minVal = parseFloat(m[1]); continue; }
      if ((m = /^max\s+(-?\d+(?:\.\d+)?)$/i.exec(line))) { maxVal = parseFloat(m[1]); continue; }
      if (/^axis\s+/i.test(line)) {
        const rest = line.replace(/^axis\s+/i, '');
        const parts = rest.split(',');
        for (const p of parts) {
          const am = /([A-Za-z0-9_-]+)(?:\["([^"]+)"\])?/.exec(p.trim());
          if (am) axes.push(am[2] || am[1]);
        }
        continue;
      }
      if ((m = /^curve\s+[A-Za-z0-9_-]+(?:\["([^"]+)"\])?\s*\{([^}]+)\}/i.exec(line))) {
        const vals = m[2].split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v));
        if (vals.length) curves.push({ label: m[1] || ('Series ' + (curves.length + 1)), vals });
      }
    }

    if (axes.length < 3 || curves.length === 0)
      return errorFallback('Radar chart requires at least 3 axes and 1 curve.', src);

    const allV = [].concat(...curves.map(c => c.vals));
    if (maxVal === null) maxVal = Math.max(10, ...allV);
    if (maxVal <= minVal) maxVal = minVal + 10;

    const svgW = 440;
    const svgH = 300;
    const cx = 166;
    const cy = title ? 162 : 148;
    const r = 98;
    const n = axes.length;
    const th = THEMES[THEMES[activeThemeName] ? activeThemeName : 'default'];
    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="22" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="' + th.text + '">' + esc(title) + '</text>';

    // Concentric rings
    for (let ring = 1; ring <= 4; ++ring) {
      const rr = (r * ring) / 4;
      const pts = [];
      for (let i = 0; i < n; ++i) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        pts.push((cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1));
      }
      body += '<polygon points="' + pts.join(' ') + '" fill="none" stroke="#cbd5e1" stroke-width="1"/>';
    }

    // Spokes & axis labels
    for (let i = 0; i < n; ++i) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const x2 = cx + r * Math.cos(a);
      const y2 = cy + r * Math.sin(a);
      const lx = cx + (r + 18) * Math.cos(a);
      const ly = cy + (r + 16) * Math.sin(a) + 3;
      body += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#94a3b8" stroke-width="1"/>' +
        '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#1e293b">' + esc(trimText(axes[i], 14)) + '</text>';
    }

    // Curves & legend
    for (let ci = 0; ci < curves.length; ++ci) {
      const c = curves[ci];
      const col = PALETTE[ci % PALETTE.length];
      const pts = [];
      for (let i = 0; i < n; ++i) {
        const v = i < c.vals.length ? c.vals[i] : minVal;
        const frac = Math.max(0, Math.min(1, (v - minVal) / (maxVal - minVal)));
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        pts.push((cx + r * frac * Math.cos(a)).toFixed(1) + ',' + (cy + r * frac * Math.sin(a)).toFixed(1));
      }
      body += '<polygon points="' + pts.join(' ') + '" fill="' + col + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="2"/>';
      const ly = 56 + ci * 22;
      body += '<rect x="312" y="' + (ly - 10) + '" width="12" height="12" rx="2" fill="' + col + '"/>' +
        '<text x="330" y="' + ly + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" fill="#1e293b">' + esc(trimText(c.label, 14)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'radar', body);
  }

  // -------------------------------------------------------------------------
  // 19. Architecture Diagram renderer
  // -------------------------------------------------------------------------
  function renderArchitecture(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const groups = [];
    const services = [];
    const sMap = new Map();
    const edges = [];

    const iconGlyph = {
      cloud: '\u2601\uFE0F', database: '\uD83D\uDDC4\uFE0F', disk: '\uD83D\uDCBE',
      server: '\uD83D\uDDA5\uFE0F', internet: '\uD83C\uDF10'
    };

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^group\s+([A-Za-z0-9_-]+)(?:\(([^)]+)\))?\[([^\]]+)\]/i.exec(line))) {
        groups.push({ id: m[1], icon: (m[2] || 'cloud').toLowerCase(), label: m[3].trim() });
        continue;
      }
      if ((m = /^(?:service|junction)\s+([A-Za-z0-9_-]+)(?:\(([^)]+)\))?(?:\[([^\]]+)\])?(?:\s+in\s+([A-Za-z0-9_-]+))?/i.exec(line))) {
        const svc = { id: m[1], icon: (m[2] || 'server').toLowerCase(), label: (m[3] || m[1]).trim(), group: m[4] || null };
        sMap.set(svc.id, svc);
        services.push(svc);
        continue;
      }
      if ((m = /^([A-Za-z0-9_-]+):[LRTB]\s*(?:<--|--?>|--)\s*[LRTB]:([A-Za-z0-9_-]+)$/i.exec(line))) {
        edges.push({ from: m[1], to: m[2] });
      }
    }

    if (services.length === 0)
      return errorFallback('No services found in Architecture diagram.', src);

    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(services.length))));
    const w = 136;
    const h = 56;
    const gapX = 56;
    const gapY = 52;
    const padX = 36;
    const padY = 42;

    for (let i = 0; i < services.length; ++i) {
      services[i].x = padX + (i % cols) * (w + gapX);
      services[i].y = padY + Math.floor(i / cols) * (h + gapY);
      services[i].cx = services[i].x + w / 2;
      services[i].cy = services[i].y + h / 2;
    }

    const rows = Math.ceil(services.length / cols);
    const svgW = Math.max(320, padX * 2 + Math.min(cols, services.length) * w + Math.max(0, Math.min(cols, services.length) - 1) * gapX);
    const svgH = padY * 2 + rows * h + Math.max(0, rows - 1) * gapY;
    let body = '';

    for (const g of groups) {
      const members = services.filter(s => s.group === g.id);
      if (!members.length) continue;
      const minX = Math.min(...members.map(s => s.x)) - 16;
      const maxX = Math.max(...members.map(s => s.x + w)) + 16;
      const minY = Math.min(...members.map(s => s.y)) - 26;
      const maxY = Math.max(...members.map(s => s.y + h)) + 16;
      body += '<rect x="' + minX + '" y="' + minY + '" width="' + (maxX - minX) + '" height="' + (maxY - minY) +
        '" rx="8" fill="#eff6ff" stroke="#60a5fa" stroke-width="1.4" stroke-dasharray="6,3"/>' +
        '<text x="' + (minX + 10) + '" y="' + (minY + 16) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="700" fill="#1e40af">' +
        esc((iconGlyph[g.icon] || '\u2601\uFE0F') + ' ' + g.label) + '</text>';
    }

    for (const e of edges) {
      const a = sMap.get(e.from);
      const b = sMap.get(e.to);
      if (!a || !b) continue;
      body += '<line x1="' + a.cx + '" y1="' + a.cy + '" x2="' + b.cx + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.8"/>';
    }

    for (const s of services) {
      body += '<rect x="' + s.x + '" y="' + s.y + '" width="' + w + '" height="' + h + '" rx="6" fill="#ffffff" stroke="#0284c7" stroke-width="1.6"/>' +
        '<text x="' + s.cx + '" y="' + (s.y + 23) + '" text-anchor="middle" font-size="16">' + (iconGlyph[s.icon] || '\uD83D\uDDA5\uFE0F') + '</text>' +
        '<text x="' + s.cx + '" y="' + (s.y + 44) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="600" fill="#0f172a">' + esc(trimText(s.label, 18)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'architecture', body);
  }

  // -------------------------------------------------------------------------
  // 20. Sankey Diagram renderer
  // -------------------------------------------------------------------------
  function renderSankey(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const links = [];
    const nodes = [];
    const nMap = new Map();

    function ensure(name) {
      let n = nMap.get(name);
      if (!n) {
        n = { name, inFlow: 0, outFlow: 0, rank: 0 };
        nMap.set(name, n);
        nodes.push(n);
      }
      return n;
    }

    for (let i = 1; i < lines.length; ++i) {
      const parts = lines[i].split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
      if (parts.length >= 3) {
        const val = parseFloat(parts[2]);
        if (parts[0] && parts[1] && !isNaN(val) && val > 0) {
          const a = ensure(parts[0]);
          const b = ensure(parts[1]);
          a.outFlow += val;
          b.inFlow += val;
          links.push({ from: a, to: b, value: val });
        }
      }
    }

    if (links.length === 0)
      return errorFallback('No Source,Target,Value flows found in Sankey diagram.', src);

    // Compute layer ranks
    for (let pass = 0; pass < nodes.length; ++pass) {
      for (const l of links)
        if (l.to.rank <= l.from.rank) l.to.rank = l.from.rank + 1;
    }
    const maxRank = Math.max(...nodes.map(n => n.rank), 1);
    const layers = Array.from({ length: maxRank + 1 }, () => []);
    for (const n of nodes) layers[n.rank].push(n);

    const svgW = Math.max(460, 120 + (maxRank + 1) * 160);
    const svgH = 280;
    const padX = 96;
    const padY = 26;
    const usableH = svgH - padY * 2;
    const nodeW = 14;
    const colGap = (svgW - padX * 2 - nodeW) / Math.max(1, maxRank);

    for (let li = 0; li < layers.length; ++li) {
      const layer = layers[li];
      const totalV = layer.reduce((s, n) => s + Math.max(n.inFlow, n.outFlow), 0) || 1;
      const gap = 12;
      const avail = Math.max(40, usableH - Math.max(0, layer.length - 1) * gap);
      let y = padY;
      for (const n of layer) {
        n.x = padX + li * colGap;
        n.y = y;
        n.h = Math.max(14, (Math.max(n.inFlow, n.outFlow) / totalV) * avail);
        n.outCursor = n.y;
        n.inCursor = n.y;
        y += n.h + gap;
      }
    }

    let body = '';
    for (let i = 0; i < links.length; ++i) {
      const l = links[i];
      const col = PALETTE[nodes.indexOf(l.from) % PALETTE.length];
      const hFrom = Math.max(2, (l.value / Math.max(1, l.from.outFlow)) * l.from.h);
      const hTo = Math.max(2, (l.value / Math.max(1, l.to.inFlow)) * l.to.h);
      const y1 = l.from.outCursor + hFrom / 2;
      const y2 = l.to.inCursor + hTo / 2;
      l.from.outCursor += hFrom;
      l.to.inCursor += hTo;
      const x1 = l.from.x + nodeW;
      const x2 = l.to.x;
      const mx = (x1 + x2) / 2;
      const sw = Math.max(2, (hFrom + hTo) / 2);
      body += '<path d="M ' + x1 + ' ' + y1.toFixed(1) + ' C ' + mx + ' ' + y1.toFixed(1) + ', ' + mx + ' ' + y2.toFixed(1) + ', ' + x2 + ' ' + y2.toFixed(1) +
        '" fill="none" stroke="' + col + '" stroke-opacity="0.38" stroke-width="' + sw.toFixed(1) + '"/>';
    }

    for (let ni = 0; ni < nodes.length; ++ni) {
      const n = nodes[ni];
      const col = PALETTE[ni % PALETTE.length];
      body += '<rect x="' + n.x.toFixed(1) + '" y="' + n.y.toFixed(1) + '" width="' + nodeW + '" height="' + n.h.toFixed(1) + '" rx="2" fill="' + col + '"/>';
      const isRight = n.rank === maxRank;
      const lx = isRight ? (n.x + nodeW + 6) : (n.x - 6);
      const anchor = isRight ? 'start' : 'end';
      body += '<text x="' + lx.toFixed(1) + '" y="' + (n.y + n.h / 2 + 4).toFixed(1) + '" text-anchor="' + anchor + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' +
        esc(trimText(n.name, 14)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'sankey', body);
  }

  // -------------------------------------------------------------------------
  // 21. Packet Diagram renderer
  // -------------------------------------------------------------------------
  function parsePacketFields(src) {
    const fm = stripMermaidFrontmatter(src);
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = fm.title || '';
    const fields = [];
    let nextBit = 0;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      if (/^(?:style|classDef|class|linkStyle|click)\s+/i.test(line))
        continue;
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) {
        title = tm[1].trim().replace(/^["']|["']$/g, '');
        continue;
      }
      const rel = /^\+(\d+)\s*:\s*(?:"([^"]*)"|'([^']*)'|(.+))$/.exec(line);
      if (rel) {
        const count = parseInt(rel[1], 10);
        if (count > 0 && nextBit + count <= 4096) {
          const start = nextBit;
          const end = start + count - 1;
          const label = (rel[2] !== undefined ? rel[2] : (rel[3] !== undefined ? rel[3] : rel[4])).trim();
          const id = start === end ? String(start) : (start + '-' + end);
          fields.push({ id, start, end, label });
          nextBit = end + 1;
        }
        continue;
      }
      const abs = /^(\d+)(?:\s*-\s*(\d+))?\s*:\s*(?:"([^"]*)"|'([^']*)'|(.+))$/.exec(line);
      if (abs) {
        const start = parseInt(abs[1], 10);
        const end = abs[2] !== undefined ? parseInt(abs[2], 10) : start;
        if (end >= start && end < 4096) {
          const label = (abs[3] !== undefined ? abs[3] : (abs[4] !== undefined ? abs[4] : abs[5])).trim();
          const id = start === end ? String(start) : (start + '-' + end);
          fields.push({ id, start, end, label });
          nextBit = Math.max(nextBit, end + 1);
        }
      }
    }
    return { fm, lines, title, fields };
  }

  function renderPacket(src) {
    const parsed = parsePacketFields(src);
    const { fm, lines, title, fields } = parsed;
    if (fields.length === 0)
      return errorFallback('No bit fields found in Packet diagram.', src);

    const { styles } = parseNodeStyles(lines);
    const themeKey = THEMES[activeThemeName] ? activeThemeName : 'default';
    const th = THEMES[themeKey];

    const bitsPerRow = fm.bitsPerRow || 32;
    const showBits = fm.showBits !== false;
    const maxBit = Math.max(...fields.map(f => f.end), bitsPerRow - 1);
    const totalRows = Math.floor(maxBit / bitsPerRow) + 1;
    const padLeft = 42;
    const padRight = 20;
    const topY = title ? 44 : 20;
    const rulerH = showBits ? 22 : 6;
    const bitW = bitsPerRow <= 16 ? 26 : 16;
    const rowH = 44;
    const rowGap = 8;
    const svgW = padLeft + bitsPerRow * bitW + padRight;
    const svgH = topY + rulerH + totalRows * (rowH + rowGap) + 12;

    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="' + th.text + '">' + esc(title) + '</text>';

    if (showBits) {
      const step = bitsPerRow <= 16 ? 1 : 4;
      for (let b = 0; b < bitsPerRow; ++b) {
        const cx = padLeft + b * bitW + bitW / 2;
        const isMajor = (b % step === 0) || (b === bitsPerRow - 1);
        body += '<line x1="' + (padLeft + b * bitW) + '" y1="' + (topY + rulerH - (isMajor ? 6 : 3)) + '" x2="' + (padLeft + b * bitW) + '" y2="' + (topY + rulerH) + '" stroke="' + th.border + '" stroke-width="1"/>';
        if (isMajor)
          body += '<text x="' + cx + '" y="' + (topY + 11) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="9" fill="' + th.muted + '">' + b + '</text>';
      }
      body += '<line x1="' + (padLeft + bitsPerRow * bitW) + '" y1="' + (topY + rulerH - 6) + '" x2="' + (padLeft + bitsPerRow * bitW) + '" y2="' + (topY + rulerH) + '" stroke="' + th.border + '" stroke-width="1"/>';
    }

    for (let r = 0; r < totalRows; ++r) {
      const ry = topY + rulerH + r * (rowH + rowGap);
      body += '<rect x="' + padLeft + '" y="' + ry + '" width="' + (bitsPerRow * bitW) + '" height="' + rowH + '" rx="2" fill="none" stroke="' + th.border + '" stroke-dasharray="3 2" stroke-width="0.9"/>';
      body += '<text x="' + (padLeft - 6) + '" y="' + (ry + rowH / 2 + 3.5) + '" text-anchor="end" font-family="Consolas,monospace" font-size="9.5" fill="' + th.muted + '">' + (r * bitsPerRow) + '</text>';
    }

    for (let fi = 0; fi < fields.length; ++fi) {
      const f = fields[fi];
      const st = styles.get(f.id) || styles.get(f.label.replace(/\s+/g, '_')) || {};
      const fill = st.fill || PALETTE_SOFT[fi % PALETTE_SOFT.length];
      const stroke = st.stroke || PALETTE[fi % PALETTE.length];
      const textColor = st.color || '#0f172a';
      const sw = st.strokeWidth || 1.3;
      let cur = f.start;
      while (cur <= f.end) {
        const row = Math.floor(cur / bitsPerRow);
        const rowEnd = Math.min(f.end, (row + 1) * bitsPerRow - 1);
        const c0 = cur % bitsPerRow;
        const span = rowEnd - cur + 1;
        const x = padLeft + c0 * bitW;
        const y = topY + rulerH + row * (rowH + rowGap);
        const w = span * bitW;
        const bitRangeText = cur + (rowEnd > cur ? '-' + rowEnd : '');
        body += '<g data-node-id="' + esc(f.id) + '">' +
          '<title>' + esc(f.label) + ' (bit ' + bitRangeText + ')</title>' +
          '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + rowH + '" rx="2" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
        if (w >= 40) {
          const maxCh = Math.max(4, Math.floor((w - 8) / 6.2));
          body += '<text x="' + (x + w / 2) + '" y="' + (y + 19) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="' + textColor + '">' + esc(trimText(f.label, maxCh)) + '</text>' +
            '<text x="' + (x + w / 2) + '" y="' + (y + 34) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="8.5" fill="#475569">' + bitRangeText + '</text>';
        } else {
          const cx = x + w / 2;
          const cy = y + rowH / 2;
          body += '<text x="' + cx + '" y="' + (cy + 3) + '" text-anchor="middle" transform="rotate(-90 ' + cx + ' ' + cy + ')" font-family="Segoe UI,Tahoma,sans-serif" font-size="8.5" font-weight="700" fill="' + textColor + '">' + esc(trimText(f.label, 6)) + '</text>';
        }
        body += '</g>';
        cur = rowEnd + 1;
      }
    }

    return svgWrap(svgW, svgH, 'packet', body);
  }

  // -------------------------------------------------------------------------
  // 22. Block Diagram renderer
  // -------------------------------------------------------------------------
  function renderBlock(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const rootItems = [];
    let curBlock = null;
    let rootCols = 1;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const cm = /^columns\s+(\d+)$/i.exec(line);
      if (cm) {
        const n = Math.max(1, parseInt(cm[1], 10));
        if (curBlock) curBlock.cols = n;
        else rootCols = n;
        continue;
      }
      const bm = /^block(?::([A-Za-z0-9_-]+))?$/i.exec(line);
      if (bm) {
        curBlock = { kind: 'group', name: bm[1] || 'Block', cols: 3, items: [] };
        rootItems.push(curBlock);
        continue;
      }
      if (/^end$/i.test(line)) { curBlock = null; continue; }
      const target = curBlock ? curBlock.items : rootItems;
      if (/^space\b/i.test(line)) { target.push({ kind: 'space' }); continue; }
      const arrM = /^[A-Za-z0-9_-]+<\["?([^"\]]*)"?\]>\((right|left|up|down)\)$/i.exec(line);
      if (arrM) {
        target.push({ kind: 'arrow', label: arrM[1].trim(), dir: arrM[2].toLowerCase() });
        continue;
      }
      const nm = /^([A-Za-z0-9_-]+)(?:\(\("?([^")]+)"?\)\)|\[\("?([^")]+)"?\)\]|\["?([^"\]]+)"?\])?/.exec(line);
      if (nm) {
        const label = (nm[2] || nm[3] || nm[4] || nm[1]).trim();
        target.push({ kind: 'node', label });
      }
    }

    if (rootItems.length === 0)
      return errorFallback('No blocks found in Block diagram.', src);

    const pad = 24;
    const cellW = 128;
    const cellH = 44;
    const gap = 14;
    let y = pad;
    let maxW = 360;
    let body = '';

    for (let i = 0; i < rootItems.length; ++i) {
      const it = rootItems[i];
      if (it.kind === 'group') {
        const cols = Math.max(1, Math.min(it.cols, it.items.length || 1));
        const rows = Math.max(1, Math.ceil(it.items.length / cols));
        const gw = cols * cellW + (cols - 1) * gap + 24;
        const gh = rows * cellH + (rows - 1) * gap + 36;
        maxW = Math.max(maxW, gw + pad * 2);
        body += '<rect x="' + pad + '" y="' + y + '" width="' + gw + '" height="' + gh + '" rx="6" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.4"/>' +
          '<text x="' + (pad + 10) + '" y="' + (y + 16) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#1e40af">' + esc(it.name) + '</text>';
        for (let k = 0; k < it.items.length; ++k) {
          const ch = it.items[k];
          const cx = pad + 12 + (k % cols) * (cellW + gap);
          const cy = y + 26 + Math.floor(k / cols) * (cellH + gap);
          if (ch.kind === 'arrow') {
            const sym = ch.dir === 'right' ? '\u2192' : (ch.dir === 'left' ? '\u2190' : (ch.dir === 'up' ? '\u2191' : '\u2193'));
            body += '<text x="' + (cx + cellW / 2) + '" y="' + (cy + 26) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="12" font-weight="700" fill="#475569">' +
              esc(ch.label ? (ch.label + ' ' + sym) : sym) + '</text>';
          } else if (ch.kind === 'node') {
            body += '<rect x="' + cx + '" y="' + cy + '" width="' + cellW + '" height="' + cellH + '" rx="5" fill="#ffffff" stroke="#2563eb" stroke-width="1.4"/>' +
              '<text x="' + (cx + cellW / 2) + '" y="' + (cy + 26) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="600" fill="#0f172a">' + esc(trimText(ch.label, 18)) + '</text>';
          }
        }
        y += gh + 16;
      } else if (it.kind === 'arrow') {
        const sym = it.dir === 'down' ? '\u2193' : (it.dir === 'up' ? '\u2191' : '\u2192');
        body += '<text x="' + (pad + 160) + '" y="' + (y + 16) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="12" font-weight="700" fill="#475569">' +
          esc((it.label ? it.label + ' ' : '') + sym) + '</text>';
        y += 28;
      } else if (it.kind === 'node') {
        body += '<rect x="' + pad + '" y="' + y + '" width="' + cellW + '" height="' + cellH + '" rx="5" fill="#ffffff" stroke="#2563eb" stroke-width="1.4"/>' +
          '<text x="' + (pad + cellW / 2) + '" y="' + (y + 26) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="600" fill="#0f172a">' + esc(trimText(it.label, 18)) + '</text>';
        y += cellH + 12;
      }
    }

    return svgWrap(maxW, y + 12, 'block', body);
  }

  // -------------------------------------------------------------------------
  // 23. Treemap renderer
  // -------------------------------------------------------------------------
  function renderTreemap(src) {
    const lines = cleanLines(src);
    const items = [];
    for (let i = 1; i < lines.length; ++i) {
      const raw = lines[i];
      if (!raw.trim()) continue;
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 4;
        else break;
      }
      const m = /^"([^"]+)"(?:\s*:\s*([0-9]+(?:\.[0-9]+)?))?/.exec(raw.trim());
      if (m)
        items.push({ indent, label: m[1], val: m[2] !== undefined ? parseFloat(m[2]) : 0, children: [] });
    }
    if (items.length === 0)
      return errorFallback('No tiles found in Treemap diagram.', src);

    const root = { label: '', val: 0, children: [], indent: -1 };
    const stack = [root];
    for (const it of items) {
      while (stack.length > 1 && stack[stack.length - 1].indent >= it.indent)
        stack.pop();
      stack[stack.length - 1].children.push(it);
      stack.push(it);
    }

    function computeWeight(n) {
      if (n.children.length === 0) {
        n.weight = Math.max(1, n.val || 1);
        return n.weight;
      }
      n.weight = n.children.reduce((s, c) => s + computeWeight(c), 0);
      return n.weight;
    }

    const topNode = root.children.length === 1 && root.children[0].children.length > 0 ? root.children[0] : root;
    computeWeight(topNode);

    const svgW = 480;
    const svgH = 280;
    const topY = topNode.label ? 36 : 16;
    let body = '';
    if (topNode.label)
      body += '<text x="' + (svgW / 2) + '" y="22" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(topNode.label) + '</text>';

    function drawRects(node, x, y, w, h, depth, colorIdx) {
      const kids = node.children;
      if (!kids.length) return;
      const horiz = w >= h;
      const total = kids.reduce((s, c) => s + c.weight, 0) || 1;
      let cursor = horiz ? x : y;
      for (let i = 0; i < kids.length; ++i) {
        const ch = kids[i];
        const ci = depth === 0 ? i : colorIdx;
        const frac = ch.weight / total;
        const cw = horiz ? w * frac : w;
        const chH = horiz ? h : h * frac;
        const rx = horiz ? cursor : x;
        const ry = horiz ? y : cursor;
        cursor += horiz ? cw : chH;

        const col = PALETTE[ci % PALETTE.length];
        const soft = PALETTE_SOFT[ci % PALETTE_SOFT.length];
        if (ch.children.length > 0 && cw > 44 && chH > 36) {
          body += '<rect x="' + rx.toFixed(1) + '" y="' + ry.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + chH.toFixed(1) + '" rx="3" fill="' + soft + '" stroke="' + col + '" stroke-width="1.5"/>' +
            '<text x="' + (rx + 6).toFixed(1) + '" y="' + (ry + 14).toFixed(1) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#0f172a">' + esc(trimText(ch.label, Math.floor(cw / 7))) + '</text>';
          drawRects(ch, rx + 4, ry + 20, cw - 8, chH - 24, depth + 1, ci);
        } else {
          body += '<rect x="' + rx.toFixed(1) + '" y="' + ry.toFixed(1) + '" width="' + cw.toFixed(1) + '" height="' + chH.toFixed(1) + '" rx="3" fill="' + col + '" fill-opacity="0.82" stroke="#ffffff" stroke-width="1.4"/>';
          if (cw > 38 && chH > 22) {
            body += '<text x="' + (rx + cw / 2).toFixed(1) + '" y="' + (ry + chH / 2 + 2).toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#ffffff">' + esc(trimText(ch.label, Math.max(4, Math.floor(cw / 7)))) + '</text>';
            if (chH > 38)
              body += '<text x="' + (rx + cw / 2).toFixed(1) + '" y="' + (ry + chH / 2 + 15).toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#e2e8f0">' + ch.weight + '</text>';
          }
        }
      }
    }

    drawRects(topNode, 16, topY, svgW - 32, svgH - topY - 16, 0, 0);
    return svgWrap(svgW, svgH, 'treemap', body);
  }

  // -------------------------------------------------------------------------
  // 24. Use Case Diagram renderer
  // -------------------------------------------------------------------------
  function renderUseCase(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const actors = [];
    const cases = [];
    const map = new Map();
    const links = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^actor\s+([A-Za-z0-9_-]+)(?:\("?([^")]+)"?\))?$/i.exec(line))) {
        const a = { id: m[1], label: (m[2] || m[1]).trim(), kind: 'actor' };
        map.set(a.id, a);
        actors.push(a);
        continue;
      }
      if ((m = /^([A-Za-z0-9_-]+)\s*(-->|-\.->|--)\s*(?:\|([^|]+)\|\s*)?([A-Za-z0-9_-]+)$/.exec(line))) {
        links.push({ from: m[1], dashed: m[2].indexOf('.') !== -1, label: (m[3] || '').trim(), to: m[4] });
        continue;
      }
      if ((m = /^([A-Za-z0-9_-]+)\("?([^")]+)"?\)$/.exec(line))) {
        const c = { id: m[1], label: m[2].trim(), kind: 'case' };
        map.set(c.id, c);
        cases.push(c);
      }
    }

    if (actors.length === 0 && cases.length === 0)
      return errorFallback('No actors or use cases found.', src);

    const rows = Math.max(actors.length, cases.length, 1);
    const svgW = 460;
    const svgH = Math.max(180, 44 + rows * 58 + 20);
    const actorX = 68;
    const caseX = 310;
    let body = '';

    // System boundary box
    body += '<rect x="184" y="20" width="252" height="' + (svgH - 40) + '" rx="8" fill="#f8fafc" stroke="#64748b" stroke-width="1.4"/>' +
      '<text x="310" y="38" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11" font-weight="700" fill="#475569">System</text>';

    for (let i = 0; i < actors.length; ++i) {
      actors[i].cx = actorX;
      actors[i].cy = 56 + ((svgH - 90) / Math.max(1, actors.length)) * (i + 0.5);
    }
    for (let i = 0; i < cases.length; ++i) {
      cases[i].cx = caseX;
      cases[i].cy = 62 + i * 54;
    }

    for (const l of links) {
      const a = map.get(l.from);
      const b = map.get(l.to);
      if (!a || !b) continue;
      const x1 = a.kind === 'actor' ? a.cx + 18 : a.cx;
      const x2 = b.kind === 'case' ? b.cx - 76 : b.cx;
      body += '<line x1="' + x1 + '" y1="' + a.cy + '" x2="' + x2 + '" y2="' + b.cy + '" stroke="#475569" stroke-width="1.4"' +
        (l.dashed ? ' stroke-dasharray="4,3"' : '') + ' marker-end="url(#mm-arrow)"/>';
    }

    for (const a of actors) {
      const x = a.cx, y = a.cy;
      body += '<circle cx="' + x + '" cy="' + (y - 14) + '" r="8" fill="#fef3c7" stroke="#d97706" stroke-width="1.6"/>' +
        '<line x1="' + x + '" y1="' + (y - 6) + '" x2="' + x + '" y2="' + (y + 10) + '" stroke="#334155" stroke-width="1.8"/>' +
        '<line x1="' + (x - 12) + '" y1="' + (y + 1) + '" x2="' + (x + 12) + '" y2="' + (y + 1) + '" stroke="#334155" stroke-width="1.8"/>' +
        '<line x1="' + x + '" y1="' + (y + 10) + '" x2="' + (x - 10) + '" y2="' + (y + 22) + '" stroke="#334155" stroke-width="1.8"/>' +
        '<line x1="' + x + '" y1="' + (y + 10) + '" x2="' + (x + 10) + '" y2="' + (y + 22) + '" stroke="#334155" stroke-width="1.8"/>' +
        '<text x="' + x + '" y="' + (y + 36) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' + esc(trimText(a.label, 16)) + '</text>';
    }

    for (const c of cases) {
      body += '<ellipse cx="' + c.cx + '" cy="' + c.cy + '" rx="76" ry="20" fill="#dbeafe" stroke="#2563eb" stroke-width="1.5"/>' +
        '<text x="' + c.cx + '" y="' + (c.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="#0f172a">' + esc(trimText(c.label, 20)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'usecase', body);
  }

  // -------------------------------------------------------------------------
  // 25. Event Modeling renderer
  // -------------------------------------------------------------------------
  function renderEventModeling(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const items = [];
    const byId = new Map();
    for (let i = 1; i < lines.length; ++i) {
      const m = /^tf\s+([A-Za-z0-9_-]+)\s+(ui|cmd|evt|rmo|pcr)\s+([^\s]+)(?:\s*->>\s*([A-Za-z0-9_-]+))?/i.exec(lines[i]);
      if (m) {
        const it = { id: m[1], kind: m[2].toLowerCase(), label: m[3], ref: m[4] || '' };
        items.push(it);
        byId.set(it.id, it);
      }
    }
    if (items.length === 0)
      return errorFallback('No tf slices found in Event Modeling diagram.', src);

    const lanes = [
      { id: 'ui', label: 'UI', fill: '#ffffff', stroke: '#64748b' },
      { id: 'cmd', label: 'Command', fill: '#dbeafe', stroke: '#2563eb' },
      { id: 'evt', label: 'Event', fill: '#ffedd5', stroke: '#ea580c' },
      { id: 'rmo', label: 'Read Model', fill: '#dcfce7', stroke: '#16a34a' }
    ];
    const laneIdx = k => k === 'ui' ? 0 : (k === 'cmd' || k === 'pcr' ? 1 : (k === 'evt' ? 2 : 3));
    const leftPad = 88;
    const stepW = 114;
    const laneH = 54;
    const svgW = Math.max(360, leftPad + items.length * stepW + 24);
    const svgH = 24 + lanes.length * laneH + 16;
    let body = '';

    for (let li = 0; li < lanes.length; ++li) {
      const y = 20 + li * laneH;
      body += '<rect x="10" y="' + y + '" width="' + (svgW - 20) + '" height="' + (laneH - 4) + '" rx="4" fill="' + (li % 2 ? '#f8fafc' : '#f1f5f9') + '" stroke="#e2e8f0"/>' +
        '<text x="18" y="' + (y + 30) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#475569">' + lanes[li].label + '</text>';
    }

    for (let i = 0; i < items.length; ++i) {
      const it = items[i];
      const li = laneIdx(it.kind);
      it.x = leftPad + i * stepW;
      it.y = 26 + li * laneH;
      it.cx = it.x + 48;
      it.cy = it.y + 19;
    }

    for (let i = 0; i < items.length; ++i) {
      const it = items[i];
      if (it.ref && byId.has(it.ref)) {
        const srcIt = byId.get(it.ref);
        body += '<line x1="' + srcIt.cx + '" y1="' + srcIt.cy + '" x2="' + it.cx + '" y2="' + it.cy + '" stroke="#475569" stroke-width="1.4" marker-end="url(#mm-arrow)"/>';
      } else if (i > 0 && laneIdx(items[i - 1].kind) < laneIdx(it.kind)) {
        body += '<line x1="' + items[i - 1].cx + '" y1="' + items[i - 1].cy + '" x2="' + it.cx + '" y2="' + it.cy + '" stroke="#94a3b8" stroke-width="1.3" marker-end="url(#mm-arrow)"/>';
      }
    }

    for (const it of items) {
      const lane = lanes[laneIdx(it.kind)];
      body += '<rect x="' + it.x + '" y="' + it.y + '" width="96" height="38" rx="4" fill="' + lane.fill + '" stroke="' + lane.stroke + '" stroke-width="1.5"/>' +
        '<text x="' + it.cx + '" y="' + (it.y + 15) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="8.5" fill="#64748b">' + esc(it.id + ' ' + it.kind.toUpperCase()) + '</text>' +
        '<text x="' + it.cx + '" y="' + (it.y + 29) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" font-weight="600" fill="#0f172a">' + esc(trimText(it.label, 14)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'eventmodeling', body);
  }

  // -------------------------------------------------------------------------
  // 26. Venn Diagram renderer
  // -------------------------------------------------------------------------
  function renderVenn(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    const sets = [];
    const unions = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^title\s+"?([^"]+)"?$/i.exec(line))) { title = m[1].trim(); continue; }
      if ((m = /^set\s+([A-Za-z0-9_-]+)(?:\["([^"]+)"\])?/i.exec(line))) {
        sets.push({ id: m[1], label: m[2] || m[1] });
        continue;
      }
      if ((m = /^union\s+([A-Za-z0-9_,\s-]+)\["([^"]+)"\]/i.exec(line))) {
        unions.push({ members: m[1].split(',').map(s => s.trim()), label: m[2].trim() });
      }
    }

    if (sets.length < 2)
      return errorFallback('Venn diagram requires at least 2 sets.', src);

    const svgW = 420;
    const svgH = 310;
    const cyBase = title ? 172 : 158;
    const r = 80;
    const pos = sets.length === 2
      ? [{ x: 164, y: cyBase }, { x: 256, y: cyBase }]
      : [{ x: 210, y: cyBase - 40 }, { x: 162, y: cyBase + 38 }, { x: 258, y: cyBase + 38 }];

    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';

    const sPos = new Map();
    for (let i = 0; i < Math.min(sets.length, pos.length); ++i) {
      const p = pos[i];
      const col = PALETTE[i % PALETTE.length];
      sPos.set(sets[i].id, p);
      body += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + r + '" fill="' + col + '" fill-opacity="0.24" stroke="' + col + '" stroke-width="2"/>';
      const ly = i === 0 && sets.length >= 3 ? (p.y - 42) : (p.y + (sets.length === 2 ? -4 : 38));
      const lx = sets.length === 2 ? (i === 0 ? p.x - 32 : p.x + 32) : (i === 0 ? p.x : (i === 1 ? p.x - 28 : p.x + 28));
      body += '<text x="' + lx + '" y="' + ly + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a">' + esc(trimText(sets[i].label, 14)) + '</text>';
    }

    for (const u of unions) {
      const pts = u.members.map(id => sPos.get(id)).filter(Boolean);
      if (!pts.length) continue;
      const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      body += '<text x="' + mx.toFixed(1) + '" y="' + (my + 4).toFixed(1) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" font-weight="600" fill="#1e293b">' + esc(trimText(u.label, 16)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'venn', body);
  }

  // -------------------------------------------------------------------------
  // 27. TreeView renderer
  // -------------------------------------------------------------------------
  function renderTreeView(src) {
    const lines = cleanLines(src);
    const rawItems = [];
    for (let i = 1; i < lines.length; ++i) {
      const raw = lines[i];
      if (!raw.trim()) continue;
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 4;
        else break;
      }
      rawItems.push({ indent, label: raw.trim() });
    }
    if (rawItems.length === 0)
      return errorFallback('No entries found in TreeView.', src);

    const minIndent = Math.min(...rawItems.map(r => r.indent));
    const step = 4;
    const rowH = 22;
    const maxW = Math.max(260, ...rawItems.map(r => 44 + Math.max(0, Math.round((r.indent - minIndent) / step)) * 20 + r.label.length * 7.2));
    const svgH = 24 + rawItems.length * rowH + 14;
    let body = '';

    for (let i = 0; i < rawItems.length; ++i) {
      const it = rawItems[i];
      const depth = Math.max(0, Math.round((it.indent - minIndent) / step));
      const x = 22 + depth * 20;
      const y = 24 + i * rowH;
      const isDir = it.label.endsWith('/');
      if (depth > 0) {
        body += '<path d="M ' + (x - 12) + ' ' + (y - 12) + ' L ' + (x - 12) + ' ' + y + ' L ' + (x - 2) + ' ' + y + '" fill="none" stroke="#94a3b8" stroke-width="1.2"/>';
      }
      body += '<text x="' + x + '" y="' + (y + 4) + '" font-family="Consolas,monospace" font-size="11.5" font-weight="' + (isDir ? '700' : '400') + '" fill="' + (isDir ? '#1d4ed8' : '#1e293b') + '">' +
        (isDir ? '\uD83D\uDCC1 ' : '\uD83D\uDCC4 ') + esc(it.label) + '</text>';
    }

    return svgWrap(maxW, svgH, 'treeView', body);
  }

  // -------------------------------------------------------------------------
  // 28. Wardley Map renderer
  // -------------------------------------------------------------------------
  function renderWardley(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = 'Wardley Map';
    const nodes = [];
    const nMap = new Map();
    const edges = [];
    const evolves = [];

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      let m;
      if ((m = /^title\s+(.+)$/i.exec(line))) { title = m[1].trim(); continue; }
      if ((m = /^(anchor|component)\s+(.+?)\s*\[\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\]/i.exec(line))) {
        const n = { kind: m[1].toLowerCase(), name: m[2].trim(), vis: Math.max(0, Math.min(1, parseFloat(m[3]))), evo: Math.max(0, Math.min(1, parseFloat(m[4]))) };
        nMap.set(n.name, n);
        nodes.push(n);
        continue;
      }
      if ((m = /^evolve\s+(.+?)\s+([0-9.]+)$/i.exec(line))) {
        evolves.push({ name: m[1].trim(), toEvo: Math.max(0, Math.min(1, parseFloat(m[2]))) });
        continue;
      }
      if ((m = /^(.+?)\s*->\s*(.+)$/.exec(line))) {
        edges.push({ from: m[1].trim(), to: m[2].trim() });
      }
    }

    if (nodes.length === 0)
      return errorFallback('No anchors or components found in Wardley Map.', src);

    const svgW = 500;
    const svgH = 340;
    const left = 54;
    const top = 42;
    const w = 416;
    const h = 250;
    const px = evo => left + evo * w;
    const py = vis => top + (1 - vis) * h;

    let body = '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';
    const stages = ['Genesis', 'Custom', 'Product', 'Commodity'];
    for (let si = 0; si < 4; ++si) {
      const sx = left + (si * w) / 4;
      if (si > 0)
        body += '<line x1="' + sx + '" y1="' + top + '" x2="' + sx + '" y2="' + (top + h) + '" stroke="#cbd5e1" stroke-dasharray="4,4"/>';
      body += '<text x="' + (sx + w / 8) + '" y="' + (top + h + 18) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#475569">' + stages[si] + '</text>';
    }
    body += '<line x1="' + left + '" y1="' + top + '" x2="' + left + '" y2="' + (top + h) + '" stroke="#334155" stroke-width="1.6"/>' +
      '<line x1="' + left + '" y1="' + (top + h) + '" x2="' + (left + w) + '" y2="' + (top + h) + '" stroke="#334155" stroke-width="1.6"/>' +
      '<text x="16" y="' + (top + h / 2) + '" text-anchor="middle" transform="rotate(-90 16 ' + (top + h / 2) + ')" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" fill="#475569">Value Chain (Visibility)</text>';

    for (const e of edges) {
      const a = nMap.get(e.from);
      const b = nMap.get(e.to);
      if (!a || !b) continue;
      body += '<line x1="' + px(a.evo).toFixed(1) + '" y1="' + py(a.vis).toFixed(1) + '" x2="' + px(b.evo).toFixed(1) + '" y2="' + py(b.vis).toFixed(1) + '" stroke="#64748b" stroke-width="1.4"/>';
    }
    for (const ev of evolves) {
      const n = nMap.get(ev.name);
      if (!n) continue;
      body += '<line x1="' + px(n.evo).toFixed(1) + '" y1="' + py(n.vis).toFixed(1) + '" x2="' + px(ev.toEvo).toFixed(1) + '" y2="' + py(n.vis).toFixed(1) + '" stroke="#ef4444" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#mm-arrow)"/>';
    }
    for (const n of nodes) {
      const x = px(n.evo);
      const y = py(n.vis);
      body += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (n.kind === 'anchor' ? 6 : 5) + '" fill="' + (n.kind === 'anchor' ? '#1d4ed8' : '#ffffff') + '" stroke="#1e293b" stroke-width="1.8"/>' +
        '<text x="' + (x + 8).toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="' + (n.kind === 'anchor' ? '700' : '500') + '" fill="#0f172a">' + esc(trimText(n.name, 18)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'wardley', body);
  }

  // -------------------------------------------------------------------------
  // 29. Cynefin Framework renderer
  // -------------------------------------------------------------------------
  function renderCynefin(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = 'Cynefin Framework';
    const domains = { complex: [], complicated: [], clear: [], chaotic: [], disorder: [] };
    let active = null;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) { title = tm[1].trim(); continue; }
      const dm = /^(complex|complicated|clear|simple|obvious|chaotic|disorder|confused)$/i.exec(line);
      if (dm) {
        const k = dm[1].toLowerCase();
        active = (k === 'simple' || k === 'obvious') ? 'clear' : (k === 'confused' ? 'disorder' : k);
        continue;
      }
      if (active)
        domains[active].push(line.replace(/^["']|["']$/g, ''));
    }

    const total = Object.values(domains).reduce((s, a) => s + a.length, 0);
    if (total === 0)
      return errorFallback('No domain items found in Cynefin diagram.', src);

    const svgW = 460;
    const svgH = 310;
    const left = 22;
    const top = 40;
    const hw = 208;
    const hh = 122;
    const boxes = [
      { key: 'complex', label: 'Complex', x: left, y: top, fill: '#ede9fe', stroke: '#7c3aed' },
      { key: 'complicated', label: 'Complicated', x: left + hw, y: top, fill: '#dbeafe', stroke: '#2563eb' },
      { key: 'chaotic', label: 'Chaotic', x: left, y: top + hh, fill: '#fee2e2', stroke: '#dc2626' },
      { key: 'clear', label: 'Clear', x: left + hw, y: top + hh, fill: '#dcfce7', stroke: '#16a34a' }
    ];

    let body = '<text x="' + (svgW / 2) + '" y="24" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="#0f172a">' + esc(title) + '</text>';
    for (const b of boxes) {
      body += '<rect x="' + b.x + '" y="' + b.y + '" width="' + hw + '" height="' + hh + '" fill="' + b.fill + '" stroke="' + b.stroke + '" stroke-width="1.5"/>' +
        '<text x="' + (b.x + 10) + '" y="' + (b.y + 18) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="' + b.stroke + '">' + b.label + '</text>';
      const list = domains[b.key].slice(0, 4);
      for (let i = 0; i < list.length; ++i)
        body += '<text x="' + (b.x + 12) + '" y="' + (b.y + 38 + i * 19) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10" fill="#1e293b">\u2022 ' + esc(trimText(list[i], 28)) + '</text>';
    }

    // Center Disorder / Confused hub
    const cx = left + hw;
    const cy = top + hh;
    body += '<polygon points="' + cx + ',' + (cy - 22) + ' ' + (cx + 42) + ',' + cy + ' ' + cx + ',' + (cy + 22) + ' ' + (cx - 42) + ',' + cy + '" fill="#fef9c3" stroke="#ca8a04" stroke-width="1.4"/>' +
      '<text x="' + cx + '" y="' + (cy + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" font-weight="700" fill="#713f12">Confused</text>';

    return svgWrap(svgW, svgH, 'cynefin', body);
  }

  // -------------------------------------------------------------------------
  // 30-33. Railroad Grammar Diagrams (IR, EBNF, ABNF, PEG)
  // -------------------------------------------------------------------------
  function extractRailroadTokens(rhs, dialect) {
    const tokens = [];
    if (dialect === 'railroad') {
      const re = /(terminal|nonterminal)\(\s*"([^"]+)"\s*\)/g;
      let m;
      while ((m = re.exec(rhs)) !== null)
        tokens.push({ kind: m[1] === 'terminal' ? 'term' : 'nonterm', text: m[2] });
    } else {
      const re = /"([^"]+)"|'([^']+)'|([A-Za-z][A-Za-z0-9_-]*)/g;
      let m;
      while ((m = re.exec(rhs)) !== null) {
        if (m[1] !== undefined || m[2] !== undefined)
          tokens.push({ kind: 'term', text: m[1] !== undefined ? m[1] : m[2] });
        else if (m[3])
          tokens.push({ kind: 'nonterm', text: m[3] });
      }
    }
    return tokens.slice(0, 8);
  }

  function renderRailroad(src, dialect) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    let title = '';
    const rules = [];
    let buf = '';

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm && !buf) { title = tm[1].trim(); continue; }
      buf += (buf ? ' ' : '') + line;
      if (line.endsWith(';') || (dialect !== 'railroad' && /[=]|<-/.test(line) && (i + 1 >= lines.length || /^[A-Za-z0-9_-]+\s*(?:=|<-)/.test(lines[i + 1])))) {
        const rm = /^([A-Za-z0-9_-]+)\s*(?:=|<-)\s*([\s\S]+?);?$/.exec(buf.trim());
        if (rm) {
          const rhs = rm[2].trim();
          const hasLoop = /zeroOrMore|oneOrMore|\*|\+/.test(rhs);
          const hasAlt = /choice|\||\//.test(rhs);
          rules.push({ name: rm[1], tokens: extractRailroadTokens(rhs, dialect), hasLoop, hasAlt });
        }
        buf = '';
      }
    }

    if (rules.length === 0)
      return errorFallback('No grammar rules found in Railroad diagram.', src);

    const rowH = 58;
    const topY = title ? 40 : 20;
    const maxToks = Math.max(1, ...rules.map(r => r.tokens.length));
    const svgW = Math.max(380, 128 + maxToks * 84 + 44);
    const svgH = topY + rules.length * rowH + 18;

    const th = THEMES[THEMES[activeThemeName] ? activeThemeName : 'default'];
    let body = '';
    if (title)
      body += '<text x="' + (svgW / 2) + '" y="22" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="13.5" font-weight="700" fill="' + th.text + '">' + esc(title) + '</text>';

    for (let ri = 0; ri < rules.length; ++ri) {
      const rule = rules[ri];
      const cy = topY + ri * rowH + 28;
      body += '<text x="16" y="' + (cy + 4) + '" font-family="Consolas,monospace" font-size="11" font-weight="700" fill="#1e293b">' + esc(trimText(rule.name, 12)) + '</text>';
      let x = 112;
      body += '<circle cx="' + x + '" cy="' + cy + '" r="4" fill="#334155"/>';
      x += 12;
      const startX = x;
      for (let ti = 0; ti < rule.tokens.length; ++ti) {
        const tok = rule.tokens[ti];
        const tw = Math.max(34, Math.min(76, tok.text.length * 7 + 16));
        body += '<line x1="' + (x - 12) + '" y1="' + cy + '" x2="' + x + '" y2="' + cy + '" stroke="#475569" stroke-width="1.6"/>';
        if (tok.kind === 'term') {
          body += '<rect x="' + x + '" y="' + (cy - 12) + '" width="' + tw + '" height="24" rx="12" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"/>' +
            '<text x="' + (x + tw / 2) + '" y="' + (cy + 4) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="10.5" font-weight="700" fill="#14532d">' + esc(trimText(tok.text, 10)) + '</text>';
        } else {
          body += '<rect x="' + x + '" y="' + (cy - 12) + '" width="' + tw + '" height="24" rx="3" fill="#dbeafe" stroke="#2563eb" stroke-width="1.5"/>' +
            '<text x="' + (x + tw / 2) + '" y="' + (cy + 4) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="10.5" fill="#1e3a8a">' + esc(trimText(tok.text, 10)) + '</text>';
        }
        x += tw + 14;
      }
      body += '<line x1="' + (x - 14) + '" y1="' + cy + '" x2="' + x + '" y2="' + cy + '" stroke="#475569" stroke-width="1.6"/>' +
        '<circle cx="' + x + '" cy="' + cy + '" r="4" fill="#ffffff" stroke="#334155" stroke-width="2"/>';
      if (rule.hasLoop && x > startX + 30) {
        body += '<path d="M ' + (x - 16) + ' ' + cy + ' C ' + (x - 16) + ' ' + (cy + 22) + ', ' + startX + ' ' + (cy + 22) + ', ' + startX + ' ' + cy +
          '" fill="none" stroke="#64748b" stroke-width="1.2" stroke-dasharray="3,2"/>';
      }
    }

    return svgWrap(svgW, svgH, dialect, body);
  }

  // -------------------------------------------------------------------------
  // 34-35. Structured Data Tree Renderers (JSON & YAML)
  // -------------------------------------------------------------------------
  function renderStructuredTree(rootObj, type, rootTitle) {
    const cards = [];
    const edges = [];

    function visit(val, title, depth, parentId) {
      const id = cards.length;
      const rows = [];
      const childTasks = [];
      if (Array.isArray(val)) {
        for (let i = 0; i < Math.min(val.length, 6); ++i) {
          const item = val[i];
          if (item && typeof item === 'object') {
            rows.push('[' + i + '] \u2192 {..}');
            childTasks.push({ val: item, title: title + '[' + i + ']' });
          } else {
            rows.push('[' + i + ']: ' + String(item));
          }
        }
      } else if (val && typeof val === 'object') {
        const keys = Object.keys(val);
        for (let i = 0; i < Math.min(keys.length, 8); ++i) {
          const k = keys[i];
          const v = val[k];
          if (v && typeof v === 'object') {
            rows.push(k + ' \u2192 ' + (Array.isArray(v) ? '[' + v.length + ']' : '{..}'));
            childTasks.push({ val: v, title: k });
          } else {
            rows.push(k + ': ' + String(v));
          }
        }
      } else {
        rows.push(String(val));
      }
      const card = { id, title, depth, rows, w: 156, h: 24 + Math.max(1, rows.length) * 16 + 6 };
      cards.push(card);
      if (parentId !== null)
        edges.push({ from: parentId, to: id });
      for (const ch of childTasks)
        visit(ch.val, ch.title, depth + 1, id);
    }

    visit(rootObj, rootTitle, 0, null);
    const maxDepth = Math.max(...cards.map(c => c.depth), 0);
    const cols = Array.from({ length: maxDepth + 1 }, () => []);
    for (const c of cards) cols[c.depth].push(c);

    const colGap = 54;
    const pad = 22;
    let maxH = 0;
    for (let d = 0; d < cols.length; ++d) {
      let y = pad;
      for (const c of cols[d]) {
        c.x = pad + d * (c.w + colGap);
        c.y = y;
        y += c.h + 16;
      }
      maxH = Math.max(maxH, y + 8);
    }

    const svgW = Math.max(320, pad * 2 + (maxDepth + 1) * 156 + maxDepth * colGap);
    const svgH = Math.max(110, maxH);
    let body = '';

    for (const e of edges) {
      const a = cards[e.from];
      const b = cards[e.to];
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      const mx = (x1 + x2) / 2;
      body += '<path d="M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2 + '" fill="none" stroke="#64748b" stroke-width="1.4" marker-end="url(#mm-arrow)"/>';
    }

    const accent = type === 'json' ? '#0284c7' : '#7c3aed';
    const hdrBg = type === 'json' ? '#e0f2fe' : '#ede9fe';
    for (const c of cards) {
      body += '<rect x="' + c.x + '" y="' + c.y + '" width="' + c.w + '" height="' + c.h + '" rx="5" fill="#ffffff" stroke="' + accent + '" stroke-width="1.4"/>' +
        '<rect x="' + c.x + '" y="' + c.y + '" width="' + c.w + '" height="22" rx="5" fill="' + hdrBg + '"/>' +
        '<text x="' + (c.x + 8) + '" y="' + (c.y + 15) + '" font-family="Consolas,monospace" font-size="10.5" font-weight="700" fill="#0f172a">' + esc(trimText(c.title, 20)) + '</text>';
      for (let ri = 0; ri < c.rows.length; ++ri)
        body += '<text x="' + (c.x + 8) + '" y="' + (c.y + 36 + ri * 16) + '" font-family="Consolas,monospace" font-size="9.5" fill="#334155">' + esc(trimText(c.rows[ri], 22)) + '</text>';
    }

    return svgWrap(svgW, svgH, type, body);
  }

  function renderJsonDiagram(src) {
    const lines = cleanLines(src).slice(1).filter(l => !/^[ \t]*(?:direction|title|accTitle|accDescr|classDef|class|style)\b/i.test(l));
    const bodyText = lines.join('\n').trim();
    if (!bodyText)
      return errorFallback('Empty JSON diagram body.', src);
    try {
      const parsed = JSON.parse(bodyText);
      return renderStructuredTree(parsed, 'json', 'JSON Root');
    } catch (err) {
      return errorFallback('Invalid JSON: ' + err.message, src);
    }
  }

  function renderYamlDiagram(src) {
    const lines = cleanLines(src).slice(1).filter(l => {
      const t = l.trim();
      return t && !t.startsWith('#') && !/^(?:direction|classDef|class|style)\b/i.test(t);
    });
    if (lines.length === 0)
      return errorFallback('Empty YAML diagram body.', src);

    const root = {};
    const stack = [{ indent: -1, obj: root }];
    let lastKey = null;

    for (let i = 0; i < lines.length; ++i) {
      const raw = lines[i];
      let indent = 0;
      for (let k = 0; k < raw.length; ++k) {
        if (raw[k] === ' ') ++indent;
        else if (raw[k] === '\t') indent += 2;
        else break;
      }
      const t = raw.trim();
      while (stack.length > 1 && stack[stack.length - 1].indent >= indent)
        stack.pop();
      const parent = stack[stack.length - 1];

      if (t.startsWith('- ')) {
        const rest = t.slice(2).trim();
        let targetArr = parent.arr;
        if (!targetArr && lastKey && parent.obj && typeof parent.obj === 'object') {
          if (!Array.isArray(parent.obj[lastKey])) parent.obj[lastKey] = [];
          targetArr = parent.obj[lastKey];
        }
        if (targetArr) {
          const kv = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(rest);
          if (kv) {
            const itemObj = {};
            itemObj[kv[1]] = kv[2].replace(/^['"]|['"]$/g, '');
            targetArr.push(itemObj);
            stack.push({ indent, obj: itemObj });
          } else {
            targetArr.push(rest.replace(/^['"]|['"]$/g, ''));
          }
        }
        continue;
      }

      const kv = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(t);
      if (kv) {
        const key = kv[1];
        const val = kv[2].trim();
        lastKey = key;
        if (val === '') {
          const next = lines[i + 1] ? lines[i + 1].trim() : '';
          if (next.startsWith('- ')) {
            const arr = [];
            parent.obj[key] = arr;
            stack.push({ indent, obj: parent.obj, arr });
          } else {
            const child = {};
            parent.obj[key] = child;
            stack.push({ indent, obj: child });
          }
        } else {
          parent.obj[key] = val.replace(/^['"]|['"]$/g, '');
        }
      }
    }

    if (Object.keys(root).length === 0)
      return errorFallback('No YAML keys found.', src);
    return renderStructuredTree(root, 'yaml', 'YAML Root');
  }

  // -------------------------------------------------------------------------
  // 36. Swimlane Diagram renderer (swimlane / swimlane-beta)
  // -------------------------------------------------------------------------
  function renderSwimlane(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const headM = /^swimlane(?:-beta)?(?:\s+(TB|TD|BT|RL|LR))?/i.exec(lines[0] || '');
    const dir = (headM && headM[1] ? headM[1] : 'LR').toUpperCase();
    const horizontalLanes = dir === 'LR' || dir === 'RL';

    const lanes = [];
    const laneMap = new Map();
    const nodes = [];
    const nodeMap = new Map();
    const edges = [];
    let curLane = null;

    function ensureLane(id, title) {
      let l = laneMap.get(id);
      if (!l) {
        l = { id, title: title || id, nodes: [] };
        laneMap.set(id, l);
        lanes.push(l);
      }
      return l;
    }

    function ensureNode(tok) {
      if (!tok) return null;
      let n = nodeMap.get(tok.id);
      if (!n) {
        const lane = curLane || ensureLane('General', 'General');
        n = { id: tok.id, label: tok.label, shape: tok.shape, lane: lane.id };
        nodeMap.set(tok.id, n);
        nodes.push(n);
        lane.nodes.push(n);
      } else if (tok.explicit) {
        n.label = tok.label;
        n.shape = tok.shape;
      }
      return n;
    }

    const edgeTokenRe = /(<-->|==>|-\.->|-->|---|-\.-|===|==\s*[^=\n]+?\s*==>|-\.\s*[^.\n]+?\s*\.->|--\s*[^-\n]+?\s*-->)/;

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i].replace(/;$/, '').trim();
      if (!line || /^(?:style|classDef|class|linkStyle|click)\b/i.test(line))
        continue;
      const sgM = /^subgraph\s+([^\[\n]+?)(?:\s*\[([^\]]+)\])?$/i.exec(line);
      if (sgM) {
        curLane = ensureLane(sgM[1].trim(), (sgM[2] || sgM[1]).replace(/^["']|["']$/g, '').trim());
        continue;
      }
      if (/^end$/i.test(line)) { curLane = null; continue; }

      if (edgeTokenRe.test(line)) {
        const parts = [];
        let rem = line;
        while (rem) {
          const m = edgeTokenRe.exec(rem);
          if (!m) { parts.push({ kind: 'node', raw: rem.trim() }); break; }
          const left = rem.slice(0, m.index).trim();
          if (left) parts.push({ kind: 'node', raw: left });
          let after = rem.slice(m.index + m[0].length).trim();
          let label = '';
          if (after.startsWith('|')) {
            const cp = after.indexOf('|', 1);
            if (cp !== -1) { label = after.slice(1, cp).trim(); after = after.slice(cp + 1).trim(); }
          }
          parts.push({ kind: 'edge', label, dotted: m[1].indexOf('-.') !== -1 });
          rem = after;
        }
        for (let p = 0; p + 2 < parts.length; p += 2) {
          if (parts[p].kind === 'node' && parts[p + 1].kind === 'edge' && parts[p + 2].kind === 'node') {
            const a = ensureNode(parseNodeToken(parts[p].raw));
            const b = ensureNode(parseNodeToken(parts[p + 2].raw));
            if (a && b) edges.push({ from: a.id, to: b.id, label: parts[p + 1].label, dotted: parts[p + 1].dotted });
          }
        }
      } else {
        const tok = parseNodeToken(line);
        if (tok) ensureNode(tok);
      }
    }

    if (nodes.length === 0)
      return errorFallback('No nodes or lanes found in Swimlane diagram.', src);

    const rank = computeDagRanks(nodes.map(n => n.id), edges, nodes[0].id);
    const maxRank = Math.max(...Array.from(rank.values()), 0);
    const { styles: nodeStyles } = parseNodeStyles(lines);

    const pad = 16;
    const hdrSize = 112;
    const laneH = 78;
    const stepW = 148;
    let svgW, svgH;
    let body = '';

    if (horizontalLanes) {
      svgW = Math.max(420, pad * 2 + hdrSize + (maxRank + 1) * stepW + 24);
      svgH = pad * 2 + lanes.length * laneH;
      for (let li = 0; li < lanes.length; ++li) {
        const l = lanes[li];
        const y = pad + li * laneH;
        const col = PALETTE[li % PALETTE.length];
        const soft = PALETTE_SOFT[li % PALETTE_SOFT.length];
        body += '<rect x="' + pad + '" y="' + y + '" width="' + (svgW - pad * 2) + '" height="' + (laneH - 4) + '" rx="4" fill="' + (li % 2 ? '#ffffff' : '#f1f5f9') + '" stroke="#cbd5e1"/>' +
          '<rect x="' + pad + '" y="' + y + '" width="' + hdrSize + '" height="' + (laneH - 4) + '" rx="4" fill="' + soft + '" stroke="' + col + '" stroke-width="1.3"/>' +
          '<text x="' + (pad + hdrSize / 2) + '" y="' + (y + laneH / 2 + 2) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a">' + esc(trimText(l.title, 14)) + '</text>';
        // Place lane nodes by topological rank
        const rankSlots = new Map();
        for (const n of l.nodes) {
          const r = rank.get(n.id) || 0;
          const idxInSlot = rankSlots.get(r) || 0;
          rankSlots.set(r, idxInSlot + 1);
          n.w = Math.max(92, Math.min(132, n.label.length * 6.8 + 22));
          n.h = 34;
          n.cx = pad + hdrSize + 20 + r * stepW + n.w / 2;
          n.cy = y + (laneH - 4) / 2 + (idxInSlot ? (idxInSlot % 2 ? -14 : 14) : 0);
        }
      }
    } else {
      const colW = 166;
      const stepH = 72;
      svgW = Math.max(360, pad * 2 + lanes.length * colW);
      svgH = Math.max(220, pad * 2 + 34 + (maxRank + 1) * stepH + 20);
      for (let li = 0; li < lanes.length; ++li) {
        const l = lanes[li];
        const x = pad + li * colW;
        const col = PALETTE[li % PALETTE.length];
        const soft = PALETTE_SOFT[li % PALETTE_SOFT.length];
        body += '<rect x="' + x + '" y="' + pad + '" width="' + (colW - 4) + '" height="' + (svgH - pad * 2) + '" rx="4" fill="' + (li % 2 ? '#ffffff' : '#f1f5f9') + '" stroke="#cbd5e1"/>' +
          '<rect x="' + x + '" y="' + pad + '" width="' + (colW - 4) + '" height="30" rx="4" fill="' + soft + '" stroke="' + col + '" stroke-width="1.3"/>' +
          '<text x="' + (x + (colW - 4) / 2) + '" y="' + (pad + 19) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="700" fill="#0f172a">' + esc(trimText(l.title, 18)) + '</text>';
        for (const n of l.nodes) {
          const r = rank.get(n.id) || 0;
          n.w = Math.max(96, Math.min(144, n.label.length * 6.8 + 22));
          n.h = 34;
          n.cx = x + (colW - 4) / 2;
          n.cy = pad + 56 + r * stepH;
        }
      }
    }

    // Edges
    for (const e of edges) {
      const a = nodeMap.get(e.from);
      const b = nodeMap.get(e.to);
      if (!a || !b) continue;
      const x1 = horizontalLanes ? (a.cx + (b.cx >= a.cx ? a.w / 2 : -a.w / 2)) : a.cx;
      const y1 = horizontalLanes ? a.cy : (a.cy + (b.cy >= a.cy ? a.h / 2 : -a.h / 2));
      const x2 = horizontalLanes ? (b.cx + (b.cx >= a.cx ? -b.w / 2 : b.w / 2)) : b.cx;
      const y2 = horizontalLanes ? b.cy : (b.cy + (b.cy >= a.cy ? -b.h / 2 : b.h / 2));
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      body += '<path d="M ' + x1 + ' ' + y1 + ' C ' + mx + ' ' + y1 + ', ' + mx + ' ' + y2 + ', ' + x2 + ' ' + y2 +
        '" fill="none" stroke="#475569" stroke-width="1.5"' + (e.dotted ? ' stroke-dasharray="4,3"' : '') + ' marker-end="url(#mm-arrow)"/>';
      if (e.label) {
        const lw = Math.max(28, e.label.length * 6 + 10);
        body += '<rect x="' + (mx - lw / 2) + '" y="' + (my - 8) + '" width="' + lw + '" height="16" rx="3" fill="#ffffff" stroke="#cbd5e1"/>' +
          '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="#334155">' + esc(trimText(e.label, 18)) + '</text>';
      }
    }

    // Nodes
    for (const n of nodes) {
      const st = nodeStyles.get(n.id) || {};
      const fill = st.fill || (n.shape === 'diamond' ? '#fef3c7' : '#ffffff');
      const stroke = st.stroke || (n.shape === 'diamond' ? '#d97706' : '#2563eb');
      const fg = st.color || '#0f172a';
      const x = n.cx - n.w / 2;
      const y = n.cy - n.h / 2;
      body += '<rect data-node-id="' + esc(n.id) + '" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h + '" rx="' + (n.shape === 'round' ? 12 : 5) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5"/>' +
        '<text x="' + n.cx + '" y="' + (n.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="500" fill="' + fg + '">' + esc(trimText(n.label, 20)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'swimlane', body);
  }

  // -------------------------------------------------------------------------
  // 37. Agentflow Diagram renderer (agentflow TB/LR)
  // -------------------------------------------------------------------------
  function renderAgentflow(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const headM = /^agentflow(?:\s+(TB|TD|BT|RL|LR))?/i.exec(lines[0] || '');
    const dir = (headM && headM[1] ? headM[1] : 'TB').toUpperCase();
    const horizontal = dir === 'LR' || dir === 'RL';

    const containers = [];
    const nodes = [];
    const nMap = new Map();
    const edges = [];
    let activeCont = null;

    function ensureNode(id, label, shape) {
      let n = nMap.get(id);
      if (!n) {
        n = { id, label: label || id, shape: shape || 'task', cont: activeCont ? activeCont.id : null };
        nMap.set(id, n);
        nodes.push(n);
      } else {
        if (label) n.label = label;
        if (shape) n.shape = shape;
      }
      if (activeCont && !n.cont) n.cont = activeCont.id;
      return n;
    }

    const edgeRe = /(--x|-\.-|-->|--\s*[^-\n]+?\s*-->)/;
    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i].replace(/;$/, '').trim();
      if (!line || /^(?:style|classDef|class)\b/i.test(line))
        continue;
      const flowM = /^flow\s+([A-Za-z0-9_-]+)(?:\["?([^"\]]+)"?\])?$/i.exec(line);
      if (flowM) {
        activeCont = { id: flowM[1], title: flowM[2] || flowM[1], kind: 'flow' };
        containers.push(activeCont);
        continue;
      }
      if (/^global$/i.test(line)) {
        activeCont = { id: '__global__', title: 'Global Context', kind: 'global' };
        containers.push(activeCont);
        continue;
      }
      if (/^end$/i.test(line)) { activeCont = null; continue; }

      const nodeDecl = /^([A-Za-z0-9_-]+)(?:\["?([^"\]]+)"?\])?(?:@\{\s*shape\s*:\s*([A-Za-z0-9_-]+)\s*\})?$/i.exec(line);
      if (nodeDecl && !edgeRe.test(line)) {
        ensureNode(nodeDecl[1], nodeDecl[2] || nodeDecl[1], nodeDecl[3] ? nodeDecl[3].toLowerCase() : 'task');
        continue;
      }

      if (edgeRe.test(line)) {
        const parts = [];
        let rem = line;
        while (rem) {
          const m = edgeRe.exec(rem);
          if (!m) { parts.push({ kind: 'node', raw: rem.trim() }); break; }
          const left = rem.slice(0, m.index).trim();
          if (left) parts.push({ kind: 'node', raw: left });
          const op = m[1].trim();
          const lblM = /^--\s*(.+?)\s*-->$/.exec(op);
          parts.push({
            kind: 'edge',
            label: lblM ? lblM[1].trim() : '',
            fail: op === '--x',
            ref: op === '-.-'
          });
          rem = rem.slice(m.index + m[0].length).trim();
        }
        for (let p = 0; p + 2 < parts.length; p += 2) {
          if (parts[p].kind === 'node' && parts[p + 1].kind === 'edge' && parts[p + 2].kind === 'node') {
            const a = ensureNode(parts[p].raw.split(/[\[@(]/)[0].trim());
            const b = ensureNode(parts[p + 2].raw.split(/[\[@(]/)[0].trim());
            if (a && b) edges.push({ from: a.id, to: b.id, label: parts[p + 1].label, fail: parts[p + 1].fail, ref: parts[p + 1].ref });
          }
        }
      }
    }

    if (nodes.length === 0)
      return errorFallback('No nodes found in Agentflow diagram.', src);

    const rank = computeDagRanks(nodes.map(n => n.id), edges.filter(e => !e.fail), nodes[0].id);
    const maxRank = Math.max(...Array.from(rank.values()), 0);
    const layers = Array.from({ length: maxRank + 1 }, () => []);
    for (const n of nodes) {
      n.w = Math.max(106, Math.min(180, n.label.length * 7 + 34));
      n.h = 40;
      layers[rank.get(n.id) || 0].push(n);
    }

    const pad = 34;
    const gapMain = horizontal ? 62 : 52;
    const gapCross = 32;
    const layerMain = layers.map(l => Math.max(...l.map(n => horizontal ? n.w : n.h), 40));
    const layerCross = layers.map(l => l.reduce((s, n) => s + (horizontal ? n.h : n.w), 0) + Math.max(0, l.length - 1) * gapCross);
    const maxCross = Math.max(...layerCross, 120);

    let cursor = pad;
    for (let li = 0; li < layers.length; ++li) {
      let cc = pad + (maxCross - layerCross[li]) / 2;
      for (const n of layers[li]) {
        if (horizontal) {
          n.cx = cursor + layerMain[li] / 2;
          n.cy = cc + n.h / 2;
          cc += n.h + gapCross;
        } else {
          n.cx = cc + n.w / 2;
          n.cy = cursor + layerMain[li] / 2;
          cc += n.w + gapCross;
        }
      }
      cursor += layerMain[li] + gapMain;
    }

    const svgW = horizontal ? (cursor - gapMain + pad) : (maxCross + pad * 2);
    const svgH = horizontal ? (maxCross + pad * 2) : (cursor - gapMain + pad);
    const { styles: nodeStyles } = parseNodeStyles(lines);
    let body = '';

    for (const c of containers) {
      const members = nodes.filter(n => n.cont === c.id);
      if (!members.length) continue;
      const minX = Math.min(...members.map(n => n.cx - n.w / 2)) - 14;
      const maxX = Math.max(...members.map(n => n.cx + n.w / 2)) + 14;
      const minY = Math.min(...members.map(n => n.cy - n.h / 2)) - 24;
      const maxY = Math.max(...members.map(n => n.cy + n.h / 2)) + 14;
      body += '<rect x="' + minX + '" y="' + minY + '" width="' + (maxX - minX) + '" height="' + (maxY - minY) +
        '" rx="8" fill="' + (c.kind === 'global' ? '#f8fafc' : '#eff6ff') + '" stroke="' + (c.kind === 'global' ? '#94a3b8' : '#60a5fa') + '" stroke-width="1.3" stroke-dasharray="5,3"/>' +
        '<text x="' + (minX + 10) + '" y="' + (minY + 14) + '" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="700" fill="#1e40af">' + esc(c.title) + '</text>';
    }

    for (const e of edges) {
      const a = nMap.get(e.from);
      const b = nMap.get(e.to);
      if (!a || !b) continue;
      const stroke = e.fail ? '#dc2626' : (e.ref ? '#64748b' : '#334155');
      const dash = (e.ref || e.fail) ? ' stroke-dasharray="4,3"' : '';
      const mx = (a.cx + b.cx) / 2;
      const my = (a.cy + b.cy) / 2;
      body += '<path d="M ' + a.cx + ' ' + a.cy + ' Q ' + (e.fail ? mx + 36 : mx) + ' ' + my + ' ' + b.cx + ' ' + b.cy +
        '" fill="none" stroke="' + stroke + '" stroke-width="1.6"' + dash + (e.ref ? '' : ' marker-end="url(#mm-arrow)"') + '/>';
      if (e.label || e.fail) {
        const lbl = e.fail ? (e.label || '\u2716 retry') : e.label;
        const lw = Math.max(30, lbl.length * 6 + 10);
        body += '<rect x="' + (mx - lw / 2) + '" y="' + (my - 8) + '" width="' + lw + '" height="16" rx="3" fill="#ffffff" stroke="' + stroke + '"/>' +
          '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="9.5" fill="' + stroke + '">' + esc(lbl) + '</text>';
      }
    }

    const shapeStyle = {
      input: { fill: '#e0f2fe', stroke: '#0284c7', icon: '\u25B6 ' },
      task: { fill: '#ffffff', stroke: '#2563eb', icon: '\u2699 ' },
      tool: { fill: '#ede9fe', stroke: '#7c3aed', icon: '\uD83D\uDD27 ' },
      decision: { fill: '#fef3c7', stroke: '#d97706', icon: '\u25C7 ' },
      action: { fill: '#dcfce7', stroke: '#16a34a', icon: '\u26A1 ' },
      refdoc: { fill: '#f1f5f9', stroke: '#64748b', icon: '\uD83D\uDCC4 ' }
    };

    for (const n of nodes) {
      const def = shapeStyle[n.shape] || shapeStyle.task;
      const st = nodeStyles.get(n.id) || {};
      const fill = st.fill || def.fill;
      const stroke = st.stroke || def.stroke;
      const fg = st.color || '#0f172a';
      const x = n.cx - n.w / 2;
      const y = n.cy - n.h / 2;
      body += '<rect data-node-id="' + esc(n.id) + '" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h + '" rx="' + (n.shape === 'action' ? 18 : 6) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>' +
        '<text x="' + n.cx + '" y="' + (n.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="10.5" font-weight="600" fill="' + fg + '">' +
        esc(def.icon + trimText(n.label, 18)) + '</text>';
    }

    return svgWrap(svgW, svgH, 'agentflow', body);
  }

  // -------------------------------------------------------------------------
  // 38. ZenUML Sequence Diagram renderer
  // -------------------------------------------------------------------------
  function renderZenUml(src) {
    const lines = cleanLines(src).map(l => l.trim()).filter(l => l && !l.startsWith('//'));
    const translated = ['sequenceDiagram'];
    let zenTitle = '';
    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      const tm = /^title\s+(.+)$/i.exec(line);
      if (tm) {
        zenTitle = tm[1].trim().replace(/^["']|["']$/g, '');
        continue;
      }
      const annM = /^@(Actor|Database|Boundary|Control|Entity)\s+([A-Za-z0-9_-]+)/i.exec(line);
      if (annM) {
        translated.push((annM[1].toLowerCase() === 'actor' ? 'actor ' : 'participant ') + annM[2]);
        continue;
      }
      const ifM = /^if\s*\(([^)]+)\)\s*\{?$/i.exec(line);
      if (ifM) { translated.push('alt ' + ifM[1].trim()); continue; }
      const whileM = /^(?:while|forEach|loop)\s*\(([^)]+)\)\s*\{?$/i.exec(line);
      if (whileM) { translated.push('loop ' + whileM[1].trim()); continue; }
      if (/^else\b/i.test(line)) { translated.push('else'); continue; }
      if (line === '}') { translated.push('end'); continue; }
      const msgM = /^([A-Za-z0-9_-]+)\s*->\s*([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
      if (msgM) {
        translated.push(msgM[1] + '->>' + msgM[2] + ': ' + msgM[3]);
        continue;
      }
      if (/^[A-Za-z0-9_-]+$/.test(line))
        translated.push('participant ' + line);
    }
    const prevTitle = activeFrontmatterTitle;
    if (zenTitle && !activeFrontmatterTitle)
      activeFrontmatterTitle = zenTitle;
    try {
      const out = renderSequence(translated.join('\n'));
      return out.replace('data-diagram-type="sequence"', 'data-diagram-type="zenuml"').replace('mermaid-sequence', 'mermaid-zenuml');
    } finally {
      activeFrontmatterTitle = prevTitle;
    }
  }

  // -------------------------------------------------------------------------
  // Block entity inspector for live in-block ribbon editing
  // -------------------------------------------------------------------------
  function extractBlockEntities(src) {
    const type = detectDiagramType(src);
    const theme = detectTheme(src);
    const lines = cleanLines(src).map(l => l.trim()).filter(Boolean);
    const first = lines[0] || '';
    const dirM = /\b(TD|TB|LR|RL|BT)\b/.exec(first);
    const direction = dirM ? dirM[1] : '';
    const ids = [];
    const seen = new Set();
    const addId = id => {
      const clean = String(id || '').trim();
      if (clean && !seen.has(clean) && !/^(?:end|subgraph|style|classDef|class|linkStyle|click|title|section|global|flow|alt|else|loop|opt|Note|if|while|direction|columns|space|min|max|bar|line|x-axis|y-axis)$/i.test(clean)) {
        seen.add(clean);
        ids.push(clean);
      }
    };

    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i].replace(/;$/, '').trim();
      if (!line || /^(?:style|classDef|class|linkStyle|click|title|section|Note|%%)/i.test(line))
        continue;
      if (type === 'flowchart' || type === 'swimlane') {
        if (/^subgraph\s+/i.test(line) || /^end$/i.test(line)) continue;
        const toks = line.split(/(?:<-->|==>|-\.->|-->|---|-\.-|===|--\s*[^-\n]+?\s*-->)/);
        for (const raw of toks) {
          const cleaned = raw.replace(/^\|[^|]*\|/, '').trim();
          const m = /^([A-Za-z0-9_.-]+)/.exec(cleaned);
          if (m) addId(m[1]);
        }
      } else if (type === 'agentflow') {
        const fm = /^flow\s+([A-Za-z0-9_-]+)/i.exec(line);
        if (fm) { addId(fm[1]); continue; }
        const nm = /^([A-Za-z0-9_-]+)(?:\[|@\{|\s*(?:-->|--x|-\.-|--))/.exec(line);
        if (nm) addId(nm[1]);
      } else if (type === 'sequence' || type === 'zenuml') {
        const pm = /^(?:participant|actor|@[A-Za-z]+)\s+([A-Za-z0-9_-]+)/i.exec(line);
        if (pm) addId(pm[1]);
        const mm = /^([A-Za-z0-9_-]+)\s*(?:-->>|->>|-->|->)\s*([A-Za-z0-9_-]+)/.exec(line);
        if (mm) { addId(mm[1]); addId(mm[2]); }
      } else if (type === 'class') {
        const cm = /^class\s+([A-Za-z0-9_-]+)/i.exec(line);
        if (cm) addId(cm[1]);
        const rm = /^([A-Za-z0-9_-]+)\s*(?:<\||\*--|\o--|-->|\.\.|--)\s*([A-Za-z0-9_-]+)/.exec(line);
        if (rm) { addId(rm[1]); addId(rm[2]); }
      } else if (type === 'state') {
        const sm = /^([A-Za-z0-9_-]+)\s*-->\s*([A-Za-z0-9_-]+)/.exec(line);
        if (sm) { addId(sm[1]); addId(sm[2]); }
        const sm2 = /^\[\*\]\s*-->\s*([A-Za-z0-9_-]+)/.exec(line);
        if (sm2) addId(sm2[1]);
      } else if (type === 'er') {
        const em = /^([A-Za-z0-9_-]+)\s*(?:\{|[|o}{]+--)/.exec(line);
        if (em) addId(em[1]);
      } else if (type === 'packet') {
        // Handled after loop via parsePacketFields so relative +N bit offsets match rendered IDs
      } else {
        const gm = /^([A-Za-z0-9_-]+)(?:\[|\(|:)/.exec(line);
        if (gm) addId(gm[1]);
      }
    }

    if (type === 'packet') {
      const parsedPacket = parsePacketFields(src);
      for (const f of parsedPacket.fields)
        addId(f.id);
    }

    return { type, direction, theme, nodes: ids };
  }

  function renderMermaidToSvg(src) {
    const trimmed = String(src || '').trim();
    if (!trimmed)
      return errorFallback('Empty Mermaid diagram block.', src || '');

    const type = detectDiagramType(trimmed);
    if (!type)
      return errorFallback('Unrecognized Mermaid diagram header.', trimmed);

    const prevTheme = activeThemeName;
    const prevTitle = activeFrontmatterTitle;
    activeThemeName = detectTheme(trimmed);
    const fm = stripMermaidFrontmatter(trimmed);
    activeFrontmatterTitle = (type !== 'packet' && type !== 'radar' && type !== 'c4') ? (fm.title || '') : '';
    try {
      switch (type) {
        case 'flowchart': return renderFlowchart(trimmed);
        case 'swimlane': return renderSwimlane(trimmed);
        case 'agentflow': return renderAgentflow(trimmed);
        case 'sequence': return renderSequence(trimmed);
        case 'zenuml': return renderZenUml(trimmed);
        case 'class': return renderClassDiagram(trimmed);
        case 'state': return renderStateDiagram(trimmed);
        case 'er': return renderErDiagram(trimmed);
        case 'usecase': return renderUseCase(trimmed);
        case 'requirement': return renderRequirement(trimmed);
        case 'c4': return renderC4(trimmed);
        case 'architecture': return renderArchitecture(trimmed);
        case 'block': return renderBlock(trimmed);
        case 'packet': return renderPacket(trimmed);
        case 'eventmodeling': return renderEventModeling(trimmed);
        case 'gitGraph': return renderGitGraph(trimmed);
        case 'gantt': return renderGantt(trimmed);
        case 'kanban': return renderKanban(trimmed);
        case 'timeline': return renderTimeline(trimmed);
        case 'journey': return renderJourney(trimmed);
        case 'mindmap': return renderMindmap(trimmed);
        case 'treeView': return renderTreeView(trimmed);
        case 'ishikawa': return renderIshikawa(trimmed);
        case 'pie': return renderPie(trimmed);
        case 'xychart': return renderXyChart(trimmed);
        case 'radar': return renderRadar(trimmed);
        case 'sankey': return renderSankey(trimmed);
        case 'treemap': return renderTreemap(trimmed);
        case 'quadrant': return renderQuadrant(trimmed);
        case 'venn': return renderVenn(trimmed);
        case 'wardley': return renderWardley(trimmed);
        case 'cynefin': return renderCynefin(trimmed);
        case 'railroad':
        case 'railroad-ebnf':
        case 'railroad-abnf':
        case 'railroad-peg':
          return renderRailroad(trimmed, type);
        case 'json': return renderJsonDiagram(trimmed);
        case 'yaml': return renderYamlDiagram(trimmed);
        default: return errorFallback('Unsupported diagram type: ' + type, trimmed);
      }
    } catch (err) {
      return errorFallback('Render error: ' + (err && err.message ? err.message : String(err)), trimmed);
    } finally {
      activeThemeName = prevTheme;
      activeFrontmatterTitle = prevTitle;
    }
  }

  const api = {
    SUPPORTED_TYPES,
    detectDiagramType,
    detectTheme,
    extractBlockEntities,
    renderMermaidToSvg
  };

  if (typeof global !== 'undefined') {
    global.SZ = global.SZ || {};
    global.SZ.MermaidRenderer = api;
  }
  if (typeof module !== 'undefined' && module.exports)
    module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
