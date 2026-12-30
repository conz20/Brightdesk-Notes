'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const os = require('node:os');

const NOTEBOOKS = 10;
const PAGES_PER_NOTEBOOK = 500;
const TRIALS = 5;
const NEEDLE = 'needlebrightdesk';

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function syntheticWorkspace() {
  const filler = 'A representative Brightdesk note contains local planning details, project references, dates, and ordinary searchable text. ';
  const notebooks = [];
  for (let notebookIndex = 0; notebookIndex < NOTEBOOKS; notebookIndex++) {
    const pages = [];
    for (let pageIndex = 0; pageIndex < PAGES_PER_NOTEBOOK; pageIndex++) {
      const shouldMatch = pageIndex % 50 === 0;
      const content = '<p>' + filler.repeat(4) +
        (shouldMatch ? ' Reference ' + NEEDLE + ' appears in this saved note. ' : ' No indexed term in this record. ') +
        filler.repeat(1) + '</p>';
      pages.push({
        id: 'page-' + notebookIndex + '-' + pageIndex,
        title: 'Page ' + pageIndex,
        content,
        format: 'html',
        tags: ['local', 'stage1'],
        attachments: []
      });
    }
    notebooks.push({
      id: 'notebook-' + notebookIndex,
      title: 'Notebook ' + notebookIndex,
      sections: [{
        id: 'section-' + notebookIndex,
        title: 'General',
        groupId: null,
        pages
      }]
    });
  }
  return { schemaVersion: 1, notebooks };
}

function createFakeElement() {
  return {
    className: '',
    textContent: '',
    title: '',
    type: '',
    addEventListener() {},
    setAttribute() {}
  };
}

function buildProductionSearchFunction(workspace) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const helperStart = source.indexOf('function createNotesSearchSnippet(');
  const helperEnd = source.indexOf('\nfunction renderNotesSearchResults(', helperStart);
  const searchStart = source.indexOf('async function performNotesSearch(');
  const searchEnd = source.indexOf('\nconst NOTES_PINNED_PAGES_SHOWN', searchStart);
  if (helperStart < 0 || helperEnd < 0 || searchStart < 0 || searchEnd < 0) {
    throw new Error('Could not locate the production Notes search functions in src/app.js.');
  }

  const children = [];
  const host = {
    replaceChildren() { children.length = 0; },
    append(child) { children.push(child); }
  };
  const sandbox = {
    getNotesWorkspace: () => workspace,
    state: { notesSearchQuery: NEEDLE },
    notesSearchRequestId: 1,
    activeNotesPage: () => null,
    $: () => host,
    document: { createElement: createFakeElement },
    window: {
      BrightdeskNotesWords: { isPicture: () => false },
      BrightdeskNotesLock: { isLocked: () => false }
    }
  };

  const exactFunctions = source.slice(helperStart, helperEnd) + '\n' +
    source.slice(searchStart, searchEnd) +
    '\nglobalThis.__performProductionNotesSearch = performNotesSearch;';
  vm.runInNewContext(exactFunctions, sandbox, { filename: 'Brightdesk-Notes/src/app.js' });
  return {
    run: () => sandbox.__performProductionNotesSearch(NEEDLE, 1),
    resultCount: () => children.filter(child => child.className === 'notes-nav-item notes-search-result').length,
    bytes: Buffer.byteLength(JSON.stringify(workspace), 'utf8')
  };
}

async function main() {
  const workspace = syntheticWorkspace();
  const search = buildProductionSearchFunction(workspace);
  const results = [];

  await search.run(); // Warm-up; not included in measured trials.
  const expectedMatches = NOTEBOOKS * Math.ceil(PAGES_PER_NOTEBOOK / 50);
  if (search.resultCount() !== expectedMatches) {
    throw new Error('Notes search did not return the expected number of matching pages.');
  }

  for (let trial = 1; trial <= TRIALS; trial++) {
    const start = performance.now();
    await search.run();
    const elapsedMs = performance.now() - start;
    const resultCount = search.resultCount();
    if (resultCount !== expectedMatches) throw new Error('Notes search result count changed in trial ' + trial + '.');
    results.push({ elapsedMs: Number(elapsedMs.toFixed(3)), resultCount });
  }

  process.stdout.write(JSON.stringify({
    benchmark: 'Brightdesk Notes production search function',
    platform: process.platform,
    architecture: process.arch,
    runner: os.release(),
    notebooks: NOTEBOOKS,
    sections: NOTEBOOKS,
    pages: NOTEBOOKS * PAGES_PER_NOTEBOOK,
    inputBytes: search.bytes,
    query: NEEDLE,
    expectedMatches,
    trials: results,
    medianMs: median(results.map(item => item.elapsedMs)),
    note: 'The exact createNotesSearchSnippet and performNotesSearch functions are extracted from the checked-out production src/app.js. DOM operations are represented by a minimal test host; no application source or customer data is changed.'
  }, null, 2) + '\n');
}

main().catch(error => {
  process.stderr.write('Notes Stage 1 benchmark failed: ' + error.message + '\n');
  process.exitCode = 1;
});
