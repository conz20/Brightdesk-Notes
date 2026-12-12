'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const diagrams = require('../src/notes-diagrams');

test('parses Mermaid-style flowcharts with directions, node shapes and labelled arrows', () => {
  const graph = diagrams.parse('flowchart TD\nA[Start] --> B(Retrieve)\nB -->|ready| C{Decision?}\nC --> D((Done))');
  assert.equal(graph.direction, 'TD');
  assert.equal(graph.nodes.length, 4);
  assert.equal(graph.edges[1].label, 'ready');
  assert.equal(graph.nodes.find(node => node.id === 'C').shape, 'diamond');
  assert.equal(graph.nodes.find(node => node.id === 'D').shape, 'circle');
});

test('renders a self-contained SVG flowchart without external resources or scripts', () => {
  const svg = diagrams.flowchartToSvg('graph LR\nA[Plan] -->|next| B[Build]');
  assert.match(svg, /<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /marker-end="url\(#bd-arrow\)"/);
  assert.match(svg, />next</);
  assert.doesNotMatch(svg, /<script|foreignObject|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
});

test('escapes untrusted labels and rejects unsupported or excessive diagrams', () => {
  const svg = diagrams.flowchartToSvg('flowchart TD\nA[<script>alert(1)</script>] --> B[End]');
  assert.match(svg, /&lt;script&gt;/);
  assert.doesNotMatch(svg, /<script>/i);
  assert.throws(() => diagrams.parse('flowchart TD\nnot a valid node syntax!'), /Line 2/);
  assert.throws(() => diagrams.parse('x'.repeat(diagrams.MAX_SOURCE_CHARS + 1)), /characters or fewer/);
  assert.throws(() => diagrams.parse('flowchart TD\n' + Array.from({length:diagrams.MAX_NODES+1},(_,i)=>'N'+i+'[Node]').join('\n')), /limited to 60 nodes/);
});
