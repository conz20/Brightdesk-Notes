// A short mark for what every template holds now. A test compares it with the mark kept with the pictures, so no picture goes out of date unseen.
'use strict';

const crypto = require('node:crypto');
const { items, source } = require('../src/notes-ready-pages');

const mark = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
const fingerprints = () => Object.fromEntries(items.map(({ id }) => [id, mark(source(id))]));

module.exports = { fingerprints };
