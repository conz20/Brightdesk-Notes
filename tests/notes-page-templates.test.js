'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getPageTemplate, listPageTemplates } = require('../src/notes-page-templates');

test('lists the built-in page templates with stable IDs', () => {
  assert.deepEqual(listPageTemplates().map(item => item.id), ['blank', 'meeting', 'project', 'study', 'lecture', 'study-guide', 'todo', 'weekly', 'reading', 'journal', 'research', 'cornell', 'dotted-paper', 'dot-grid-paper', 'triangle-paper', 'warm-paper', 'blue-paper', 'green-paper', 'lavender-paper']);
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

test('provides editable lecture, study-guide, task and weekly-planner templates', () => {
  const lecture = getPageTemplate('lecture');
  const guide = getPageTemplate('study-guide');
  const todo = getPageTemplate('todo');
  const weekly = getPageTemplate('weekly');
  assert.equal(lecture.title, 'Lecture notes');
  assert.match(lecture.content, /Course and lecture/);
  assert.match(lecture.content, /Questions to follow up/);
  assert.equal(guide.title, 'Study guide');
  assert.match(guide.content, /Terms to know/);
  assert.match(guide.content, /Practice questions/);
  assert.equal(todo.title, 'To-do list');
  assert.match(todo.content, /This week/);
  assert.equal(weekly.title, 'Weekly planner');
  assert.match(weekly.content, /Monday/);
  assert.match(weekly.content, /Weekend/);
});

test('provides editable reading, journal, research and Cornell note templates', () => {
  const reading = getPageTemplate('reading');
  const journal = getPageTemplate('journal');
  const research = getPageTemplate('research');
  const cornell = getPageTemplate('cornell');
  assert.match(reading.content, /Key ideas/);
  assert.match(journal.content, /Reflection/);
  assert.match(research.content, /Research question/);
  assert.match(cornell.content, /Cue column/);
  assert.match(cornell.content, /Summary/);
  for (const template of [reading, journal, research, cornell]) {
    assert.equal(template.format, 'html');
    assert.ok(template.content.length > 80);
  }
});


test('visual page templates use only Brightdesk-supported colours and dot patterns', () => {
  const dotted = getPageTemplate('dotted-paper');
  const grid = getPageTemplate('dot-grid-paper');
  const triangle = getPageTemplate('triangle-paper');
  const warm = getPageTemplate('warm-paper');
  const blue = getPageTemplate('blue-paper');
  const green = getPageTemplate('green-paper');
  const lavender = getPageTemplate('lavender-paper');
  assert.equal(dotted.backgroundPattern, 'dots-small');
  assert.equal(grid.backgroundPattern, 'dots-medium');
  assert.equal(triangle.backgroundPattern, 'dots-triangle');
  assert.equal(warm.backgroundColor, '#fff8e8');
  assert.equal(blue.backgroundColor, '#edf6ff');
  assert.equal(green.backgroundColor, '#eef8f0');
  assert.equal(lavender.backgroundColor, '#f7f0ff');
});
