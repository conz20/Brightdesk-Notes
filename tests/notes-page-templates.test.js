'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getPageTemplate, listPageTemplates } = require('../src/notes-page-templates');

test('lists the built-in page templates with stable IDs', () => {
  assert.deepEqual(listPageTemplates().map(item => item.id), ['blank', 'meeting', 'project', 'study']);
});

test('returns a blank page template without inserting content or tags', () => {
  const template = getPageTemplate('blank');
  assert.deepEqual(template, {
    id: 'blank',
    title: 'New page',
    format: 'text',
    content: '',
    tags: []
  });
});

test('provides useful editable meeting, project and study page structures', () => {
  const meeting = getPageTemplate('meeting');
  const project = getPageTemplate('project');
  const study = getPageTemplate('study');

  assert.equal(meeting.title, 'Meeting notes');
  assert.equal(meeting.format, 'html');
  assert.match(meeting.content, /Meeting details/);
  assert.match(meeting.content, /Agenda/);
  assert.match(meeting.content, /Actions/);

  assert.equal(project.title, 'Project plan');
  assert.match(project.content, /Objectives/);
  assert.match(project.content, /Milestones/);

  assert.equal(study.title, 'Study notes');
  assert.match(study.content, /Key points/);
  assert.match(study.content, /Questions/);
});

test('returns independent template data for each new page', () => {
  const first = getPageTemplate('meeting');
  first.tags.push('Changed');
  const second = getPageTemplate('meeting');
  assert.deepEqual(second.tags, []);
  assert.equal(second.content.includes('Changed'), false);
});

test('rejects unknown page template IDs instead of silently choosing a template', () => {
  assert.throws(() => getPageTemplate('unknown'), /unknown page template/i);
});
