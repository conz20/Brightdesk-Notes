// Finds tagged lines in pages and works out follow-up dates. A tag is the sign at the start of a line.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskNotesTags = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FRIDAY = 5;
  const CHOICES = [
    ['today', 'Today'],
    ['tomorrow', 'Tomorrow'],
    ['week', 'This week'],
    ['next', 'Next week']
  ];
  // The tags without a box: the sign in front of the line, and what it means.
  const SIGNS = {
    '★': 'important',
    '?': 'question',
    '⚑': 'remember',
    '✎': 'definition',
    '✦': 'highlight',
    '☺': 'contact',
    '⌂': 'address',
    '☎': 'phone'
  };
  const ENTITIES = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    nbsp: ' ',
    '#39': "'"
  };

  const dayAfter = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  const dayText = date => `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;

  // "This week" and "Next week" mean the Friday of that week. Weeks start on Monday.
  function dueDay(kind, today = new Date()) {
    const weekday = today.getDay() || 7;
    if (kind === 'tomorrow') return dayAfter(today, 1);
    if (kind === 'week') return dayAfter(today, Math.max(0, FRIDAY - weekday));
    if (kind === 'next') return dayAfter(today, 7 - weekday + FRIDAY);
    return dayAfter(today, 0);
  }

  function readDay(text) {
    const [, day, month, year] = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(text) || [];
    const index = MONTHS.indexOf(month);
    const date = new Date(Number(year), index, Number(day));
    return index >= 0 && date.getMonth() === index ? date : null;
  }

  const isLate = (due, now = new Date()) => Boolean(due) && due < dayAfter(now, 0);

  const linesOf = html =>
    String(html || '')
      .replace(/<(?:br|hr)\b[^>]*>|<\/(?:p|div|li|h[1-6]|tr|blockquote|pre)>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, name) => ENTITIES[name])
      .split('\n')
      .map(line => line.replace(/\s+/g, ' ').trim());

  function readLine(line) {
    const [, sign, rest] = /^([☐☑★?⚑✎✦☺⌂☎])\ufe0f? ?(.+)$/u.exec(line) || [];
    if (!sign) return null;
    // A sentence does not start with a question mark, so this one is the tag.
    if (SIGNS[sign]) return { kind: SIGNS[sign], done: false, text: rest, due: null };
    const done = sign === '☑';
    const [, day, about] = /^Follow up by (\d{1,2} [A-Z][a-z]{2} \d{4}):? ?(.*)$/.exec(rest) || [];
    const due = day ? readDay(day) : null;
    return due ? { kind: 'followUp', done, text: about || 'Follow up', due } : { kind: 'todo', done, text: rest, due: null };
  }

  const inPage = html => linesOf(html).map(readLine).filter(Boolean);

  // One reminder at nine in the morning for each open follow-up that is still to come.
  function reminders(page, notebookTitle, now = new Date()) {
    return inPage(page.content)
      .filter(({ kind, done }) => kind === 'followUp' && !done)
      .map(({ due, text }, index) => ({
        pageId: `${page.id}:follow-up-${index}`,
        pageTitle: text.slice(0, 190),
        notebookTitle,
        reminderAt: new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9).toISOString()
      }))
      .filter(({ reminderAt }) => new Date(reminderAt) > now);
  }

  return Object.freeze({ CHOICES, SIGNS, dueDay, dayText, isLate, inPage, reminders });
});
