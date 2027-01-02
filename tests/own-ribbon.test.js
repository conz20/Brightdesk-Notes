const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ribbon = require('../src/frame/own-ribbon.js');

// Tabs as a product lists them.
const usual = ['home', 'insert', 'design', 'layout', 'references', 'mailings', 'review', 'view', 'help'];

test('with nothing saved the ribbon is the usual one', () => {
  const model = ribbon.read(null, usual);
  assert.deepEqual(ribbon.shown(model, usual), usual);
  assert.deepEqual(model.tabs, []);
});

test('a tab of your own comes with a first group, and commands go into a group', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, '  My   tools ', usual);
  assert.equal(key, 'own-t1');
  assert.equal(ribbon.tabOf(model, key).name, 'My tools');
  assert.deepEqual(ribbon.shown(model, usual), [...usual, 'own-t1']);
  assert.equal(ribbon.addCommand(model, key, 'g1', 'Bold'), null);
  assert.equal(ribbon.addCommand(model, key, 'g1', 'Bold'), 'Bold is already in this group');
  assert.equal(ribbon.addCommand(model, 'home', 'g1', 'Bold'), 'Choose one of your own groups first');
  const second = ribbon.addGroup(model, key, 'More');
  assert.equal(second, 'g2');
  assert.equal(ribbon.addGroup(model, 'insert', 'No'), 'Choose one of your own tabs first');
  assert.deepEqual(
    ribbon.tabOf(model, key).groups.map(group => [group.name, group.commands]),
    [
      ['New group', ['Bold']],
      ['More', []]
    ]
  );
});

test('tabs, groups and commands move one place at a time and stop at the ends', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, 'Mine', usual);
  assert.equal(ribbon.move(model, { tab: key }, 1, usual), false);
  assert.equal(ribbon.move(model, { tab: key }, -1, usual), true);
  assert.deepEqual(ribbon.shown(model, usual).slice(-2), ['own-t1', 'help']);
  assert.equal(ribbon.move(model, { tab: 'home' }, -1, usual), false);
  ribbon.addCommand(model, key, 'g1', 'Bold');
  ribbon.addCommand(model, key, 'g1', 'Italic');
  assert.equal(ribbon.move(model, { tab: key, group: 'g1', command: 'Italic' }, -1, usual), true);
  assert.deepEqual(ribbon.tabOf(model, key).groups[0].commands, ['Italic', 'Bold']);
});

test('the usual tabs can be hidden and shown again, but Home always stays', () => {
  const model = ribbon.read(null, usual);
  assert.equal(ribbon.setShown(model, 'mailings', false, usual), null);
  assert.equal(ribbon.shown(model, usual).includes('mailings'), false);
  assert.equal(ribbon.setShown(model, 'home', false, usual), 'Home always stays on the ribbon');
  assert.equal(ribbon.shown(model, usual)[0], 'home');
  assert.equal(ribbon.setShown(model, 'mailings', true, usual), null);
  assert.deepEqual(ribbon.shown(model, usual), usual);
});

test('only your own tabs and groups can be renamed or removed', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, 'Mine', usual);
  assert.equal(ribbon.rename(model, { tab: key }, 'Writing'), null);
  assert.equal(ribbon.rename(model, { tab: key, group: 'g1' }, 'Words'), null);
  assert.equal(ribbon.rename(model, { tab: key }, '   '), 'Write a name');
  assert.equal(ribbon.rename(model, { tab: 'home' }, 'Start'), 'Only your own tabs and groups can be renamed');
  assert.equal(ribbon.remove(model, { tab: 'insert' }), 'Only your own tabs and groups can be removed');
  assert.equal(ribbon.tabOf(model, key).name, 'Writing');
  assert.equal(ribbon.remove(model, { tab: key }), null);
  assert.deepEqual(ribbon.shown(model, usual), usual);
  assert.deepEqual(model.order.includes(key), false);
});

test('there are limits on how many tabs, groups and commands you can make', () => {
  const model = ribbon.read(null, usual);
  for (let i = 0; i < ribbon.LIMITS.tabs; i++) assert.match(ribbon.addTab(model, `Tab ${i}`, usual), /^own-t\d+$/);
  assert.equal(ribbon.addTab(model, 'One too many', usual), 'You can have up to 10 tabs of your own');
  for (let i = 1; i < ribbon.LIMITS.groups; i++) ribbon.addGroup(model, 'own-t1', `Group ${i}`);
  assert.equal(ribbon.addGroup(model, 'own-t1', 'Too many'), 'A tab can hold up to 12 groups');
  for (let i = 0; i < ribbon.LIMITS.commands; i++) ribbon.addCommand(model, 'own-t1', 'g1', `Command ${i}`);
  assert.equal(ribbon.addCommand(model, 'own-t1', 'g1', 'Another'), 'A group can hold up to 24 commands');
});

test('saved choices are read back exactly, and anything damaged is left out', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, 'Mine', usual);
  ribbon.addCommand(model, key, 'g1', 'Bold');
  ribbon.setShown(model, 'help', false, usual);
  ribbon.move(model, { tab: key }, -1, usual);
  assert.deepEqual(ribbon.read(JSON.stringify(model), usual), model);

  const damaged = {
    version: 1,
    order: ['own-t1', 'nowhere', 'home', 'home'],
    hidden: ['home', 'mailings', 'own-t1', 'nowhere'],
    tabs: [
      {
        id: 't1',
        name: 'Good',
        groups: [
          {
            id: 'g1',
            name: 'Words',
            commands: ['Bold', 'Bold', ' padded', 7, 'x'.repeat(81)]
          }
        ]
      },
      { id: 't1', name: 'Same id', groups: [] },
      { id: 'BAD ID', name: 'Bad', groups: [] },
      { id: 't3', name: '   ', groups: [] },
      {
        id: 't4',
        name: 'Groups go wrong',
        groups: [{ id: 'g1', name: '' }, null, { id: 'g2', name: 'Kept', commands: 'Bold' }]
      }
    ]
  };
  const back = ribbon.read(JSON.stringify(damaged), usual);
  assert.deepEqual(
    back.tabs.map(tab => tab.id),
    ['t1', 't4']
  );
  assert.deepEqual(back.tabs[0].groups[0].commands, ['Bold']);
  assert.deepEqual(back.tabs[1].groups, [{ id: 'g2', name: 'Kept', commands: [] }]);
  assert.deepEqual(back.order, ['own-t1', 'home']);
  assert.deepEqual(back.hidden, ['mailings', 'own-t1']);
  for (const raw of ['not json', '[]', 'null', JSON.stringify({ version: 2, tabs: [] })]) {
    assert.deepEqual(ribbon.read(raw, usual), { version: 1, order: [], hidden: [], tabs: [] }, raw);
  }
});

test('a tab name that is too long is cut short', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, 'n'.repeat(90), usual);
  assert.equal(ribbon.tabOf(model, key).name.length, ribbon.LIMITS.name);
});

test('an empty tab of your own says how to fill it, and a full one draws each group', () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, 'Mine', usual);
  const drawn = [];
  const parts = {
    group: name => drawn.push(['group', name]) && name,
    button: (place, caption) => drawn.push(['button', place, caption]),
    note: words => drawn.push(['note', words])
  };
  assert.equal(ribbon.draw(model, key, parts), true);
  assert.deepEqual(drawn, [['note', 'Add commands to this tab under File, Options, Customise the ribbon.']]);
  drawn.length = 0;
  ribbon.addCommand(model, key, 'g1', 'Bold');
  ribbon.draw(model, key, parts);
  assert.deepEqual(drawn, [
    ['group', 'New group'],
    ['button', 'New group', 'Bold']
  ]);
  assert.equal(ribbon.draw(model, 'home', parts), false);
});

/* ---------- one product with its ribbon ---------- */
const named = usual.map(id => [id, id.toUpperCase()]);
function shelf(saved = {}) {
  const kept = new Map(Object.entries(saved));
  return {
    kept,
    getItem: key => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value)
  };
}
function product({ storage = shelf(), developer = false } = {}) {
  const seen = { open: 'home', drawn: 0 };
  let isOn = false;
  const own = ribbon.create({
    id: 'test',
    storage,
    usual: () => named,
    currentTab: () => seen.open,
    openTab: id => {
      seen.open = id;
      seen.drawn += 1;
    },
    developerTab: developer ? { isOn: () => isOn, set: on => void (isOn = on) } : undefined
  });
  return { own, seen, storage, developerIsOn: () => isOn, turnDeveloper: on => void (isOn = on) };
}
const ids = tabs => tabs.map(([id]) => id);

test('a tab that is hidden leaves the ribbon, goes back to Home if it was open, and stays hidden', () => {
  const { own, seen, storage } = product();
  seen.open = 'insert';
  own.page.rules.setShown('insert', false);
  assert.equal(seen.open, 'home');
  assert.deepEqual(
    ids(own.tabs(named)),
    usual.filter(id => id !== 'insert')
  );
  assert.ok(!own.page.rules.isShown('insert'));
  const next = product({ storage });
  assert.deepEqual(
    ids(next.own.tabs(named)),
    usual.filter(id => id !== 'insert')
  );
});

test('a tab that comes with what is selected stays last and cannot be changed here', () => {
  const { own } = product();
  assert.deepEqual(ids(own.tabs([...named, ['shape', 'Picture']])).at(-1), 'shape');
  assert.ok(!ids(own.page.rules.all()).includes('shape'));
});

test('tabs that were hidden before this page was made stay hidden', () => {
  const storage = shelf({ 'brightdesk-test-hidden-tabs': JSON.stringify(['review', 'home', 'nowhere']) });
  const { own } = product({ storage });
  assert.deepEqual(
    ids(own.tabs(named)),
    usual.filter(id => id !== 'review')
  );
});

test('the Developer tab is the same choice here and in the other places that turn it on', () => {
  const { own, developerIsOn, turnDeveloper } = product({ developer: true });
  assert.ok(ids(own.page.rules.all()).includes('developer'), 'it is on the list, so it can be ticked');
  assert.ok(!ids(own.tabs(named)).includes('developer'));
  own.page.rules.setShown('developer', true);
  assert.equal(developerIsOn(), true);
  assert.deepEqual(ids(own.tabs(named)).slice(-2), ['developer', 'help']);
  turnDeveloper(false);
  assert.ok(!own.page.rules.isShown('developer'));
});

test('Cancel puts the ribbon back as it was', () => {
  const { own } = product({ developer: true });
  const back = own.page.remember();
  own.page.rules.setShown('insert', false);
  own.page.rules.setShown('developer', true);
  back();
  assert.deepEqual(ids(own.tabs(named)), usual);
});

test('a computer that cannot keep the choices does not break anything', () => {
  const no = () => {
    throw new Error('no');
  };
  const { own } = product({ storage: { getItem: no, setItem: no } });
  own.page.rules.setShown('view', false);
  assert.ok(!ids(own.tabs(named)).includes('view'));
});

test('the window loads the ribbon code before the window of the product', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
  const own = page.indexOf('<script src="frame/own-ribbon.js"></script>');
  assert.ok(own > page.indexOf('<script src="frame/two-lists.js"></script>'));
  assert.ok(own < page.indexOf('<script src="frame/file-area.js"></script>'));
});
