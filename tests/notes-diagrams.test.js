'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_DIAGRAM_SOURCE_CHARS,
  MAX_FLOWCHART_NODES,
  MAX_FLOWCHART_EDGES,
  MAX_SEQUENCE_PARTICIPANTS,
  MAX_SEQUENCE_MESSAGES,
  MAX_MINDMAP_NODES,
  MAX_MINDMAP_DEPTH,
  MAX_CLASS_DIAGRAM_CLASSES,
  MAX_CLASS_MEMBERS,
  MAX_CLASS_DIAGRAM_RELATIONSHIPS,
  MAX_ER_DIAGRAM_ENTITIES,
  MAX_ER_ENTITY_ATTRIBUTES,
  MAX_ER_DIAGRAM_RELATIONSHIPS,
  MAX_STATE_DIAGRAM_STATES,
  MAX_STATE_DIAGRAM_TRANSITIONS,
  MAX_GANTT_TASKS,
  MAX_GANTT_SECTIONS,
  MAX_CHART_POINTS,
  parseDiagramSource
} = require('../src/notes-diagrams');

test('parses a small Mermaid-compatible flowchart in left-to-right order', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'A[Capture] --> B[Organise]',
    'B --> C[Review]'
  ].join('\n'));

  assert.equal(model.type, 'flowchart');
  assert.equal(model.direction, 'LR');
  assert.deepEqual(model.nodes, [
    { id: 'A', label: 'Capture' },
    { id: 'B', label: 'Organise' },
    { id: 'C', label: 'Review' }
  ]);
  assert.deepEqual(model.edges, [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }]);
});

test('uses an existing node label when a connected node is referenced again', () => {
  const model = parseDiagramSource('flowchart TD\nA[Start] --> B[Plan]\nA --> C[Finish]');
  assert.deepEqual(model.nodes.map(node => node.label), ['Start', 'Plan', 'Finish']);
  assert.equal(model.edges.length, 2);
});

test('accepts text that resembles HTML as a label without interpreting it', () => {
  const model = parseDiagramSource('flowchart LR\nA[<script>alert(1)</script>] --> B[Done]');
  assert.equal(model.nodes[0].label, '<script>alert(1)</script>');
});

test('allows implicit node labels but rejects a flowchart with fewer than two nodes', () => {
  const implicit = parseDiagramSource('flowchart LR\nA --> B');
  assert.deepEqual(implicit.nodes.map(node => node.label), ['A', 'B']);
  assert.throws(() => parseDiagramSource('flowchart LR\nA[Only node]'), /at least two nodes/i);
});
test('rejects duplicate node identifiers with conflicting labels and cyclic edges', () => {
  assert.throws(() => parseDiagramSource('flowchart LR\nA[Start] --> B[Plan]\nA[Other] --> B'), /conflicting label/i);
  assert.throws(() => parseDiagramSource('flowchart LR\nA[One] --> B[Two]\nB --> A'), /cycle/i);
});

test('rejects unsupported flowchart syntax rather than silently dropping it', () => {
  assert.throws(() => parseDiagramSource('flowchart TD\nA -->|Yes| B'), /unsupported|invalid/i);
  assert.throws(() => parseDiagramSource('flowchart LR\nA([Start]) --> B[End]'), /invalid|unsupported/i);
});

test('parses bounded bar, line and pie chart data', () => {
  const bar = parseDiagramSource('bar: Quarterly sales\nQ1: 12\nQ2: 18.5\nQ3: 22');
  const line = parseDiagramSource('line: Temperatures\nMonday: 18\nTuesday: 21\nWednesday: 19');
  const pie = parseDiagramSource('pie: Budget\n"Rent": 60\n"Food": 25\n"Other": 15');

  assert.equal(bar.type, 'bar');
  assert.equal(bar.title, 'Quarterly sales');
  assert.deepEqual(bar.data.map(point => point.value), [12, 18.5, 22]);
  assert.equal(line.type, 'line');
  assert.equal(line.data.length, 3);
  assert.equal(pie.type, 'pie');
  assert.equal(pie.data.reduce((sum, point) => sum + point.value, 0), 100);
});

test('rejects invalid chart values, duplicate labels and fewer than two points', () => {
  assert.throws(() => parseDiagramSource('bar: Sales\nJan: -2\nFeb: 4'), /rows must use|non-negative|invalid/i);
  assert.throws(() => parseDiagramSource('line: Trend\nJan: 5'), /at least two/i);
  assert.throws(() => parseDiagramSource('pie: Share\nA: 4\nA: 6'), /duplicate/i);
  assert.throws(() => parseDiagramSource('pie: Share\nA: 0\nB: 3'), /greater than zero/i);
});

test('enforces source, node and chart-point bounds', () => {
  assert.ok(MAX_DIAGRAM_SOURCE_CHARS <= 4000);
  assert.ok(MAX_FLOWCHART_NODES <= 20);
  assert.ok(MAX_FLOWCHART_EDGES <= 40);
  assert.ok(MAX_CHART_POINTS <= 12);
  assert.throws(() => parseDiagramSource('x'.repeat(MAX_DIAGRAM_SOURCE_CHARS + 1)), /too long/i);

  const nodes = Array.from({ length: MAX_FLOWCHART_NODES + 1 }, (_, index) => `N${index}[Node ${index}]`);
  const edges = nodes.slice(1).map((node, index) => `${nodes[index].match(/^([A-Za-z0-9_]+)/)[1]} --> ${node.match(/^([A-Za-z0-9_]+)/)[1]}`);
  assert.throws(() => parseDiagramSource(['flowchart LR', ...nodes, ...edges].join('\n')), /limited to|node limit/i);

  const points = Array.from({ length: MAX_CHART_POINTS + 1 }, (_, index) => `Item ${index}: ${index + 1}`);
  assert.throws(() => parseDiagramSource(['bar: Too many', ...points].join('\n')), /limited to|point limit/i);
});

test('rejects malformed or unsupported source headers', () => {
  assert.throws(() => parseDiagramSource('piechart\nA: 1\nB: 2'), /unsupported diagram type/i);
  assert.throws(() => parseDiagramSource(''), /source is required/i);
  assert.throws(() => parseDiagramSource(null), /source is required/i);
});


test('renders untrusted diagram labels as SVG text nodes, never markup', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nA[<script>alert(1)</script>] --> B[Done]');
  const all = [];
  const visit = node => { all.push(node); node.children.forEach(visit); };
  visit(svg);

  assert.equal(svg.tagName, 'svg');
  assert.equal(svg.getAttribute('role'), 'img');
  assert.ok(all.some(node => node.tagName === 'text' && node.textContent === '<script>alert(1)</script>'));
  assert.equal(all.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  assert.equal(all.some(node => Object.hasOwn(node, 'innerHTML')), false);
});

test('renders bar, line and pie chart models as SVG geometry', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const tags = source => {
    const svg = createDiagramSvg(documentRef, source);
    const found = [];
    const visit = node => { found.push(node.tagName); node.children.forEach(visit); };
    visit(svg);
    return found;
  };
  assert.ok(tags('bar: Sales\nJan: 8\nFeb: 12').includes('rect'));
  assert.ok(tags('line: Trend\nJan: 8\nFeb: 12').includes('polyline'));
  assert.ok(tags('pie: Share\nA: 8\nB: 12').includes('path'));
});


test('enforces the flowchart connection limit independently of the node limit', () => {
  const nodes = Array.from({ length: 10 }, (_, index) => `N${index}[Node ${index}]`);
  const edges = [];
  for (let from = 0; from < nodes.length; from += 1) {
    for (let to = from + 1; to < nodes.length; to += 1) {
      edges.push(`${nodes[from]} --> ${nodes[to]}`);
    }
  }
  assert.throws(() => parseDiagramSource(['flowchart LR', ...edges].join('\n')), /limited to 40 connections/i);
});


test('parses a bounded sequence diagram with explicit message direction', () => {
  const model = parseDiagramSource([
    'sequenceDiagram',
    'Alice->>API: Request data',
    'API-->>Alice: Return result',
    'Alice->Bob: Follow up'
  ].join('\n'));
  assert.equal(model.type, 'sequence');
  assert.deepEqual(model.participants, ['Alice', 'API', 'Bob']);
  assert.deepEqual(model.messages, [
    { from: 'Alice', to: 'API', label: 'Request data', dashed: false, arrow: true },
    { from: 'API', to: 'Alice', label: 'Return result', dashed: true, arrow: true },
    { from: 'Alice', to: 'Bob', label: 'Follow up', dashed: false, arrow: false }
  ]);
});

test('rejects malformed sequence messages and excessive participant or message counts', () => {
  assert.throws(() => parseDiagramSource('sequenceDiagram\nAlice Bob: no arrow'), /invalid sequence message/i);
  const participants = Array.from({ length: MAX_SEQUENCE_PARTICIPANTS + 1 }, (_, i) => `Person${i}->>Target: Message ${i}`);
  assert.throws(() => parseDiagramSource(['sequenceDiagram', ...participants].join('\n')), /limited to 8 participants|participant limit/i);
  const messages = Array.from({ length: MAX_SEQUENCE_MESSAGES + 1 }, (_, i) => `Alice->>Bob: Message ${i}`);
  assert.throws(() => parseDiagramSource(['sequenceDiagram', ...messages].join('\n')), /limited to 24 messages|message limit/i);
});

test('renders sequence participants and message arrows as safe SVG elements', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'sequenceDiagram\nAlice->>Bob: <script>read</script>');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-sequence');
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>read</script>'));
  assert.ok(found.some(node => node.tagName === 'line' && node.attributes['stroke-dasharray'] === '5 5'));
  assert.equal(found.some(node => node.tagName === 'script'), false);
});


test('provides meaningful accessible descriptions for flowcharts, sequence diagrams and charts', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const description = source => {
    const svg = createDiagramSvg(documentRef, source);
    const found = [];
    const visit = node => { found.push(node); node.children.forEach(visit); };
    visit(svg);
    assert.ok(svg.getAttribute('aria-labelledby'));
    return found.find(node => node.tagName === 'desc')?.textContent || '';
  };

  assert.match(description('flowchart TD\nA[Capture] --> B[Organise]'), /Capture.*Organise/s);
  assert.match(description('sequenceDiagram\nAlice->>API: Request data'), /Alice.*API.*Request data/s);
  assert.match(description('bar: Sales\nJan: 12\nFeb: 18'), /Jan: 12.*Feb: 18/s);
  assert.match(description('line: Trend\nJan: 2\nFeb: 4'), /Jan: 2.*Feb: 4/s);
  assert.match(description('pie: Budget\nRent: 60\nFood: 40'), /Rent: 60.*Food: 40/s);
});

test('wraps long labels without silently dropping whole leading words', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nA[VeryLongUnbrokenLabelThatNeedsWrappingAndMoreBeyondAndExtraContent] --> B[Done]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  const renderedLabel = found.find(node => node.tagName === 'text')?.textContent || '';
  assert.ok(renderedLabel.startsWith('VeryLongUnbrokenLabel'));
  assert.ok(renderedLabel.includes('…'));
});


test('parses an indented mind map into a bounded parent/child tree', () => {
  const model = parseDiagramSource([
    'mindmap',
    'Brightdesk Notes',
    '  Capture',
    '    Quick ideas',
    '  Organise',
    '    Notebooks',
    '    Sections',
    '  Review'
  ].join('\n'));
  assert.equal(model.type, 'mindmap');
  assert.equal(model.root.label, 'Brightdesk Notes');
  assert.deepEqual(model.root.children.map(child => child.label), ['Capture', 'Organise', 'Review']);
  assert.deepEqual(model.root.children[1].children.map(child => child.label), ['Notebooks', 'Sections']);
  assert.equal(model.nodeCount, 7);
  assert.equal(model.maxDepth, 2);
});

test('rejects mind maps with missing roots, indentation jumps, tabs, or excessive limits', () => {
  assert.throws(() => parseDiagramSource('mindmap\n  Child'), /root node/i);
  assert.throws(() => parseDiagramSource('mindmap\nRoot\n    Grandchild'), /indentation/i);
  assert.throws(() => parseDiagramSource('mindmap\nRoot\n\tChild'), /tabs/i);
  const nodes = ['Root', ...Array.from({ length: MAX_MINDMAP_NODES }, (_, index) => `  Child ${index}`)];
  assert.throws(() => parseDiagramSource(['mindmap', ...nodes].join('\n')), /limited to 20 nodes|node limit/i);
  const deepTree = ['mindmap', 'Root', ...Array.from({ length: MAX_MINDMAP_DEPTH + 1 }, (_, index) => `${'  '.repeat(index + 1)}Level ${index + 1}`)];
  assert.throws(() => parseDiagramSource(deepTree.join('\n')), /limited to depth/i);
  assert.ok(MAX_MINDMAP_DEPTH <= 5);
});

test('renders mind map nodes as SVG and describes the complete hierarchy', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'mindmap\nNotes\n  Plan\n    Notebook');
  const all = [];
  const visit = node => { all.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-mindmap');
  assert.ok(all.some(node => node.tagName === 'text' && node.textContent === 'Plan'));
  assert.ok(all.some(node => node.tagName === 'desc' && /Notes.*Plan.*Notebook/s.test(node.textContent)));
});


test('parses a bounded class diagram with members and simple relationships', () => {
  const model = parseDiagramSource([
    'classDiagram',
    'class Note',
    'Note : +string title',
    'Note : +save()',
    'class Attachment',
    'Attachment : +string fileName',
    'Note --> Attachment : owns'
  ].join('\n'));
  assert.equal(model.type, 'class');
  assert.deepEqual(model.classes, [
    { id: 'Note', members: ['+string title', '+save()'] },
    { id: 'Attachment', members: ['+string fileName'] }
  ]);
  assert.deepEqual(model.relationships, [
    { from: 'Note', to: 'Attachment', kind: 'association', label: 'owns' }
  ]);
});

test('rejects undeclared classes, malformed members, and excessive class diagram bounds', () => {
  assert.throws(() => parseDiagramSource('classDiagram\nclass Note\nNote --> Missing'), /declared class/i);
  assert.throws(() => parseDiagramSource('classDiagram\nclass Note\nNote : '), /member/i);
  const classes = ['classDiagram', ...Array.from({ length: MAX_CLASS_DIAGRAM_CLASSES + 1 }, (_, i) => `class Item${i}`)];
  assert.throws(() => parseDiagramSource(classes.join('\n')), /limited to 10 classes/i);
  const members = ['classDiagram', 'class Note', ...Array.from({ length: MAX_CLASS_MEMBERS + 1 }, (_, i) => `Note : member ${i}`), 'class Other'];
  assert.throws(() => parseDiagramSource(members.join('\n')), /limited to 8 members/i);
  const relationships = ['classDiagram', 'class A', 'class B', ...Array.from({ length: MAX_CLASS_DIAGRAM_RELATIONSHIPS + 1 }, () => 'A --> B')];
  assert.throws(() => parseDiagramSource(relationships.join('\n')), /limited to 20 relationships/i);
});

test('renders class boxes, members and relationships as accessible SVG text and paths', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, [
    'classDiagram',
    'class Note',
    'Note : +string title',
    'class Attachment',
    'Note --> Attachment : owns'
  ].join('\n'));
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-class');
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '+string title'));
  assert.ok(found.some(node => node.tagName === 'path'));
  assert.ok(found.some(node => node.tagName === 'desc' && /Note.*Attachment.*owns/s.test(node.textContent)));
});


test('distinguishes association, dependency and plain-link class relationships', () => {
  const model = parseDiagramSource([
    'classDiagram',
    'class Note',
    'class FileStore',
    'class CloudService',
    'Note --> FileStore : stores',
    'Note ..> CloudService : optional dependency',
    'FileStore -- CloudService'
  ].join('\n'));
  assert.deepEqual(model.relationships.map(item => item.kind), ['association', 'dependency', 'link']);
  assert.equal(model.relationships[1].label, 'optional dependency');
});


test('parses a bounded ER diagram with attributes and cardinality relationships', () => {
  const model = parseDiagramSource([
    'erDiagram',
    'entity CUSTOMER',
    'CUSTOMER : customerId int',
    'CUSTOMER : name string',
    'entity ORDER',
    'ORDER : orderId int',
    'CUSTOMER ||--o{ ORDER : places'
  ].join('\n'));

  assert.equal(model.type, 'er');
  assert.deepEqual(model.entities, [
    { id: 'CUSTOMER', attributes: ['customerId int', 'name string'] },
    { id: 'ORDER', attributes: ['orderId int'] }
  ]);
  assert.deepEqual(model.relationships, [{
    from: 'CUSTOMER', to: 'ORDER',
    fromCardinality: '||', toCardinality: 'o{', label: 'places'
  }]);
});

test('rejects undeclared ER entities, invalid cardinalities and ER limit breaches', () => {
  assert.throws(() => parseDiagramSource('erDiagram\nentity CUSTOMER\nCUSTOMER ||--o{ ORDER : places'), /declared entit/i);
  assert.throws(() => parseDiagramSource('erDiagram\nentity CUSTOMER\nentity ORDER\nCUSTOMER xx--o{ ORDER'), /invalid ER/i);
  const entities = ['erDiagram', ...Array.from({ length: MAX_ER_DIAGRAM_ENTITIES + 1 }, (_, i) => `entity Entity${i}`)];
  assert.throws(() => parseDiagramSource(entities.join('\n')), /limited to 12 entities/i);
  const attributes = ['erDiagram', 'entity Customer', ...Array.from({ length: MAX_ER_ENTITY_ATTRIBUTES + 1 }, (_, i) => `Customer : field${i} string`), 'entity Order'];
  assert.throws(() => parseDiagramSource(attributes.join('\n')), /limited to 8 attributes/i);
  const relationships = ['erDiagram', 'entity A', 'entity B', ...Array.from({ length: MAX_ER_DIAGRAM_RELATIONSHIPS + 1 }, (_, i) => 'A ||--o{ B : relates ' + i)];
  assert.throws(() => parseDiagramSource(relationships.join('\n')), /limited to 20 relationships/i);
});

test('renders ER entity boxes and cardinality labels as accessible SVG', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, [
    'erDiagram',
    'entity CUSTOMER',
    'CUSTOMER : name string',
    'entity ORDER',
    'ORDER : orderId int',
    'CUSTOMER ||--o{ ORDER : places'
  ].join('\n'));
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-er');
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === 'CUSTOMER'));
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === 'o{'));
  assert.ok(found.some(node => node.tagName === 'desc' && /CUSTOMER.*ORDER.*places/s.test(node.textContent)));
});


test('parses a bounded state diagram with named states, start/end markers and labelled transitions', () => {
  const model = parseDiagramSource([
    'stateDiagram-v2',
    'state "Draft notes" as Draft',
    'state "In review" as Review',
    '[*] --> Draft',
    'Draft --> Review : Submit',
    'Review --> Draft : Request changes',
    'Review --> Published : Approve',
    'Published --> [*]'
  ].join('\n'));

  assert.equal(model.type, 'state');
  assert.deepEqual(model.states.map(state => state.label), ['Draft notes', 'In review', '[*]', 'Published', '[*]']);
  assert.equal(model.states[2].kind, 'initial');
  assert.equal(model.states[4].kind, 'final');
  assert.deepEqual(model.transitions[1], { from: 'Draft', to: 'Review', label: 'Submit' });
  assert.deepEqual(model.transitions[4], { from: 'Published', to: '__final', label: '' });
});

test('rejects undeclared state syntax, duplicate transitions and state diagram limits', () => {
  assert.throws(() => parseDiagramSource('stateDiagram-v2\nDraft => Review'), /invalid state transition/i);
  assert.throws(() => parseDiagramSource('stateDiagram-v2\nA --> B\nA --> B'), /transition is duplicated/i);
  const states = ['stateDiagram-v2', ...Array.from({ length: MAX_STATE_DIAGRAM_STATES + 1 }, (_, i) => `state "State ${i}" as S${i}`)];
  assert.throws(() => parseDiagramSource(states.join('\n')), /limited to 15 states/i);
  const transitions = ['stateDiagram-v2', 'state A', 'state B', ...Array.from({ length: MAX_STATE_DIAGRAM_TRANSITIONS + 1 }, (_, i) => `A --> B : action${i}`)];
  assert.throws(() => parseDiagramSource(transitions.join('\n')), /limited to 25 transitions/i);
});

test('renders state nodes, initial/final markers and transitions as accessible SVG text', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, [
    'stateDiagram-v2',
    'state "Draft notes" as Draft',
    '[*] --> Draft',
    'Draft --> Review : Submit',
    'Review --> [*]'
  ].join('\n'));
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-state');
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === 'Draft notes'));
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === 'Submit'));
  assert.ok(found.some(node => node.tagName === 'desc' && /initial.*Draft.*Submit.*final/s.test(node.textContent)));
});


test('parses an offline Gantt timeline with sections and validated ISO dates', () => {
  const model = parseDiagramSource([
    'gantt: Delivery plan',
    'section Planning',
    'Research: 2026-12-14, 2026-12-16',
    'Design: 2026-12-17, 2026-12-20',
    'section Build',
    'Implementation: 2026-12-21, 2026-12-28'
  ].join('\n'));

  assert.equal(model.type, 'gantt');
  assert.equal(model.title, 'Delivery plan');
  assert.deepEqual(model.sections, ['Planning', 'Build']);
  assert.deepEqual(model.tasks[0], {
    name: 'Research',
    section: 'Planning',
    startDate: '2026-12-14',
    endDate: '2026-12-16',
    startMs: Date.parse('2026-12-14T00:00:00.000Z'),
    endMs: Date.parse('2026-12-16T00:00:00.000Z')
  });
});

test('rejects invalid Gantt dates, reversed ranges and excessive durations', () => {
  assert.throws(() => parseDiagramSource('gantt: Plan\nA: 2026-02-30, 2026-03-02\nB: 2026-03-03, 2026-03-04'), /valid calendar date/i);
  assert.throws(() => parseDiagramSource('gantt: Plan\nA: 2026-03-04, 2026-03-02\nB: 2026-03-05, 2026-03-06'), /end date/i);
  assert.throws(() => parseDiagramSource('gantt: Plan\nA: 2026-01-01, 2027-01-03\nB: 2027-01-04, 2027-01-05'), /366 days/i);
});

test('rejects Gantt task, section and duplicate-name limits', () => {
  const tasks = ['gantt: Tasks', 'section Work', ...Array.from({ length: MAX_GANTT_TASKS + 1 }, (_, i) => `Task ${i}: 2026-01-01, 2026-01-02`)];
  assert.throws(() => parseDiagramSource(tasks.join('\n')), /limited to 12 tasks/i);

  const sections = ['gantt: Sections'];
  for (let i = 0; i < MAX_GANTT_SECTIONS + 1; i += 1) {
    sections.push(`section Area ${i}`, `Task ${i}: 2026-01-01, 2026-01-02`);
  }
  assert.throws(() => parseDiagramSource(sections.join('\n')), /limited to 6 sections/i);
  assert.throws(() => parseDiagramSource('gantt: Duplicate\nsection Work\nTask: 2026-01-01, 2026-01-02\nTask: 2026-01-02, 2026-01-03'), /task.*duplicated/i);
});

test('renders offline Gantt bars, section labels and accessible date summaries', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, [
    'gantt: Delivery',
    'section Planning',
    'Research: 2026-12-14, 2026-12-16',
    'Build: 2026-12-17, 2026-12-21'
  ].join('\n'));
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.equal(svg.getAttribute('class'), 'notes-diagram-svg notes-diagram-gantt');
  assert.ok(found.some(node => node.tagName === 'rect'));
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === 'Planning'));
  assert.ok(found.some(node => node.tagName === 'desc' && /Research.*2026-12-14.*Build.*2026-12-21/s.test(node.textContent)));
});


test('parses plain-text labels on flowchart connections', () => {
  const model = parseDiagramSource([
    'flowchart TD',
    'Decision[Ready?] --> Publish[Publish notes] : Yes',
    'Decision --> Revise[Make changes] : No'
  ].join('\n'));

  assert.deepEqual(model.edges, [
    { from: 'Decision', to: 'Publish', label: 'Yes' },
    { from: 'Decision', to: 'Revise', label: 'No' }
  ]);
});

test('preserves colons inside node labels and merges duplicate connection labels safely', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'A[Review: notes] --> B[Approved : ready]',
    'A --> B : Yes',
    'A --> B : Yes'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'A', label: 'Review: notes' },
    { id: 'B', label: 'Approved : ready' }
  ]);
  assert.deepEqual(model.edges, [{ from: 'A', to: 'B', label: 'Yes' }]);
  assert.throws(() => parseDiagramSource('flowchart LR\nA --> B : Yes\nA --> B : No'), /conflicting.*label/i);
});

test('rejects empty, overlong and control-character flowchart connection labels', () => {
  assert.throws(() => parseDiagramSource('flowchart LR\nA --> B :'), /invalid|label/i);
  assert.throws(() => parseDiagramSource('flowchart LR\nA --> B : ' + 'x'.repeat(61)), /label.*60|60.*label/i);
  assert.throws(() => parseDiagramSource('flowchart LR\nA --> B : Yes\tNo'), /label|control/i);
});

test('renders flowchart connection labels as safe SVG text and includes them in the accessible description', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nA[Decision] --> B[Publish] : <script>Yes</script>');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>Yes</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /Decision.*Publish.*<script>Yes<\/script>/s);
});


test('parses bounded diamond decision nodes and keeps ordinary box nodes unchanged', () => {
  const model = parseDiagramSource([
    'flowchart TD',
    'Start[Start] --> Decision{Ready to publish?} : Check',
    'Decision{Ready to publish?} --> Publish[Publish] : Yes',
    'Decision --> Revise[Make changes] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Start' },
    { id: 'Decision', label: 'Ready to publish?', shape: 'decision' },
    { id: 'Publish', label: 'Publish' },
    { id: 'Revise', label: 'Make changes' }
  ]);
  assert.equal(model.edges.length, 3);
  assert.equal(model.edges[0].label, 'Check');
});

test('rejects conflicting explicit flowchart node shapes', () => {
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[Same label] --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{Same label} --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders decision nodes as safe, accessible diamond SVG polygons', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nA{<script>Ready?</script>} --> B[Done] : Yes');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const diamond = found.find(node => node.tagName === 'polygon');
  assert.ok(diamond);
  assert.match(diamond.getAttribute('points'), /,/);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>Ready?</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /Ready\?.*Done.*Yes/s);
});


test('parses start/end terminator nodes and keeps box and decision node data stable', () => {
  const model = parseDiagramSource([
    'flowchart TD',
    'Start((Start notes)) --> Decision{Ready?}',
    'Decision --> Finish((Finished)) : Yes',
    'Decision --> Revise[Make changes] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Start notes', shape: 'terminator' },
    { id: 'Decision', label: 'Ready?', shape: 'decision' },
    { id: 'Finish', label: 'Finished', shape: 'terminator' },
    { id: 'Revise', label: 'Make changes' }
  ]);
  assert.equal(model.edges.length, 3);
  assert.equal(model.edges[1].label, 'Yes');
});

test('preserves terminator shape when referenced without shape and rejects conflicting declarations', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Middle[Continue]',
    'Start --> Finish((End))'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'terminator');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A((Same label)) --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{Same label} --> B',
    'A((Same label)) --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders terminator nodes as accessible safe SVG ellipses', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nStart((<script>Begin</script>)) --> Finish((Complete))');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  assert.ok(found.some(node => node.tagName === 'ellipse'));
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>Begin</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /start\/end terminator.*Begin.*start\/end terminator.*Complete/s);
});


test('parses parallelogram input/output nodes and preserves existing node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Read[/Read input/]',
    'Read[/Read input/] --> Decide{Valid?}',
    'Decide --> Write[/Write output/] : Yes',
    'Decide --> Stop((Finish)) : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Read', label: 'Read input', shape: 'io' },
    { id: 'Decide', label: 'Valid?', shape: 'decision' },
    { id: 'Write', label: 'Write output', shape: 'io' },
    { id: 'Stop', label: 'Finish', shape: 'terminator' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves input/output shape and rejects conflicting explicit flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Read[/Capture/] --> Validate[Check]',
    'Read --> Save[/Store/]'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'io');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[/Same label/] --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[/Same label/] --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders input/output nodes as safe, accessible SVG parallelograms', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nRead[/<script>Input</script>/] --> Write[/Output/]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const shape = found.find(node => node.tagName === 'polygon' && /,/.test(node.getAttribute('points') || ''));
  assert.ok(shape);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>Input</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /input\/output parallelogram.*Input.*input\/output parallelogram.*Output/s);
});


test('parses document nodes and preserves existing flowchart node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Note[[Meeting notes]]',
    'Note --> Decide{Approved?}',
    'Decide --> Report[[Final report]] : Yes',
    'Decide --> Revise[/Update input/] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Note', label: 'Meeting notes', shape: 'document' },
    { id: 'Decide', label: 'Approved?', shape: 'decision' },
    { id: 'Report', label: 'Final report', shape: 'document' },
    { id: 'Revise', label: 'Update input', shape: 'io' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves document shape and rejects conflicting explicit node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Note[[Notes]] --> Review[Review]',
    'Note --> Archive[[Archive]]'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'document');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[[Same label]] --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[[Same label]] --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders document nodes as safe accessible SVG paths', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nNote[[<script>Notes</script>]] --> Report[[Report]]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const shape = found.find(node => node.tagName === 'path' && /[CcQq]/.test(node.getAttribute('d') || ''));
  assert.ok(shape);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent === '<script>Notes</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /document.*Notes.*document.*Report/s);
});


test('parses database storage cylinders and preserves existing flowchart node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Store[(Local notebook)]',
    'Store --> Decide{Saved?}',
    'Decide --> Done[[Saved document]] : Yes',
    'Decide --> Retry[/Retry input/] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Store', label: 'Local notebook', shape: 'database' },
    { id: 'Decide', label: 'Saved?', shape: 'decision' },
    { id: 'Done', label: 'Saved document', shape: 'document' },
    { id: 'Retry', label: 'Retry input', shape: 'io' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves database shape and rejects conflicting explicit flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Store[(Notebook)] --> Review[Review]',
    'Store --> Archive[(Archive)]'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'database');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[(Same label)] --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[(Same label)] --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders database nodes as safe accessible SVG cylinders', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nStore[(<script>Local notebook</script>)] --> Archive[(Archive)]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const shape = found.find(node => node.tagName === 'path' && /[Cc]/.test(node.getAttribute('d') || ''));
  assert.ok(shape);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent.replace(/\s/g, '') === '<script>Localnotebook</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /database cylinder.*Local notebook.*database cylinder.*Archive/s);
});


test('parses predefined-process subroutine nodes and preserves existing flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Load[|Load notebook|]',
    'Load[|Load notebook|] --> Decide{Ready?}',
    'Decide --> Save[[Final report]] : Yes',
    'Decide --> Retry[(Local storage)] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Load', label: 'Load notebook', shape: 'subroutine' },
    { id: 'Decide', label: 'Ready?', shape: 'decision' },
    { id: 'Save', label: 'Final report', shape: 'document' },
    { id: 'Retry', label: 'Local storage', shape: 'database' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves subroutine shape and rejects conflicting explicit flowchart node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Load[|Load|] --> Review[Review]',
    'Load --> Save[|Save|]'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'subroutine');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[|Same label|] --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A[|Same label|] --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders subroutine nodes with double bars and safe accessible SVG text', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nLoad[|<script>Load notebook</script>|] --> Save[|Save notebook|]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const rulePaths = found.filter(node => node.tagName === 'path' && /^M .* L /.test(node.getAttribute('d') || ''));
  assert.ok(rulePaths.length >= 2);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent.replace(/\s/g, '') === '<script>Loadnotebook</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /predefined process.*Load notebook.*predefined process.*Save notebook/s);
});


test('parses D-shaped delay nodes and preserves existing flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Wait{Delay: Wait for sync}',
    'Wait --> Decide{Ready?}',
    'Decide --> Done[[Saved report]] : Yes',
    'Decide --> Retry[(Local storage)] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Wait', label: 'Wait for sync', shape: 'delay' },
    { id: 'Decide', label: 'Ready?', shape: 'decision' },
    { id: 'Done', label: 'Saved report', shape: 'document' },
    { id: 'Retry', label: 'Local storage', shape: 'database' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves delay shape and rejects conflicting explicit flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Wait{Delay: Wait} --> Review[Review]',
    'Wait --> Retry{Delay: Retry}'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'delay');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{Delay: Wait} --> B',
    'A[Wait] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{Delay: Wait} --> B',
    'A{Wait} --> C'
  ].join('\n')), /conflicting.*shape/i);
});

test('renders delay nodes as accessible D-shaped SVG paths with safe text', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nWait{Delay: <script>Wait for sync</script>} --> Done[Complete]');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const shape = found.find(node => node.tagName === 'path' && / A /.test(node.getAttribute('d') || ''));
  assert.ok(shape);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent.replace(/\s/g, '') === '<script>Waitforsync</script>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /delay.*Wait for sync.*Complete/s);
});


test('parses hexagonal preparation nodes and preserves existing flowchart shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Start((Begin)) --> Prepare{{Prepare workspace}}',
    'Prepare --> Decide{Ready?}',
    'Decide --> Save[[Save report]] : Yes',
    'Decide --> Retry[(Local storage)] : No'
  ].join('\n'));

  assert.deepEqual(model.nodes, [
    { id: 'Start', label: 'Begin', shape: 'terminator' },
    { id: 'Prepare', label: 'Prepare workspace', shape: 'preparation' },
    { id: 'Decide', label: 'Ready?', shape: 'decision' },
    { id: 'Save', label: 'Save report', shape: 'document' },
    { id: 'Retry', label: 'Local storage', shape: 'database' }
  ]);
  assert.equal(model.edges.length, 4);
  assert.equal(model.edges[2].label, 'Yes');
});

test('preserves preparation shape and rejects conflicting explicit flowchart node shapes', () => {
  const model = parseDiagramSource([
    'flowchart LR',
    'Prepare{{Prepare}} --> Review[Review]',
    'Prepare --> Save{{Save}}'
  ].join('\n'));
  assert.equal(model.nodes[0].shape, 'preparation');

  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{{Same label}} --> B',
    'A[Same label] --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{{Same label}} --> B',
    'A{Same label} --> C'
  ].join('\n')), /conflicting.*shape/i);
  assert.throws(() => parseDiagramSource([
    'flowchart LR',
    'A{{}} --> B'
  ].join('\n')), /invalid|label/i);
});

test('renders preparation nodes as accessible hexagonal SVG polygons with safe text', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'flowchart LR\nPrepare{{<b>Prep</b>}} --> Finish((Done))');
  const found = [];
  const visit = node => { found.push(node); node.children.forEach(visit); };
  visit(svg);

  const shape = found.find(node => node.tagName === 'polygon' && /,/.test(node.getAttribute('points') || ''));
  assert.ok(shape);
  assert.match(shape.getAttribute('points'), / /);
  assert.ok(found.some(node => node.tagName === 'text' && node.textContent.replace(/\s/g, '') === '<b>Prep</b>'));
  assert.equal(found.some(node => ['script', 'foreignObject', 'image'].includes(node.tagName)), false);
  const description = found.find(node => node.tagName === 'desc')?.textContent || '';
  assert.match(description, /preparation hexagon.*<b>Prep<\/b>.*start\/end terminator.*Done/s);
});


test('uses node-specific bounds for horizontal flowchart connector endpoints', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const connector = source => {
    const svg = createDiagramSvg(documentRef, source);
    const paths = [];
    const visit = node => { if (node.tagName === 'path' && node.getAttribute('marker-end')) paths.push(node); node.children.forEach(visit); };
    visit(svg);
    return paths[0]?.getAttribute('d');
  };

  assert.equal(connector('flowchart LR\nWait{Delay: Pause} --> Finish[Done]'), 'M 135 86 L 229 86');
  assert.equal(connector('flowchart LR\nCheck{Ready?} --> Finish[Done]'), 'M 166 86 L 229 86');
  assert.equal(connector('flowchart LR\nStart((Begin)) --> Finish[Done]'), 'M 158 86 L 229 86');
  assert.equal(connector('flowchart LR\nInput[/Read value/] --> Finish[Done]'), 'M 146 86 L 229 86');
  assert.equal(connector('flowchart LR\nBegin[Start] --> Check{Ready?}'), 'M 152 86 L 215 86');
  assert.equal(connector('flowchart LR\nBegin[Start] --> Input[/Read value/]'), 'M 152 86 L 235 86');
});

test('uses document and database bounds for vertical flowchart connectors', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const connector = source => {
    const svg = createDiagramSvg(documentRef, source);
    const paths = [];
    const visit = node => { if (node.tagName === 'path' && node.getAttribute('marker-end')) paths.push(node); node.children.forEach(visit); };
    visit(svg);
    return paths[0]?.getAttribute('d');
  };

  assert.equal(connector('flowchart TD\nReport[[Report]] --> Store[(Notebook)]'), 'M 165 75 L 165 233');
  assert.equal(connector('flowchart TD\nStore[(Notebook)] --> Report[[Report]]'), 'M 165 88 L 165 236');
});

test('keeps shape-aware connector adjustments local to flowcharts', () => {
  const { createDiagramSvg } = require('../src/notes-diagrams');
  class FakeSvgNode {
    constructor(name) { this.tagName = name; this.attributes = {}; this.children = []; this._text = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] || null; }
    appendChild(child) { this.children.push(child); return child; }
    set textContent(value) { this._text = String(value); }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  }
  const documentRef = { createElementNS: (_namespace, name) => new FakeSvgNode(name) };
  const svg = createDiagramSvg(documentRef, 'sequenceDiagram\nAlice->>API: Request\nAPI-->>Alice: Response');
  const all = [];
  const visit = node => { all.push(node); node.children.forEach(visit); };
  visit(svg);
  assert.ok(all.some(node => node.tagName === 'line'));
  assert.ok(all.some(node => node.tagName === 'desc' && /Participants: Alice, API/.test(node.textContent)));
});
