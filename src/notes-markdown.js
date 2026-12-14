'use strict';

const MAX_MARKDOWN_CHARACTERS = 2 * 1024 * 1024;
const VOID_TAGS = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK', 'SOURCE', 'WBR']);

function assertMarkdownSize(value, label) {
  if (typeof value !== 'string') throw new TypeError(label + ' must be text.');
  if (value.length > MAX_MARKDOWN_CHARACTERS) {
    throw new RangeError('Markdown content exceeds the 2 MB size limit.');
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function decodeHtml(value) {
  return String(value).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|#39|nbsp);/gi, (match, entity) => {
    const name = entity.toLowerCase();
    if (name === 'amp') return '&';
    if (name === 'lt') return '<';
    if (name === 'gt') return '>';
    if (name === 'quot') return '"';
    if (name === 'apos' || name === '#39') return "'";
    if (name === 'nbsp') return ' ';
    const numeric = name.startsWith('#x') ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    if (!Number.isInteger(numeric) || numeric < 0 || numeric > 0x10ffff || (numeric >= 0xd800 && numeric <= 0xdfff)) return match;
    try { return String.fromCodePoint(numeric); } catch { return match; }
  });
}

function safeMarkdownUrl(value) {
  const candidate = String(value || '').trim();
  if (!candidate || candidate.length > 2048 || /[\u0000-\u0020\u007f]/.test(candidate)) return null;
  try {
    const url = new URL(candidate);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function findClosingDelimiter(source, delimiter, start) {
  let index = start;
  while ((index = source.indexOf(delimiter, index)) >= 0) {
    if (source[index - 1] !== '\\') return index;
    index += delimiter.length;
  }
  return -1;
}

function parseInline(source, depth = 0) {
  if (depth > 8) return escapeHtml(source);
  let output = '';
  for (let index = 0; index < source.length;) {
    if (source[index] === '\\' && index + 1 < source.length && /[\\\x60*_{}[\]()#+.!|>~-]/.test(source[index + 1])) {
      output += escapeHtml(source[index + 1]);
      index += 2;
      continue;
    }

    if (source[index] === '\x60') {
      let runLength = 1;
      while (source[index + runLength] === '\x60') runLength += 1;
      const delimiter = '\x60'.repeat(runLength);
      const end = findClosingDelimiter(source, delimiter, index + runLength);
      if (end >= 0) {
        const code = source.slice(index + runLength, end).replace(/\n/g, ' ');
        output += '<code>' + escapeHtml(code) + '</code>';
        index = end + runLength;
        continue;
      }
    }

    if (source[index] === '!' && source[index + 1] === '[') {
      const image = source.slice(index).match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
      if (image) {
        output += escapeHtml('[image: ' + image[1] + ']');
        index += image[0].length;
        continue;
      }
    }

    if (source[index] === '[') {
      const link = source.slice(index).match(/^\[([^\]]+)\]\((<[^>]+>|[^)\s]+)(?:\s+"[^"]*")?\)/);
      if (link) {
        const rawUrl = link[2].startsWith('<') ? link[2].slice(1, -1) : link[2];
        const safeUrl = safeMarkdownUrl(rawUrl);
        output += safeUrl
          ? '<a href="' + escapeHtml(safeUrl) + '" rel="noopener noreferrer">' + parseInline(link[1], depth + 1) + '</a>'
          : escapeHtml('[' + link[1] + ']');
        index += link[0].length;
        continue;
      }
    }

    let matched = false;
    for (const [delimiter, tag] of [['**', 'strong'], ['__', 'strong'], ['~~', 'del'], ['*', 'em'], ['_', 'em']]) {
      if (!source.startsWith(delimiter, index)) continue;
      const end = findClosingDelimiter(source, delimiter, index + delimiter.length);
      if (end <= index + delimiter.length) continue;
      const inner = source.slice(index + delimiter.length, end);
      if (!inner.trim()) continue;
      if (delimiter.includes('_')) {
        const before = source[index - 1] || '';
        const after = source[end + delimiter.length] || '';
        if (/[A-Za-z0-9]/.test(before) || /[A-Za-z0-9]/.test(after)) continue;
      }
      if (/\s/.test(source[index + delimiter.length]) || /\s/.test(source[end - 1])) continue;
      output += '<' + tag + '>' + parseInline(inner, depth + 1) + '</' + tag + '>';
      index = end + delimiter.length;
      matched = true;
      break;
    }
    if (matched) continue;

    const character = String.fromCodePoint(source.codePointAt(index));
    output += escapeHtml(character);
    index += character.length;
  }
  return output;
}

function splitTableRow(line) {
  let value = String(line || '').trim();
  if (value.startsWith('|')) value = value.slice(1);
  if (value.endsWith('|') && !value.endsWith('\\|')) value = value.slice(0, -1);
  return value.split(/(?<!\\)\|/).map(cell => cell.replace(/\\\|/g, '|').trim());
}

function isTableDelimiter(line) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')));
}

function isUnorderedList(line) { return /^ {0,3}[-+*]\s+/.test(line); }
function isOrderedList(line) { return /^ {0,3}\d{1,9}[.)]\s+/.test(line); }
function isBlockStart(lines, index) {
  const line = lines[index] || '';
  return /^ {0,3}(#{1,6})\s+/.test(line) ||
    /^ {0,3}(\x60{3,}|~{3,})/.test(line) ||
    /^ {0,3}>/.test(line) ||
    /^ {0,3}(?:(?:[-+*]\s+)|(?:\d{1,9}[.)]\s+))/.test(line) ||
    /^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line) ||
    (index + 1 < lines.length && line.includes('|') && isTableDelimiter(lines[index + 1]));
}

function parseBlocks(lines, start = 0, stopAtQuote = false) {
  let html = '';
  let index = start;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }
    if (stopAtQuote && !/^ {0,3}>/.test(line)) break;

    const fence = line.match(/^ {0,3}(\x60{3,}|~{3,})\s*([A-Za-z0-9_-]{0,32})\s*$/);
    if (fence) {
      const marker = fence[1];
      const info = fence[2];
      index += 1;
      const codeLines = [];
      while (index < lines.length && !new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$').test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      const className = info ? ' class="language-' + escapeHtml(info.toLowerCase()) + '"' : '';
      html += '<pre><code' + className + '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>';
      continue;
    }

    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      html += '<h' + level + '>' + parseInline(heading[2]) + '</h' + level + '>';
      index += 1;
      continue;
    }

    if (/^ {0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
      html += '<hr>';
      index += 1;
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const quoteLines = [];
      while (index < lines.length && /^ {0,3}>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^ {0,3}> ?/, ''));
        index += 1;
      }
      html += '<blockquote>' + parseBlocks(quoteLines, 0, false) + '</blockquote>';
      continue;
    }

    if (index + 1 < lines.length && line.includes('|') && isTableDelimiter(lines[index + 1])) {
      const headers = splitTableRow(line);
      const separators = splitTableRow(lines[index + 1]);
      if (headers.length === separators.length) {
        html += '<table><thead><tr>' + headers.map(cell => '<th>' + parseInline(cell) + '</th>').join('') + '</tr></thead><tbody>';
        index += 2;
        while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
          const cells = splitTableRow(lines[index]);
          html += '<tr>' + headers.map((_value, column) => '<td>' + parseInline(cells[column] || '') + '</td>').join('') + '</tr>';
          index += 1;
        }
        html += '</tbody></table>';
        continue;
      }
    }

    if (isUnorderedList(line) || isOrderedList(line)) {
      const ordered = isOrderedList(line);
      const tag = ordered ? 'ol' : 'ul';
      const items = [];
      while (index < lines.length && (ordered ? isOrderedList(lines[index]) : isUnorderedList(lines[index]))) {
        const match = ordered
          ? lines[index].match(/^ {0,3}\\d{1,9}[.)]\\s+(.+)$/)
          : lines[index].match(/^ {0,3}[-+*]\\s+(.+)$/);
        const item = match ? match[1] : '';
        const task = item.match(/^\\[([ xX])\\]\\s*(.*)$/);
        items.push({
          text: task ? task[2] : item,
          checked: task ? task[1].toLowerCase() === 'x' : null
        });
        index += 1;
      }
      const isTaskList = !ordered && items.length > 0 && items.every(item => item.checked !== null);
      if (isTaskList) {
        html += '<ul class="notes-checklist">' + items.map(item =>
          '<li><input type="checkbox"' + (item.checked ? ' checked' : '') + '>' + parseInline(item.text) + '</li>'
        ).join('') + '</ul>';
      } else {
        html += '<' + tag + '>' + items.map(item => {
          const text = item.checked === null ? item.text : (item.checked ? '☑ ' : '☐ ') + item.text;
          return '<li>' + parseInline(text) + '</li>';
        }).join('') + '</' + tag + '>';
      }
      continue;
    }

    const paragraph = [];
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    if (!paragraph.length) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    html += '<p>' + parseInline(paragraph.join(' ')) + '</p>';
  }
  return html;
}

function markdownToHtml(source) {
  assertMarkdownSize(source, 'Markdown source');
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return parseBlocks(normalized.split('\n'));
}

function parseHtmlFragment(html) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  const tokenPattern = /<!--[\s\S]*?-->|<![^>]*>|<\/?[A-Za-z][^>]*>|[^<]+|</g;
  let match;
  while ((match = tokenPattern.exec(html))) {
    const token = match[0];
    if (token.startsWith('<!--') || token.startsWith('<!')) continue;
    if (token.startsWith('</')) {
      const closing = token.match(/^<\/\s*([A-Za-z0-9:-]+)\s*>$/);
      if (!closing) continue;
      const tag = closing[1].toUpperCase();
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }
    if (token.startsWith('<')) {
      const opening = token.match(/^<\s*([A-Za-z0-9:-]+)/);
      if (!opening) {
        stack[stack.length - 1].children.push({ type: 'text', value: '<' });
        continue;
      }
      const tag = opening[1].toUpperCase();
      const attributes = {};
      const rest = token.slice(opening[0].length, token.lastIndexOf('>'));
      const attributePattern = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\\x60]+))/g;
      let attribute;
      while ((attribute = attributePattern.exec(rest))) {
        attributes[attribute[1].toLowerCase()] = decodeHtml(attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
      }
      const node = { type: 'element', tag, attributes, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!VOID_TAGS.has(tag) && !/\/\s*>$/.test(token)) stack.push(node);
      continue;
    }
    stack[stack.length - 1].children.push({ type: 'text', value: decodeHtml(token) });
  }
  return root;
}

function escapeMarkdownText(value) {
  return String(value).replace(/([\\\x60*_[\]<>#!|])/g, '\\$1');
}

function codeFence(value) {
  const runs = String(value).match(/\x60+/g) || [];
  return '\x60'.repeat(Math.max(3, ...runs.map(run => run.length + 1)));
}

function inlineMarkdown(node, options = {}) {
  if (!node) return '';
  if (node.type === 'text') return escapeMarkdownText(node.value);
  const children = (node.children || []).map(child => inlineMarkdown(child, options)).join('');
  switch (node.tag) {
    case 'BR': return '  \n';
    case 'STRONG':
    case 'B': return '**' + children + '**';
    case 'EM':
    case 'I': return '*' + children + '*';
    case 'S':
    case 'STRIKE':
    case 'DEL': return '~~' + children + '~~';
    case 'CODE': {
      const value = (node.children || []).map(child => child.type === 'text' ? child.value : inlineMarkdown(child, options)).join('');
      const fence = codeFence(value);
      return fence + value.replace(/\n/g, ' ') + fence;
    }
    case 'SUB': return '~' + children + '~';
    case 'SUP': return '^' + children + '^';
    case 'A': {
      const href = safeMarkdownUrl(node.attributes?.href);
      return href ? '[' + children + '](' + href.replace(/\)/g, '%29') + ')' : children;
    }
    case 'SPAN': {
      if (node.attributes?.class === 'notes-equation') {
        const label = node.attributes['aria-label'] || '';
        const prefix = options.equationLabelPrefix || '';
        if (prefix && label.startsWith(prefix)) return label.slice(prefix.length);
        if (label) return label.replace(/^[^:]{1,80}:\s*/, '') || children;
      }
      return children;
    }
    default: return children;
  }
}

function renderList(node, ordered, options) {
  const items = (node.children || []).filter(child => child.type === 'element' && child.tag === 'LI');
  return items.map((item, index) => {
    const children = item.children || [];
    const toggle = children.find(child =>
      child.type === 'element' && child.tag === 'INPUT' && child.attributes?.type === 'checkbox'
    );
    const content = children.filter(child => child !== toggle)
      .map(child => renderBlock(child, options, true)).join('').trim();
    const prefix = ordered ? (index + 1) + '. ' : '- ';
    const task = toggle
      ? '[' + (Object.prototype.hasOwnProperty.call(toggle.attributes || {}, 'checked') ? 'x' : ' ') + '] '
      : '';
    return prefix + task + content.replace(/\\n/g, '\\n  ');
  }).join('\\n') + '\\n\\n';
}

function tableMarkdown(node, options) {
  const rows = [];
  const collectRows = current => {
    for (const child of current.children || []) {
      if (child.type === 'element' && child.tag === 'TR') rows.push(child);
      else if (child.type === 'element' && ['THEAD', 'TBODY', 'TFOOT'].includes(child.tag)) collectRows(child);
    }
  };
  collectRows(node);
  if (!rows.length) return '';
  const toCells = row => (row.children || [])
    .filter(cell => cell.type === 'element' && ['TD', 'TH'].includes(cell.tag))
    .map(cell => inlineMarkdown(cell, options).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim());
  const matrix = rows.map(toCells);
  const width = Math.max(1, ...matrix.map(row => row.length));
  const normalise = row => Array.from({ length: width }, (_, index) => row[index] || '');
  const header = normalise(matrix[0]);
  const output = [
    '| ' + header.join(' | ') + ' |',
    '| ' + header.map(() => '---').join(' | ') + ' |',
    ...matrix.slice(1).map(row => '| ' + normalise(row).join(' | ') + ' |')
  ];
  return output.join('\n') + '\n\n';
}

function renderBlock(node, options = {}, inlineOnly = false) {
  if (!node) return '';
  if (node.type === 'text') return escapeMarkdownText(node.value);
  if (node.tag === 'SVG' || node.attributes?.['data-notes-diagram-render'] === '1') return '';
  if (inlineOnly) return inlineMarkdown(node, options);

  if (node.tag === 'PRE') {
    const codeNode = (node.children || []).find(child => child.type === 'element' && child.tag === 'CODE');
    const value = (codeNode || node).children.map(child => child.type === 'text' ? child.value : inlineMarkdown(child, options)).join('');
    const isDiagram = node.attributes?.class === 'notes-diagram-source' && node.attributes?.['data-notes-diagram'] === '1';
    const info = isDiagram ? 'brightdesk-diagram' : (() => {
      const match = (codeNode?.attributes?.class || '').match(/(?:^|\s)language-([A-Za-z0-9_-]{1,32})(?:\s|$)/);
      return match?.[1] || '';
    })();
    const fence = codeFence(value);
    return fence + info + '\n' + value.replace(/\n+$/, '') + '\n' + fence + '\n\n';
  }
  if (/^H[1-6]$/.test(node.tag)) return '#'.repeat(Number(node.tag[1])) + ' ' + inlineMarkdown(node, options).trim() + '\n\n';
  if (node.tag === 'P') return inlineMarkdown(node, options).trim() + '\n\n';
  if (node.tag === 'UL' || node.tag === 'OL') return renderList(node, node.tag === 'OL', options);
  if (node.tag === 'BLOCKQUOTE') {
    const inner = (node.children || []).map(child => renderBlock(child, options)).join('').trim();
    return inner.split('\n').map(line => line ? '> ' + line : '>').join('\n') + '\n\n';
  }
  if (node.tag === 'HR') return '---\n\n';
  if (node.tag === 'TABLE') return tableMarkdown(node, options);
  if (node.tag === 'DIV') return (node.children || []).map(child => renderBlock(child, options)).join('');
  return (node.children || []).map(child => renderBlock(child, options)).join('');
}

function htmlToMarkdown(html, options = {}) {
  assertMarkdownSize(html, 'HTML content');
  const tree = parseHtmlFragment(html);
  const markdown = tree.children.map(child => renderBlock(child, options)).join('');
  return markdown.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

const api = Object.freeze({ MAX_MARKDOWN_CHARACTERS, markdownToHtml, htmlToMarkdown });

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesMarkdown = api;
