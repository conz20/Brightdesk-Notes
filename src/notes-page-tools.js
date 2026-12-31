// The rules behind the page tools, without a window: sums, calendars, date styles, calendar files and links in Markdown folders.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesPageTools = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  /* ---------- sums typed in the text ---------- */
  const LONGEST_SUM = 200;
  const FUNCTIONS = {
    sqrt: Math.sqrt,
    abs: Math.abs,
    round: Math.round,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log10,
    ln: Math.log
  };
  const CONSTANTS = { pi: Math.PI, e: Math.E };
  const SIGNS = { '×': '*', '÷': '/', '−': '-' };
  const TOKEN = /\s*(?:(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)|([a-z]+)|([-+*/^()%]))/iy;

  function tokensOf(text) {
    const tokens = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length) {
      const found = TOKEN.exec(text);
      if (!found) return null;
      const [, number, word, sign] = found;
      // "1,0005" is not a number people write, so the comma must not be read as a thousand.
      if (number && /[\d,]/.test(text[TOKEN.lastIndex] || '')) return null;
      if (number) tokens.push(Number(number.replaceAll(',', '')));
      else tokens.push(sign || word.toLowerCase());
    }
    return tokens;
  }

  // Works out one whole sum, or answers null when it is not one.
  function calculate(source) {
    const tokens = tokensOf(source.replace(/[×÷−]/g, sign => SIGNS[sign]).trimEnd());
    if (!tokens) return null;
    let at = 0;
    let steps = 0;
    const stop = () => {
      throw new SyntaxError('Not a sum');
    };
    const take = sign => tokens[at] === sign && Boolean(++at);

    function value() {
      const token = tokens[at++];
      if (typeof token === 'number') return token;
      if (token === '(') {
        const inside = sum();
        return take(')') ? inside : stop();
      }
      if (Object.hasOwn(CONSTANTS, token)) return CONSTANTS[token];
      if (!Object.hasOwn(FUNCTIONS, token) || !take('(')) return stop();
      steps++;
      const inside = sum();
      return take(')') ? FUNCTIONS[token](inside) : stop();
    }
    function percent() {
      const number = value();
      if (!take('%')) return number;
      steps++;
      // "200 + 10%" can mean two things, so it gets no answer.
      const before = tokens[at - 3];
      if ([before, tokens[at]].some(sign => sign === '+' || sign === '-')) return stop();
      return number / 100;
    }
    function power() {
      const base = percent();
      if (!take('^')) return base;
      steps++;
      return base ** signed();
    }
    function signed() {
      if (take('-')) return -signed();
      return take('+') ? signed() : power();
    }
    function product() {
      let result = signed();
      while (tokens[at] === '*' || tokens[at] === '/') {
        steps++;
        result = tokens[at++] === '*' ? result * signed() : result / signed();
      }
      return result;
    }
    function sum() {
      let result = product();
      while (tokens[at] === '+' || tokens[at] === '-') {
        steps++;
        result = tokens[at++] === '+' ? result + product() : result - product();
      }
      return result;
    }

    try {
      const result = sum();
      return at === tokens.length && steps > 0 && Number.isFinite(result) && Math.abs(result) < 1e15 ? result : null;
    } catch (error) {
      if (error instanceof SyntaxError) return null;
      throw error;
    }
  }

  // The answer to the sum just before an equals sign at the end of the text, such as "Paint 3 * 12.50 =".
  function answerFor(textBefore) {
    const [, line] = /([^\n]*)=$/.exec(String(textBefore).replace(/\u00a0/g, ' ')) || [];
    if (!line) return null;
    const text = line.slice(-LONGEST_SUM);
    for (let start = 0; start < text.length; start++) {
      if (/\s/.test(text[start]) || /[\p{L}\p{N}_.,]/u.test(text[start - 1] || '')) continue;
      // Half of a longer sum would give a wrong answer, so a sign in front ends the search.
      if (/[-+*/^(%×÷−]\s*$/.test(text.slice(0, start))) continue;
      const result = calculate(text.slice(start));
      if (result !== null) return String(Number(result.toPrecision(10)));
    }
    return null;
  }

  /* ---------- calendars and dates ---------- */
  const escape = text => String(text).replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]);

  // The weeks of a month, each with seven days. Days of other months are null. firstDay is 1 for Monday to 7 for Sunday.
  function weeksOf(year, month, firstDay = 1) {
    const before = (new Date(year, month, 1).getDay() - (firstDay % 7) + 7) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    const cells = [...Array(before).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
  }

  function firstDayOf(language) {
    const locale = new Intl.Locale(language);
    return (locale.getWeekInfo?.() || locale.weekInfo)?.firstDay || 1;
  }

  function calendarHtml(year, months, language) {
    const firstDay = firstDayOf(language);
    const dayName = new Intl.DateTimeFormat(language, { weekday: 'short' });
    const monthName = new Intl.DateTimeFormat(language, {
      month: 'long',
      year: 'numeric',
      calendar: 'gregory'
    });
    // 4 January 2026 was a Sunday.
    const names = Array.from({ length: 7 }, (_, index) => dayName.format(new Date(2026, 0, 4 + (firstDay % 7) + index)));
    return months
      .map(month => {
        const rows = weeksOf(year, month, firstDay).map(week => `<tr>${week.map(day => `<td>${day ?? '<br>'}</td>`).join('')}</tr>`);
        return `<h2>${escape(monthName.format(new Date(year, month, 1)))}</h2><table><tbody><tr>${names.map(name => `<th>${escape(name)}</th>`).join('')}</tr>${rows.join('')}</tbody></table><p><br></p>`;
      })
      .join('');
  }

  const DATE_STYLES = [
    { dateStyle: 'short' },
    { dateStyle: 'medium' },
    { dateStyle: 'long' },
    { dateStyle: 'full' },
    { month: 'long', year: 'numeric' },
    { timeStyle: 'short' },
    { dateStyle: 'medium', timeStyle: 'short' },
    { dateStyle: 'full', timeStyle: 'short' }
  ];
  const dateChoices = (now, language) => {
    const day = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    return [...new Set([...DATE_STYLES.map(style => new Intl.DateTimeFormat(language, style).format(now)), day])];
  };

  /* ---------- calendar files ---------- */
  const calendarText = text =>
    String(text)
      .replace(/[\\;,]/g, sign => `\\${sign}`)
      .replace(/\r?\n/g, '\\n');
  const dayStamp = date => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

  // A line may have 75 bytes. A longer one goes on in the next line after a space.
  function foldLine(line) {
    const encoder = new TextEncoder();
    const parts = [''];
    let size = 0;
    for (const letter of line) {
      const bytes = encoder.encode(letter).length;
      if (size + bytes > 74) {
        parts.push('');
        size = 0;
      }
      parts[parts.length - 1] += letter;
      size += bytes;
    }
    return parts.join('\r\n ');
  }

  // tasks: { id, text, due, page }. The file can be opened by any calendar or task program.
  function calendarFile(tasks, now = new Date()) {
    const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
    const lines = tasks.flatMap(({ id, text, due, page }) => [
      'BEGIN:VTODO',
      `UID:${id}@brightdesk-notes`,
      `DTSTAMP:${stamp}`,
      `DUE;VALUE=DATE:${dayStamp(due)}`,
      `SUMMARY:${calendarText(text)}`,
      `DESCRIPTION:${calendarText(page)}`,
      'STATUS:NEEDS-ACTION',
      'END:VTODO'
    ]);
    return `${['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Brightdesk//Brightdesk Notes//EN', ...lines, 'END:VCALENDAR'].map(foldLine).join('\r\n')}\r\n`;
  }

  /* ---------- folders of Markdown notes ---------- */
  const MARK = '\ue000';
  const CODE = /(^ {0,3}(`{3,}|~{3,})[\s\S]*?(?:^ {0,3}\2[^\n]*$|(?![\s\S]))|`[^`\n]+`)/m;
  const plainPath = path =>
    path
      .replaceAll('\\', '/')
      .replace(/^(?:\.?\/)+/, '')
      .replace(/\.(?:md|markdown)$/i, '')
      .normalize('NFC')
      .toLowerCase();

  function readFrontMatter(source) {
    const [whole, head] = /^\ufeff?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source) || [];
    if (whole === undefined) return { tags: [], text: source.replace(/^\ufeff/, '') };
    const [, inline = '', list = ''] = /^tags:[ \t]*([^\r\n]*)((?:\r?\n[ \t]*-[ \t]+[^\r\n]*)*)/m.exec(head) || [];
    const tags = [...inline.replace(/^\[|\]$/g, '').split(','), ...list.split(/\r?\n[ \t]*-[ \t]+/)]
      .map(tag => tag.trim().replace(/^["'#]+|["']+$/g, ''))
      .filter(tag => tag && tag.length <= 32);
    return {
      tags: [...new Set(tags)].slice(0, 20),
      text: source.slice(whole.length)
    };
  }

  // Finds a note by its path, or by its name alone, the way these folders link to each other.
  function linkFinder(notes) {
    const byPath = new Map();
    const byName = new Map();
    for (const note of notes) {
      const path = plainPath(note.path);
      byPath.set(path, note);
      const name = path.split('/').at(-1);
      if (!byName.has(name)) byName.set(name, note);
    }
    return target => {
      const path = plainPath(target);
      return byPath.get(path) || byName.get(path.split('/').at(-1)) || null;
    };
  }

  // Takes links and embedded files out of the Markdown and leaves a mark for each, so they can be put back in the finished page.
  function takeLinks(text, { findNote, findFile }) {
    const kept = [];
    const mark = item => `${MARK}${kept.push(item) - 1}${MARK}`;
    const decode = target => {
      try {
        return decodeURIComponent(target);
      } catch {
        return target;
      }
    };
    const inText = part =>
      part
        .replace(/!\[\[([^\]\n|#]+)(?:[^\]\n]*)\]\]/g, (whole, target) => {
          const file = findFile(target.trim());
          return file ? mark({ file }) : whole.slice(1);
        })
        .replace(/!\[([^\]\n]*)\]\((?!\w+:)<?([^)>\n]+?)>?(?:\s+"[^"\n]*")?\)/g, (whole, about, target) => {
          const file = findFile(decode(target.trim()));
          return file ? mark({ file, about }) : whole;
        })
        .replace(/\[\[([^\]\n|#]*)(#[^\]\n|]*)?(?:\|([^\]\n]*))?\]\]/g, (_, target, heading = '', shown) => {
          const note = target.trim() && findNote(target.trim());
          const words = (shown || target || heading.slice(1)).trim();
          return note ? mark({ note, words }) : words;
        })
        .replace(/(?<!!)\[([^\]\n]+)\]\((?!\w+:|#)<?([^)>\n#]+?\.(?:md|markdown))(?:#[^)>\n]*)?>?\)/gi, (whole, words, target) => {
          const note = findNote(decode(target.trim()));
          return note ? mark({ note, words }) : whole;
        });
    let rest = text.replaceAll(MARK, '');
    let done = '';
    // Code is shown as it was written, so nothing in it is a link.
    for (let found = CODE.exec(rest); found; found = CODE.exec(rest)) {
      done += inText(rest.slice(0, found.index)) + found[0];
      rest = rest.slice(found.index + found[0].length);
    }
    return { text: done + inText(rest), kept };
  }

  const putBack = (html, kept, show) => html.replace(new RegExp(`${MARK}(\\d+)${MARK}`, 'g'), (_, index) => show(kept[Number(index)]));

  /* ---------- the ruler ---------- */
  const NEAR_RULER = 18;
  // How far a point is along the ruler and across it, measured from its middle.
  function onRuler([x, y], { x: middleX, y: middleY, angle }) {
    const turn = (angle * Math.PI) / 180;
    const [across, down] = [x - middleX, y - middleY];
    return [across * Math.cos(turn) + down * Math.sin(turn), down * Math.cos(turn) - across * Math.sin(turn)];
  }
  // The edge that a pen beside the ruler belongs to: -1, 1, or 0 when it is not beside it.
  function rulerSide(point, ruler) {
    const [along, across] = onRuler(point, ruler);
    const isBeside = Math.abs(along) <= ruler.length / 2 && Math.abs(Math.abs(across) - ruler.thick / 2) <= NEAR_RULER;
    return isBeside ? Math.sign(across) : 0;
  }
  // The nearest place on that edge. The gap keeps half of a thick line from going under the ruler.
  function alongRuler(point, ruler, side, gap = 0) {
    const turn = (ruler.angle * Math.PI) / 180;
    const along = Math.max(-ruler.length / 2, Math.min(ruler.length / 2, onRuler(point, ruler)[0]));
    const across = side * (ruler.thick / 2 + gap);
    return [ruler.x + along * Math.cos(turn) - across * Math.sin(turn), ruler.y + along * Math.sin(turn) + across * Math.cos(turn)];
  }

  /* ---------- linked notes ---------- */
  // What a person names as their source: a web address, or the copied link of a page. Anything else is null.
  function linkedSource(typed, titleOf) {
    const text = String(typed).trim();
    const page = /^brightdesk-notes:([0-9a-f-]{36})$/i.exec(text);
    if (page) {
      const title = titleOf(page[1]);
      return title === null ? null : { address: text, name: title.slice(0, 60) };
    }
    if (!text || text.length > 2000 || /\s/.test(text)) return null;
    const hasScheme = /^https?:\/\//i.test(text);
    // Without https:// it must at least look like example.com, so a plain word is not taken for a site.
    if (!hasScheme && !/^[^/:@]+\.[^/:@.]{2,}(?:[/:?#]|$)/.test(text)) return null;
    const url = URL.parse(hasScheme ? text : `https://${text}`);
    if (!url || url.username || url.password) return null;
    return { address: url.href, name: url.hostname.replace(/^www\./, '') };
  }

  /* ---------- a moment in a recording ---------- */
  const clockTime = seconds => {
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60];
    const shown = parts[0] ? parts : parts.slice(1);
    return shown.map((part, index) => (index ? String(part).padStart(2, '0') : String(part))).join(':');
  };
  const momentAddress = (fileId, seconds) => `brightdesk-notes:${fileId}#${Math.max(0, Math.floor(seconds))}`;
  function readMoment(address) {
    const found = /^brightdesk-notes:([0-9a-f-]{36})#(\d{1,6})$/i.exec(String(address));
    return found ? { id: found[1], seconds: Number(found[2]) } : null;
  }

  return Object.freeze({
    clockTime,
    momentAddress,
    readMoment,
    linkedSource,
    rulerSide,
    alongRuler,
    answerFor,
    weeksOf,
    firstDayOf,
    calendarHtml,
    dateChoices,
    calendarFile,
    readFrontMatter,
    linkFinder,
    takeLinks,
    putBack,
    escape
  });
});
