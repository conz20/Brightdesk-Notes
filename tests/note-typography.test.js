'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FONT_FAMILIES,
  normalizeNoteTypography,
  setNoteTypography,
  getNoteTypography
} = require('../src/note-typography');

test('normalizes supported note typography values and approved variable axes', () => {
  assert.deepEqual(normalizeNoteTypography({
    fontFamily: 'IBM Plex Sans',
    fontSizePt: 16,
    fontWeight: 650,
    fontStyle: 'italic',
    fontAxes: { opsz: 16, wdth: 92 }
  }), {
    fontFamily: 'IBM Plex Sans',
    fontSizePt: 16,
    fontWeight: 650,
    fontStyle: 'italic',
    fontAxes: { opsz: 16, wdth: 92 }
  });
});

test('defaults old notes safely and preserves their plain-text content', () => {
  const oldNote = { title: 'Quick note', text: 'Existing note text' };
  assert.deepEqual(getNoteTypography(oldNote), {
    fontFamily: 'Inter',
    fontSizePt: 11,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: {}
  });
  assert.equal(oldNote.text, 'Existing note text');
});

test('stores typography separately from note content', () => {
  const note = { title: 'Meeting', text: 'Bring the agenda.' };
  const updated = setNoteTypography(note, {
    fontFamily: 'Roboto',
    fontSizePt: 13,
    fontWeight: 500,
    fontStyle: 'normal',
    fontAxes: { wdth: 95 }
  });
  assert.equal(updated.text, note.text);
  assert.deepEqual(getNoteTypography(updated), {
    fontFamily: 'Roboto',
    fontSizePt: 13,
    fontWeight: 500,
    fontStyle: 'normal',
    fontAxes: { wdth: 95 }
  });
});

test('rejects unsupported families, values, variable axes and excess metadata', () => {
  const value = normalizeNoteTypography({
    fontFamily: 'url(javascript:alert(1))',
    fontSizePt: 97,
    fontWeight: 1001,
    fontStyle: 'expression(alert(1))',
    fontAxes: { wght: 400, evil: 1, opsz: 1001, wdth: 92 }
  });
  assert.deepEqual(value, {
    fontFamily: 'Inter',
    fontSizePt: 11,
    fontWeight: 400,
    fontStyle: 'normal',
    fontAxes: { wdth: 92 }
  });
  assert.ok(FONT_FAMILIES.includes('Aptos'));
  assert.ok(FONT_FAMILIES.includes('Aptos Display'));
});

test('does not mutate the original note when changing typography', () => {
  const note = { title: 'Original', text: 'Keep me' };
  const updated = setNoteTypography(note, { fontFamily: 'Archivo', fontSizePt: 18 });
  assert.equal(note.typography, undefined);
  assert.equal(updated.text, 'Keep me');
  assert.equal(updated.typography.fontFamily, 'Archivo');
});
