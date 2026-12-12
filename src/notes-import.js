'use strict';
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesImport = api;
})(typeof window !== 'undefined' ? window : globalThis, function() {
  const MAX_IMPORT_CHARS = 2 * 1024 * 1024;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);
  function inlineMarkdown(value) {
    let text = String(value), tokens = [];
    let tokenPrefix = '\uE000BRIGHTDESKNOTE';
    while (text.includes(tokenPrefix)) tokenPrefix += 'X';
    const hold = html => {
      const key = `${tokenPrefix}${tokens.length}\uE001`;
      tokens.push(html);
      return key;
    };
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt) => hold(escapeHtml(alt ? `[Image: ${alt}]` : '[Image]')));
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_, label, url) => hold(`<a href="${escapeHtml(url)}" rel="noopener">${escapeHtml(label)}</a>`));
    text = escapeHtml(text);
    text = text.replace(/`([^`]+)`/g, (_, code) => hold(`<code>${code}</code>`));
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    text = text.replace(/_([^_]+)_/g, '<em>$1</em>');
    const tokenPattern = new RegExp(tokenPrefix + '(\\d+)\\uE001', 'g');
    return text.replace(tokenPattern, (_, index) => tokens[Number(index)] || '');
  }

  function markdownToHtml(source) {
    const text = String(source ?? '');
    if (text.length > MAX_IMPORT_CHARS) throw new Error('Imported note files must be 2 MB or smaller.');
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const output = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }
      if (/^\s*```/.test(line)) {
        const language = line.trim().slice(3).trim().split(/\s+/)[0];
        i += 1;
        const code = [];
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i++]);
        if (i < lines.length) i += 1;
        output.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
        continue;
      }
      const heading = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading) {
        const level = heading[1].length;
        output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
        i += 1; continue;
      }
      if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) {
        output.push('<hr>'); i += 1; continue;
      }
      if (/^\s*>/.test(line)) {
        const quote = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ''));
        output.push(`<blockquote><p>${quote.map(inlineMarkdown).join('<br>')}</p></blockquote>`);
        continue;
      }
      const unordered = /^\s*[-*+]\s+/.test(line);
      const ordered = /^\s*\d+\.\s+/.test(line);
      if (unordered || ordered) {
        const items = [];
        while (i < lines.length) {
          const item = unordered ? /^\s*[-*+]\s+(.+)$/.exec(lines[i]) : /^\s*\d+\.\s+(.+)$/.exec(lines[i]);
          if (!item) break;
          items.push(`<li>${inlineMarkdown(item[1])}</li>`); i += 1;
        }
        output.push(`<${unordered ? 'ul' : 'ol'}>${items.join('')}</${unordered ? 'ul' : 'ol'}>`);
        continue;
      }
      const paragraph = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !/^\s*```/.test(lines[i]) &&
        !/^(#{1,3})\s+/.test(lines[i]) && !/^\s*>/.test(lines[i]) &&
        !/^\s*[-*+]\s+/.test(lines[i]) && !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(lines[i])) {
        paragraph.push(lines[i].trim()); i += 1;
      }
      output.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`);
    }
    return output.join('');
  }

  function textToHtml(source) {
    const text = String(source ?? '');
    if (text.length > MAX_IMPORT_CHARS) throw new Error('Imported note files must be 2 MB or smaller.');
    return text.split(/\r\n?|\n/).map(line => line.trim() ? `<p>${escapeHtml(line)}</p>` : '').join('');
  }

  return { MAX_IMPORT_CHARS, escapeHtml, inlineMarkdown, markdownToHtml, textToHtml };
});
