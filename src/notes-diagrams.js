'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesDiagrams = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const MAX_SOURCE_CHARS = 20000;
  const MAX_LINES = 150;
  const MAX_NODES = 60;
  const MAX_EDGES = 120;
  const escapeXml = value => String(value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'
  })[ch]);

  function readNode(source) {
    const raw = String(source || '').trim();
    const match = /^([A-Za-z_][A-Za-z0-9_-]*)(.*)$/.exec(raw);
    if (!match) throw new Error(`Invalid node: ${raw || '(empty)'}`);
    const id = match[1], suffix = match[2].trim();
    if (!suffix) return { id, label: id, shape: 'rect' };
    if (suffix.startsWith('[[') && suffix.endsWith(']]')) return { id, label: suffix.slice(2,-2).trim(), shape: 'round' };
    if (suffix.startsWith('[(') && suffix.endsWith(')]')) return { id, label: suffix.slice(2,-2).trim(), shape: 'round' };
    if (suffix.startsWith('((') && suffix.endsWith('))')) return { id, label: suffix.slice(2,-2).trim(), shape: 'circle' };
    if (suffix.startsWith('[') && suffix.endsWith(']')) return { id, label: suffix.slice(1,-1).trim(), shape: 'rect' };
    if (suffix.startsWith('{') && suffix.endsWith('}')) return { id, label: suffix.slice(1,-1).trim(), shape: 'diamond' };
    if (suffix.startsWith('(') && suffix.endsWith(')')) return { id, label: suffix.slice(1,-1).trim(), shape: 'round' };
    throw new Error(`Unsupported node shape for ${id}. Use [box], (rounded), ((circle)) or {decision}.`);
  }

  function parse(source) {
    const text = String(source || '').trim();
    if (!text) throw new Error('Enter a flowchart first.');
    if (text.length > MAX_SOURCE_CHARS) throw new Error(`Diagrams must be ${MAX_SOURCE_CHARS} characters or fewer.`);
    const lines = text.split(/\r?\n/);
    if (lines.length > MAX_LINES) throw new Error(`Diagrams must have ${MAX_LINES} lines or fewer.`);
    let direction = 'TD';
    const nodes = new Map(), edges = [];
    const addNode = node => {
      if (!nodes.has(node.id)) {
        if (nodes.size >= MAX_NODES) throw new Error(`Diagrams are limited to ${MAX_NODES} nodes.`);
        nodes.set(node.id, node);
      } else if (node.label !== node.id || nodes.get(node.id).label === node.id) {
        nodes.set(node.id, { ...nodes.get(node.id), ...node });
      }
      return node.id;
    };
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trim();
      if (!line || line.startsWith('%%')) continue;
      const header = /^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)$/i.exec(line);
      if (header) { direction = header[1].toUpperCase(); continue; }
      const edgeMatch = /^(.+?)\s*-->\s*(?:\|([^|]{0,100})\|\s*)?(.+?)$/.exec(line);
      if (edgeMatch) {
        const from = readNode(edgeMatch[1]), to = readNode(edgeMatch[3]);
        addNode(from); addNode(to);
        if (edges.length >= MAX_EDGES) throw new Error(`Diagrams are limited to ${MAX_EDGES} connections.`);
        edges.push({ from: from.id, to: to.id, label: (edgeMatch[2] || '').trim() });
      } else {
        try { addNode(readNode(line)); }
        catch (error) { throw new Error(`Line ${index + 1}: ${error.message}`); }
      }
    }
    if (!nodes.size) throw new Error('Add at least one node to the flowchart.');
    return { direction, nodes: [...nodes.values()], edges };
  }

  function pieToSvg(source) {
    const lines = String(source).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!/^pie(?:\s+showData)?$/i.test(lines[0] || '')) throw new Error('Start a pie chart with "pie" or "pie showData".');
    let title = 'Pie chart';
    const values = [];
    for (const line of lines.slice(1)) {
      const titleMatch = /^title\s+"([^"]{1,120})"$/i.exec(line);
      if (titleMatch) { title = titleMatch[1]; continue; }
      const item = /^"([^"]{1,80})"\s*:\s*(\d+(?:\.\d+)?)$/.exec(line);
      if (!item) throw new Error(`Invalid pie chart line: ${line}`);
      const value = Number(item[2]);
      if (!Number.isFinite(value) || value < 0) throw new Error('Pie chart values must be zero or greater.');
      values.push({ label: item[1], value });
      if (values.length > 20) throw new Error('Pie charts are limited to 20 segments.');
    }
    const total = values.reduce((sum, item) => sum + item.value, 0);
    if (!values.length || total <= 0) throw new Error('Add at least one positive value to the pie chart.');
    const palette = ['#7771c9','#3b9b83','#e19a42','#4f86b7','#c76e87','#7d9b58','#9a79b5','#d0a14b','#538f9a','#ba7750'];
    const cx = 230, cy = 275, radius = 155;
    let angle = -Math.PI / 2;
    const shapes = [];
    values.forEach((item,index) => {
      const portion = item.value / total;
      const next = angle + portion * Math.PI * 2;
      if (portion > 0.999999) {
        shapes.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${palette[index % palette.length]}"/>`);
      } else if (portion > 0) {
        const x1 = cx + Math.cos(angle) * radius, y1 = cy + Math.sin(angle) * radius;
        const x2 = cx + Math.cos(next) * radius, y2 = cy + Math.sin(next) * radius;
        const large = portion > 0.5 ? 1 : 0;
        shapes.push(`<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${palette[index % palette.length]}" stroke="#ffffff" stroke-width="2"/>`);
      }
      angle = next;
    });
    const legend = values.map((item,index) => {
      const y = 135 + index * 30;
      const pct = (item.value / total * 100).toFixed(1).replace(/\.0$/, '');
      return `<rect x="455" y="${y-12}" width="14" height="14" rx="3" fill="${palette[index % palette.length]}"/><text x="480" y="${y}" font-family="Arial,sans-serif" font-size="14" fill="#28263a">${escapeXml(item.label.slice(0,70))} — ${pct}%</text>`;
    }).join('');
    const height = Math.max(540, 170 + values.length * 30);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="400" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="23" font-weight="700" fill="#28263a">${escapeXml(title)}</text>${shapes.join('')}${legend}</svg>`;
  }

  function xychartToSvg(source) {
    const lines = String(source).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!/^xychart-beta$/i.test(lines[0] || '')) throw new Error('Start an X/Y chart with "xychart-beta".');
    let title = 'X/Y chart', xTitle = '', yTitle = '', labels = [], values = [], kind = '';
    let min = 0, max = null;
    for (const line of lines.slice(1)) {
      let match = /^title\s+"([^"]{1,120})"$/i.exec(line);
      if (match) { title = match[1]; continue; }
      match = /^x-axis(?:\s+"([^"]{0,80})")?\s*\[([^\]]+)\]$/i.exec(line);
      if (match) { xTitle = match[1] || ''; labels = match[2].split(',').map(value => value.trim().replace(/^["']|["']$/g, '')).filter(Boolean); continue; }
      match = /^y-axis(?:\s+"([^"]{0,80})")?\s+(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?)$/i.exec(line);
      if (match) { yTitle = match[1] || ''; min = Number(match[2]); max = Number(match[3]); continue; }
      match = /^(bar|line)\s*\[([^\]]+)\]$/i.exec(line);
      if (match) {
        if (values.length) throw new Error('This chart editor accepts one data series at a time.');
        kind = match[1].toLowerCase();
        values = match[2].split(',').map(value => Number(value.trim()));
        if (values.some(value => !Number.isFinite(value))) throw new Error('Chart values must be valid numbers.');
        continue;
      }
      throw new Error(`Invalid X/Y chart line: ${line}`);
    }
    if (!labels.length || !values.length || labels.length !== values.length) throw new Error('Add matching x-axis labels and one data series.');
    if (labels.length > 20) throw new Error('X/Y charts are limited to 20 data points.');
    if (max === null) max = Math.max(1, ...values) * 1.1;
    if (!(max > min)) throw new Error('The y-axis maximum must be greater than its minimum.');
    if (values.some(value => value < 0 || value < min || value > max)) throw new Error('Chart values must be non-negative and within the y-axis range.');
    const x0 = 95, y0 = 425, plotW = 650, plotH = 300;
    const y = value => y0 - (value - min) / (max - min) * plotH;
    const x = index => x0 + (labels.length === 1 ? plotW / 2 : index * plotW / (labels.length - 1));
    const shapes = [];
    for (let tick = 0; tick <= 4; tick += 1) {
      const value = min + (max - min) * tick / 4;
      const yy = y(value);
      shapes.push(`<path d="M ${x0} ${yy} H ${x0+plotW}" stroke="#e7e6f0" stroke-width="1"/><text x="${x0-12}" y="${yy+4}" text-anchor="end" font-family="Arial,sans-serif" font-size="12" fill="#77798d">${Number(value.toFixed(2))}</text>`);
    }
    shapes.push(`<path d="M ${x0} 95 V ${y0} H ${x0+plotW}" fill="none" stroke="#77798d" stroke-width="1.5"/>`);
    const spacing = labels.length === 1 ? plotW : plotW / (labels.length - 1);
    if (kind === 'bar') {
      const barWidth = Math.min(54, spacing * 0.58);
      values.forEach((value,index) => {
        const bx = x(index) - barWidth / 2, by = y(value);
        shapes.push(`<rect x="${bx}" y="${by}" width="${barWidth}" height="${Math.max(0,y0-by)}" rx="4" fill="#7771c9"/>`);
      });
    } else {
      const points = values.map((value,index)=>`${x(index)},${y(value)}`).join(' ');
      shapes.push(`<polyline points="${points}" fill="none" stroke="#7771c9" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
      values.forEach((value,index)=>shapes.push(`<circle cx="${x(index)}" cy="${y(value)}" r="5" fill="#ffffff" stroke="#7771c9" stroke-width="3"/>`));
    }
    labels.forEach((label,index)=>shapes.push(`<text x="${x(index)}" y="452" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" fill="#55596c">${escapeXml(label.slice(0,24))}</text>`));
    if (xTitle) shapes.push(`<text x="420" y="510" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#55596c">${escapeXml(xTitle)}</text>`);
    if (yTitle) shapes.push(`<text transform="translate(25 275) rotate(-90)" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#55596c">${escapeXml(yTitle)}</text>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="540" viewBox="0 0 840 540"><rect width="100%" height="100%" fill="#ffffff"/><text x="420" y="55" text-anchor="middle" font-family="Arial,sans-serif" font-size="23" font-weight="700" fill="#28263a">${escapeXml(title)}</text>${shapes.join('')}</svg>`;
  }

  function flowchartToSvg(source) {
    const firstLine = String(source || '').trim().split(/\r?\n/, 1)[0].trim();
    if (/^pie(?:\s+showData)?$/i.test(firstLine)) return pieToSvg(source);
    if (/^xychart-beta$/i.test(firstLine)) return xychartToSvg(source);
    const graph = parse(source);
    const vertical = graph.direction === 'TD' || graph.direction === 'TB' || graph.direction === 'BT';
    const incoming = new Map(graph.nodes.map(node => [node.id, 0]));
    const outgoing = new Map(graph.nodes.map(node => [node.id, []]));
    for (const edge of graph.edges) {
      incoming.set(edge.to, (incoming.get(edge.to) || 0) + 1);
      outgoing.get(edge.from).push(edge.to);
    }
    const ranks = new Map();
    const queue = graph.nodes.filter(node => incoming.get(node.id) === 0).map(node => node.id);
    if (!queue.length) queue.push(graph.nodes[0].id);
    queue.forEach(id => ranks.set(id, 0));
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const id = queue[cursor];
      for (const target of outgoing.get(id) || []) {
        if (!ranks.has(target)) {
          ranks.set(target, (ranks.get(id) || 0) + 1);
          queue.push(target);
        }
      }
    }
    let maxRank = Math.max(0, ...ranks.values());
    for (const node of graph.nodes) if (!ranks.has(node.id)) ranks.set(node.id, ++maxRank);
    const layers = new Map();
    for (const node of graph.nodes) {
      const rank = ranks.get(node.id);
      if (!layers.has(rank)) layers.set(rank, []);
      layers.get(rank).push(node);
    }
    const orderedRanks = [...layers.keys()].sort((a,b)=>a-b);
    const longest = Math.max(...[...layers.values()].map(layer=>layer.length));
    const width = vertical ? Math.max(320, longest * 230 + 90) : orderedRanks.length * 270 + 100;
    const height = vertical ? orderedRanks.length * 170 + 100 : Math.max(220, longest * 160 + 70);
    const positions = new Map();
    orderedRanks.forEach((rank, layerIndex) => {
      const layer = layers.get(rank);
      layer.forEach((node, index) => {
        let x = vertical ? 65 + index * 230 : 65 + layerIndex * 270;
        let y = vertical ? 55 + layerIndex * 170 : 55 + index * 160;
        if (graph.direction === 'BT') y = height - y - 70;
        if (graph.direction === 'RL') x = width - x - 140;
        positions.set(node.id, { x, y, width: 150, height: 70, cx:x+75, cy:y+35 });
      });
    });
    const shapes = [];
    for (const edge of graph.edges) {
      const a = positions.get(edge.from), b = positions.get(edge.to);
      const x1 = vertical ? a.cx : (graph.direction === 'RL' ? a.x : a.x + a.width);
      const y1 = vertical ? (graph.direction === 'BT' ? a.y : a.y + a.height) : a.cy;
      const x2 = vertical ? b.cx : (graph.direction === 'RL' ? b.x + b.width : b.x);
      const y2 = vertical ? (graph.direction === 'BT' ? b.y + b.height : b.y) : b.cy;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      shapes.push(`<path d="M ${x1} ${y1} L ${mx} ${my} L ${x2} ${y2}" fill="none" stroke="#7771c9" stroke-width="2" marker-end="url(#bd-arrow)"/>`);
      if (edge.label) shapes.push(`<text x="${mx}" y="${my-7}" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#38364a">${escapeXml(edge.label)}</text>`);
    }
    for (const node of graph.nodes) {
      const p = positions.get(node.id), label = String(node.label || node.id).slice(0,100);
      let shape = '';
      if (node.shape === 'diamond') shape = `<polygon points="${p.cx},${p.y} ${p.x+p.width},${p.cy} ${p.cx},${p.y+p.height} ${p.x},${p.cy}" fill="#f1efff" stroke="#7771c9" stroke-width="2"/>`;
      else if (node.shape === 'circle') shape = `<ellipse cx="${p.cx}" cy="${p.cy}" rx="67" ry="32" fill="#f1efff" stroke="#7771c9" stroke-width="2"/>`;
      else shape = `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}" rx="${node.shape === 'round' ? 22 : 7}" fill="#f1efff" stroke="#7771c9" stroke-width="2"/>`;
      const lines = label.split(/\n/).slice(0,3);
      const firstY = p.cy - (lines.length - 1) * 8;
      const text = lines.map((value,index)=>`<tspan x="${p.cx}" dy="${index===0 ? 0 : 17}">${escapeXml(value.slice(0,42))}</tspan>`).join('');
      shapes.push(shape + `<text x="${p.cx}" y="${firstY}" text-anchor="middle" dominant-baseline="middle" font-family="Arial,sans-serif" font-size="14" fill="#28263a">${text}</text>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><marker id="bd-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#7771c9"/></marker></defs><rect width="100%" height="100%" fill="#ffffff"/>${shapes.join('')}</svg>`;
  }

  return { MAX_SOURCE_CHARS, MAX_LINES, MAX_NODES, MAX_EDGES, parse, flowchartToSvg, pieToSvg, xychartToSvg };
});
