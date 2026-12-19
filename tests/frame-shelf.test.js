const test = require('node:test');
const assert = require('node:assert/strict');
const { LIMIT, createShelf } = require('../src/frame/document-shelf');

function plainStore() {
  const items = new Map();
  return {
    all: async () => [...items.values()],
    put: async item => void items.set(item.id, item),
    remove: async id => void items.delete(id)
  };
}

function shelfWithClock() {
  let minute = 0;
  let id = 0;
  return createShelf({
    store: plainStore(),
    now: () => new Date(Date.UTC(2026, 11, 19, 0, (minute += 1))),
    newId: () => `item-${(id += 1)}`
  });
}

test('a document that is put aside can be opened again, newest first', async () => {
  const shelf = shelfWithClock();
  await shelf.add('Roster', '{"a":1}');
  await shelf.add('Budget', '{"b":2}');
  assert.deepEqual(
    (await shelf.list()).map(item => item.name),
    ['Budget', 'Roster']
  );
  assert.equal(await shelf.read('item-1'), '{"a":1}');
  assert.equal('data' in (await shelf.list())[0], false);
});

test('a document without a name still gets one', async () => {
  const shelf = shelfWithClock();
  await shelf.add('  ', '{}');
  assert.equal((await shelf.list())[0].name, 'Untitled');
});

test('opening a document that is gone says so', async () => {
  const shelf = shelfWithClock();
  await shelf.add('Roster', '{}');
  await shelf.remove('item-1');
  await assert.rejects(() => shelf.read('item-1'), /no longer/);
});

test('the list keeps the newest documents only', async () => {
  const shelf = shelfWithClock();
  for (let index = 0; index < LIMIT + 2; index += 1) await shelf.add(`Document ${index}`, '{}');
  const list = await shelf.list();
  assert.equal(list.length, LIMIT);
  assert.equal(list.at(-1).name, 'Document 2');
});
