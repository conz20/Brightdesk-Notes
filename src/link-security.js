'use strict';

function validateExternalLink(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Enter a valid link.');
  const input = value.trim();
  if (input.length > 2048) throw new Error('Links must be 2048 characters or fewer.');
  let url;
  try { url = new URL(input); }
  catch { throw new Error('Enter a valid link.'); }
  if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) {
    throw new Error('Only web addresses and email links are allowed.');
  }
  if (url.username || url.password) throw new Error('Links containing credentials are not allowed.');
  if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.hostname) {
    throw new Error('Enter a valid web address.');
  }
  if (url.protocol === 'mailto:' && (!url.pathname || !url.pathname.includes('@'))) {
    throw new Error('Enter a valid email address.');
  }
  return url.href;
}

module.exports = { validateExternalLink };
