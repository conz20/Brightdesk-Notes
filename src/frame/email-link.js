'use strict';

const MAX_LENGTH = 1900; // Windows mail programs cut or refuse longer links.

// The message opens in the person's own mail program. Brightdesk never sends it.
function buildEmailLink({ subject = '', body = '' } = {}) {
  const clean = (value, limit) =>
    String(value ?? '')
      .replace(/\r\n?/g, '\n')
      .slice(0, limit)
      .toWellFormed();
  const encode = value => encodeURIComponent(value.toWellFormed().replace(/\n/g, '\r\n'));
  const start = `mailto:?subject=${encodeURIComponent(clean(subject, 200).replace(/\n/g, ' '))}&body=`;
  const text = clean(body, 20000);
  if (start.length + encode(text).length <= MAX_LENGTH) return { link: start + encode(text), shortened: false };
  let low = 0;
  let high = text.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (start.length + encode(`${text.slice(0, middle)}…`).length <= MAX_LENGTH) low = middle;
    else high = middle - 1;
  }
  return { link: start + encode(`${text.slice(0, low)}…`), shortened: true };
}

module.exports = { MAX_LENGTH, buildEmailLink };
