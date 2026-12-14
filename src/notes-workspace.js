/*
 * Brightdesk Notes page hierarchy.
 * Turns a flat list of pages ({ id, parentId, ... }) into a nested tree of
 * { page, children } nodes for the navigation pane. Subpages nest to any depth.
 * Pages are never hidden: a page whose parent is missing, or whose ancestors
 * form a cycle, is shown at the top level instead.
 */
(function (root) {
  "use strict";

  function reachesTop(page, byId) {
    const seen = new Set();
    let current = page;
    while (current) {
      if (seen.has(current.id)) return false;
      seen.add(current.id);
      const parentId = current.parentId;
      if (parentId === null || parentId === undefined || !byId.has(parentId))
        return true;
      current = byId.get(parentId);
    }
    return true;
  }

  function buildPageTree(pages) {
    const list = Array.isArray(pages)
      ? pages.filter((page) => page && page.id !== undefined)
      : [];
    const byId = new Map(list.map((page) => [page.id, page]));
    const nodes = new Map(
      list.map((page) => [page.id, { page, children: [] }]),
    );
    const roots = [];

    for (const page of list) {
      const node = nodes.get(page.id);
      const hasParent =
        page.parentId !== null &&
        page.parentId !== undefined &&
        page.parentId !== page.id &&
        byId.has(page.parentId);
      if (hasParent && reachesTop(page, byId)) {
        nodes.get(page.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  const api = { buildPageTree };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BrightdeskNotesWorkspace = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
