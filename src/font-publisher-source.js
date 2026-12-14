'use strict';

const registry = require('./vendor/brightdesk-fonts/publisher-source-registry.json');

const APPROVED_MICROSOFT_APTOS_PAGE = 'https://www.microsoft.com/en-us/download/details.aspx?id=106087';
const APPROVED_MICROSOFT_APTOS_REFERENCE = 'https://learn.microsoft.com/en-us/typography/font-list/aptos';
const APTOS_FAMILIES = Object.freeze(['Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif']);

function resolveOfficialFontPublisherUrl(sourceId) {
  if (sourceId !== 'microsoft-aptos') return null;
  if (!registry || registry.schemaVersion !== 1 || !Array.isArray(registry.sources)) return null;
  const matches = registry.sources.filter(record => record && record.id === sourceId);
  if (matches.length !== 1) return null;
  const record = matches[0];
  if (record.publisherName !== 'Microsoft' || record.sourceKind !== 'official-publisher-download-page'
    || record.pageUrl !== APPROVED_MICROSOFT_APTOS_PAGE || record.referenceUrl !== APPROVED_MICROSOFT_APTOS_REFERENCE
    || !Array.isArray(record.fontFamilies) || JSON.stringify(record.fontFamilies) !== JSON.stringify(APTOS_FAMILIES)
    || record.redistributionAllowed !== false || record.brightdeskFetchAllowed !== false
    || record.brightdeskCacheAllowed !== false || record.brightdeskPackageAllowed !== false
    || record.automaticDownloadAllowed !== false || record.userInitiatedExternalOpenOnly !== true
    || record.installationOwner !== 'user-outside-brightdesk') return null;
  const page = new URL(record.pageUrl);
  if (page.protocol !== 'https:' || page.hostname !== 'www.microsoft.com'
    || page.pathname !== '/en-us/download/details.aspx' || page.search !== '?id=106087'
    || page.username || page.password || page.hash) return null;
  return APPROVED_MICROSOFT_APTOS_PAGE;
}

module.exports = { resolveOfficialFontPublisherUrl };
