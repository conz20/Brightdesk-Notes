/**
 * The only places Brightdesk may download a font from. Every address must point
 * at an exact upstream commit in the publisher's own repository, so the bytes a
 * customer receives are the bytes whose licence and checksum were reviewed.
 */
export const OFFICIAL_FONT_SOURCES = Object.freeze([
  Object.freeze({ id: 'google-fonts', publisher: 'Google Fonts', repository: 'google/fonts' }),
  Object.freeze({ id: 'microsoft-cascadia-code', publisher: 'Microsoft', repository: 'microsoft/cascadia-code' }),
  Object.freeze({ id: 'microsoft-skeena', publisher: 'Microsoft', repository: 'microsoft/Skeena-Indigenous-Typeface' }),
  Object.freeze({ id: 'tinos', publisher: 'The Tinos Project', repository: 'googlefonts/tinos' }),
  Object.freeze({ id: 'sil-global', publisher: 'SIL Global', repository: 'silnrsi/fonts' }),
  Object.freeze({ id: 'noto-cjk', publisher: 'Noto CJK', repository: 'notofonts/noto-cjk' }),
  Object.freeze({ id: 'maple-mono', publisher: 'Maple Mono', repository: 'subframe7536/maple-font' }),
  Object.freeze({ id: 'sunghyun-sans', publisher: 'Sunghyun Sans', repository: 'anaclumos/sunghyun-sans' })
]);

const HOST = 'raw.githubusercontent.com';
const REVISION = /^[a-f0-9]{40}$/;

export function officialFileUrl(repository, revision, filePath) {
  const url = `https://${HOST}/${repository}/${revision}/${filePath.split('/').map(encodeURIComponent).join('/')}`;
  officialSourceFor(url);
  return url;
}

/** Return the approved source for a URL, or throw when the URL is not approved. */
export function officialSourceFor(value) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError('Brightdesk Fonts: the font address is not a valid URL.'); }
  const segments = url.pathname.split('/').slice(1);
  const source = OFFICIAL_FONT_SOURCES.find(item => item.repository === segments.slice(0, 2).join('/'));
  if (url.protocol !== 'https:' || url.host !== HOST || url.username || url.password || url.search || url.hash ||
      !source || !REVISION.test(segments[2] ?? '') || segments.length < 4 || segments.some(segment => !segment)) {
    throw new TypeError('Brightdesk Fonts: the font address is not an approved, pinned official source.');
  }
  return source;
}
