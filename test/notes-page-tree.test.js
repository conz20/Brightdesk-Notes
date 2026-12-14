'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const notes = require('../src/notes-workspace');

test('builds nested page navigation to unlimited depth', () => {
  const pages = [
    { id: 'root', parentId: null, title: 'Root' },
    { id: 'child', parentId: 'root', title: 'Child' },
    { id: 'grandchild', parentId: 'child', title: 'Grandchild' }
  ];
  const tree = notes.buildPageTree(pages);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].children[0].page.id, 'child');
  assert.equal(tree[0].children[0].children[0].page.id, 'grandchild');
});

test('keeps orphaned pages visible as roots instead of hiding them', () => {
  const tree = notes.buildPageTree([{ id: 'orphan', parentId: 'missing', title: 'Orphan' }]);
  assert.equal(tree.length, 1);
  assert.equal(tree[0].page.id, 'orphan');
});

test('does not recurse forever when page relationships contain a cycle', () => {
  const tree = notes.buildPageTree([
    { id: 'a', parentId: 'b', title: 'A' },
    { id: 'b', parentId: 'a', title: 'B' }
  ]);
  assert.equal(tree.length, 2);
});
