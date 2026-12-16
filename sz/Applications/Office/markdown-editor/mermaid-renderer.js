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
    'flowchart', 'sequence', 'class', 'state', 'er', 'pie',
    'gantt', 'mindmap', 'gitGraph', 'timeline', 'xychart', 'quadrant'
  ];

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

  function cleanLines(src) {
    const raw = String(src || '').replace(/\r\n?/g, '\n').split('\n');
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
    if (/^sequenceDiagram\b/i.test(first))
      return 'sequence';
    if (/^classDiagram(?:-v2)?\b/i.test(first))
      return 'class';
    if (/^stateDiagram(?:-v2)?\b/i.test(first))
      return 'state';
    if (/^erDiagram\b/i.test(first))
      return 'er';
    if (/^pie\b/i.test(first))
      return 'pie';
    if (/^gantt\b/i.test(first))
      return 'gantt';
    if (/^mindmap\b/i.test(first))
      return 'mindmap';
    if (/^gitGraph\b/i.test(first))
      return 'gitGraph';
    if (/^timeline\b/i.test(first))
      return 'timeline';
    if (/^xychart(?:-beta)?\b/i.test(first))
      return 'xychart';
    if (/^quadrantChart\b/i.test(first))
      return 'quadrant';
    return null;
  }

  let svgIdSeq = 0;

  function svgWrap(w, h, type, body, defs) {
    const uid = 'mm' + (++svgIdSeq);
    const width = Math.max(120, Math.ceil(w));
    const height = Math.max(80, Math.ceil(h));
    const d = defs || '';
    const scopedBody = body
      .replace(/url\(#mm-arrow\)/g, 'url(#' + uid + '-arrow)')
      .replace(/url\(#mm-arrow-open\)/g, 'url(#' + uid + '-arrow-open)')
      .replace(/url\(#mm-tri\)/g, 'url(#' + uid + '-tri)');
    return '<svg xmlns="http://www.w3.org/2000/svg" class="mermaid-svg mermaid-' + esc(type) + '" ' +
      'data-diagram-type="' + esc(type) + '" viewBox="0 0 ' + width + ' ' + height + '" ' +
      'width="' + width + '" height="' + height + '" role="img" aria-label="Mermaid ' + esc(type) + ' diagram">' +
      '<defs>' +
      '<marker id="' + uid + '-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
      '<path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/></marker>' +
      '<marker id="' + uid + '-arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="#475569" stroke-width="1.6"/></marker>' +
      '<marker id="' + uid + '-tri" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse">' +
      '<path d="M 1 1 L 11 6 L 1 11 z" fill="#ffffff" stroke="#475569" stroke-width="1.4"/></marker>' +
      d + '</defs>' +
      '<rect x="0" y="0" width="' + width + '" height="' + height + '" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>' +
      scopedBody + '</svg>';
  }

  function errorFallback(message, src) {
    return '<div class="mermaid-error">' +
      '<div class="mermaid-error-title">\u26A0\uFE0F Mermaid Diagram Notice: ' + esc(message) + '</div>' +
      '<pre class="mermaid-error-source"><code>' + esc(src) + '</code></pre></div>';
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

    // Assign topological ranks
    const indeg = new Map();
    const adj = new Map();
    for (const n of nodeOrder) {
      indeg.set(n.id, 0);
      adj.set(n.id, []);
    }
    for (const e of edges) {
      if (e.from !== e.to) {
        adj.get(e.from).push(e.to);
        indeg.set(e.to, indeg.get(e.to) + 1);
      }
    }
    const rank = new Map();
    const queue = [];
    for (const n of nodeOrder) {
      if (indeg.get(n.id) === 0) {
        rank.set(n.id, 0);
        queue.push(n.id);
      }
    }
    if (queue.length === 0) {
      rank.set(nodeOrder[0].id, 0);
      queue.push(nodeOrder[0].id);
    }
    let qi = 0;
    const visitedCount = new Map();
    while (qi < queue.length) {
      const u = queue[qi++];
      const r = rank.get(u);
      const nexts = adj.get(u) || [];
      for (let k = 0; k < nexts.length; ++k) {
        const v = nexts[k];
        const visits = (visitedCount.get(v) || 0) + 1;
        if (visits > nodeOrder.length)
          continue;
        visitedCount.set(v, visits);
        const nr = r + 1;
        if (!rank.has(v) || nr > rank.get(v)) {
          rank.set(v, nr);
          queue.push(v);
        }
      }
    }
    for (const n of nodeOrder) {
      if (!rank.has(n.id))
        rank.set(n.id, 0);
    }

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

    // Nodes
    for (let ni = 0; ni < nodeOrder.length; ++ni) {
      const n = nodeOrder[ni];
      const x = n.cx - n.w / 2;
      const y = n.cy - n.h / 2;
      const fill = n.shape === 'diamond' ? '#fef3c7' : (n.shape === 'database' ? '#e0f2fe' : '#ffffff');
      const stroke = n.shape === 'diamond' ? '#d97706' : (n.shape === 'database' ? '#0284c7' : '#3b82f6');
      if (n.shape === 'diamond') {
        const pts = n.cx + ',' + y + ' ' + (x + n.w) + ',' + n.cy + ' ' + n.cx + ',' + (y + n.h) + ' ' + x + ',' + n.cy;
        body += '<polygon points="' + pts + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>';
      } else if (n.shape === 'hexagon') {
        const dx = 12;
        const pts = (x + dx) + ',' + y + ' ' + (x + n.w - dx) + ',' + y + ' ' + (x + n.w) + ',' + n.cy + ' ' +
          (x + n.w - dx) + ',' + (y + n.h) + ' ' + (x + dx) + ',' + (y + n.h) + ' ' + x + ',' + n.cy;
        body += '<polygon points="' + pts + '" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.6"/>';
      } else if (n.shape === 'circle') {
        body += '<circle cx="' + n.cx + '" cy="' + n.cy + '" r="' + (n.w / 2) + '" fill="#ecfdf5" stroke="#059669" stroke-width="1.6"/>';
      } else if (n.shape === 'database') {
        const ry = 7;
        body += '<path d="M ' + x + ' ' + (y + ry) + ' L ' + x + ' ' + (y + n.h - ry) +
          ' A ' + (n.w / 2) + ' ' + ry + ' 0 0 0 ' + (x + n.w) + ' ' + (y + n.h - ry) +
          ' L ' + (x + n.w) + ' ' + (y + ry) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>' +
          '<ellipse cx="' + n.cx + '" cy="' + (y + ry) + '" rx="' + (n.w / 2) + '" ry="' + ry + '" fill="#bae6fd" stroke="' + stroke + '" stroke-width="1.6"/>';
      } else {
        const rx = n.shape === 'stadium' ? (n.h / 2) : (n.shape === 'round' ? 10 : 4);
        body += '<rect x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h + '" rx="' + rx + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.6"/>';
      }
      body += '<text x="' + n.cx + '" y="' + (n.cy + 4) + '" text-anchor="middle" font-family="Segoe UI,Tahoma,sans-serif" font-size="11.5" font-weight="500" fill="#0f172a">' +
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

    // Simple left-to-right or top-down topological placement
    const rank = new Map();
    const adj = new Map(states.map(s => [s.id, []]));
    for (const t of transitions)
      if (t.from !== t.to) adj.get(t.from).push(t.to);
    const startNode = states.find(s => s.kind === 'start') || states[0];
    rank.set(startNode.id, 0);
    const q = [startNode.id];
    let qi = 0;
    const seen = new Map();
    while (qi < q.length) {
      const u = q[qi++];
      const r = rank.get(u);
      for (const v of (adj.get(u) || [])) {
        const c = (seen.get(v) || 0) + 1;
        if (c > states.length) continue;
        seen.set(v, c);
        if (!rank.has(v) || r + 1 > rank.get(v)) {
          rank.set(v, r + 1);
          q.push(v);
        }
      }
    }
    for (const s of states)
      if (!rank.has(s.id)) rank.set(s.id, 0);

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

  function renderMermaidToSvg(src) {
    const trimmed = String(src || '').trim();
    if (!trimmed)
      return errorFallback('Empty Mermaid diagram block.', src || '');

    const type = detectDiagramType(trimmed);
    if (!type)
      return errorFallback('Unrecognized Mermaid diagram header.', trimmed);

    try {
      switch (type) {
        case 'flowchart': return renderFlowchart(trimmed);
        case 'sequence': return renderSequence(trimmed);
        case 'class': return renderClassDiagram(trimmed);
        case 'state': return renderStateDiagram(trimmed);
        case 'er': return renderErDiagram(trimmed);
        case 'pie': return renderPie(trimmed);
        case 'gantt': return renderGantt(trimmed);
        case 'mindmap': return renderMindmap(trimmed);
        case 'gitGraph': return renderGitGraph(trimmed);
        case 'timeline': return renderTimeline(trimmed);
        case 'xychart': return renderXyChart(trimmed);
        case 'quadrant': return renderQuadrant(trimmed);
        default: return errorFallback('Unsupported diagram type: ' + type, trimmed);
      }
    } catch (err) {
      return errorFallback('Render error: ' + (err && err.message ? err.message : String(err)), trimmed);
    }
  }

  const api = {
    SUPPORTED_TYPES,
    detectDiagramType,
    renderMermaidToSvg
  };

  if (typeof global !== 'undefined') {
    global.SZ = global.SZ || {};
    global.SZ.MermaidRenderer = api;
  }
  if (typeof module !== 'undefined' && module.exports)
    module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
