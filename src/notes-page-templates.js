// Keeps this script's names out of the scope that all page scripts share.
(() => {
'use strict';

const PAGE_TEMPLATES = Object.freeze({
  blank: Object.freeze({
    title: 'New page',
    format: 'text',
    content: '',
    tags: Object.freeze([])
  }),
  meeting: Object.freeze({
    title: 'Meeting notes',
    format: 'html',
    content: '<h2>Meeting details</h2><p><strong>Date:</strong> </p><p><strong>Attendees:</strong> </p><h2>Agenda</h2><ul><li></li></ul><h2>Discussion</h2><p></p><h2>Actions</h2><ul><li></li></ul>',
    tags: Object.freeze([])
  }),
  project: Object.freeze({
    title: 'Project plan',
    format: 'html',
    content: '<h2>Overview</h2><p></p><h2>Objectives</h2><ul><li></li></ul><h2>Milestones</h2><ul><li></li></ul><h2>Risks and dependencies</h2><p></p><h2>Next steps</h2><ul><li></li></ul>',
    tags: Object.freeze([])
  }),
  study: Object.freeze({
    title: 'Study notes',
    format: 'html',
    content: '<h2>Topic</h2><p></p><h2>Key points</h2><ul><li></li></ul><h2>Examples</h2><p></p><h2>Questions</h2><ul><li></li></ul><h2>Summary</h2><p></p>',
    tags: Object.freeze([])
  }),
  lecture: Object.freeze({
    title: 'Lecture notes',
    format: 'html',
    content: '<h2>Course and lecture</h2><p></p><h2>Key ideas</h2><ul><li></li></ul><h2>Notes</h2><p></p><h2>Questions to follow up</h2><ul><li></li></ul><h2>Summary</h2><p></p>',
    tags: Object.freeze([])
  }),
  'study-guide': Object.freeze({
    title: 'Study guide',
    format: 'html',
    content: '<h2>Topic</h2><p></p><h2>Terms to know</h2><ul><li></li></ul><h2>Main points</h2><ol><li></li></ol><h2>Practice questions</h2><ul><li></li></ul><h2>Revision checklist</h2><ul><li>[ ]</li></ul>',
    tags: Object.freeze([])
  }),
  todo: Object.freeze({
    title: 'To-do list',
    format: 'html',
    content: '<h2>Today</h2><ul><li>[ ] </li></ul><h2>This week</h2><ul><li>[ ] </li></ul><h2>Later</h2><ul><li>[ ] </li></ul>',
    tags: Object.freeze([])
  }),
  weekly: Object.freeze({
    title: 'Weekly planner',
    format: 'html',
    content: '<h2>Monday</h2><ul><li>[ ] </li></ul><h2>Tuesday</h2><ul><li>[ ] </li></ul><h2>Wednesday</h2><ul><li>[ ] </li></ul><h2>Thursday</h2><ul><li>[ ] </li></ul><h2>Friday</h2><ul><li>[ ] </li></ul><h2>Weekend</h2><ul><li>[ ] </li></ul>',
    tags: Object.freeze([])
  }),
  reading: Object.freeze({
    title: 'Reading notes',
    format: 'html',
    content: '<h2>Book or source</h2><p></p><h2>Author</h2><p></p><h2>Key ideas</h2><ul><li></li></ul><h2>Important passages</h2><blockquote></blockquote><h2>My response</h2><p></p><h2>Questions</h2><ul><li></li></ul>',
    tags: Object.freeze([])
  }),
  journal: Object.freeze({
    title: 'Daily journal',
    format: 'html',
    content: '<h2>Date</h2><p></p><h2>Today\'s intentions</h2><ul><li>[ ] </li></ul><h2>What happened</h2><p></p><h2>Reflection</h2><p></p><h2>Tomorrow</h2><ul><li></li></ul>',
    tags: Object.freeze([])
  }),
  research: Object.freeze({
    title: 'Research notes',
    format: 'html',
    content: '<h2>Research question</h2><p></p><h2>Sources</h2><ul><li></li></ul><h2>Evidence and findings</h2><p></p><h2>Open questions</h2><ul><li></li></ul><h2>Next steps</h2><ul><li>[ ] </li></ul>',
    tags: Object.freeze([])
  }),
  cornell: Object.freeze({
    title: 'Cornell notes',
    format: 'html',
    content: '<h2>Topic and date</h2><p></p><h2>Cue column</h2><ul><li></li></ul><h2>Notes</h2><p></p><h2>Summary</h2><p></p>',
    tags: Object.freeze([])
  }),
  'dotted-paper': Object.freeze({ title: 'Dotted paper', format: 'text', content: '', tags: Object.freeze([]), backgroundPattern: 'dots-small' }),
  'dot-grid-paper': Object.freeze({ title: 'Dot grid paper', format: 'text', content: '', tags: Object.freeze([]), backgroundPattern: 'dots-medium' }),
  'triangle-paper': Object.freeze({ title: 'Triangle dot paper', format: 'text', content: '', tags: Object.freeze([]), backgroundPattern: 'dots-triangle' }),
  'warm-paper': Object.freeze({ title: 'Warm paper', format: 'text', content: '', tags: Object.freeze([]), backgroundColor: '#fff8e8' }),
  'blue-paper': Object.freeze({ title: 'Blue paper', format: 'text', content: '', tags: Object.freeze([]), backgroundColor: '#edf6ff' }),
  'green-paper': Object.freeze({ title: 'Green paper', format: 'text', content: '', tags: Object.freeze([]), backgroundColor: '#eef8f0' }),
  'lavender-paper': Object.freeze({ title: 'Lavender paper', format: 'text', content: '', tags: Object.freeze([]), backgroundColor: '#f7f0ff' })
});

const PAGE_TEMPLATE_LABEL_KEYS = Object.freeze({
  blank: 'notes.templateBlank',
  meeting: 'notes.templateMeeting',
  project: 'notes.templateProject',
  study: 'notes.templateStudy',
  lecture: 'notes.templateLecture',
  'study-guide': 'notes.templateStudyGuide',
  todo: 'notes.templateTodo',
  weekly: 'notes.templateWeekly',
  reading: 'notes.templateReading',
  journal: 'notes.templateJournal',
  research: 'notes.templateResearch',
  cornell: 'notes.templateCornell',
  'dotted-paper': 'notes.templateDottedPaper',
  'dot-grid-paper': 'notes.templateDotGridPaper',
  'triangle-paper': 'notes.templateTrianglePaper',
  'warm-paper': 'notes.templateWarmPaper',
  'blue-paper': 'notes.templateBluePaper',
  'green-paper': 'notes.templateGreenPaper',
  'lavender-paper': 'notes.templateLavenderPaper'
});

function listPageTemplates() {
  return Object.keys(PAGE_TEMPLATES).map(id => ({
    id,
    labelKey: PAGE_TEMPLATE_LABEL_KEYS[id]
  }));
}

// The pages of the New page are kept in a file of their own.
const ready = typeof module !== 'undefined' && module.exports ? require('./notes-ready-pages') : window.BrightdeskNotesReadyPages;

function getPageTemplate(templateId = 'blank') {
  const page = typeof templateId === 'string' && ready.get(templateId);
  if (page) return page;
  if (typeof templateId !== 'string' || !Object.prototype.hasOwnProperty.call(PAGE_TEMPLATES, templateId)) {
    throw new Error('Unknown page template.');
  }
  const template = PAGE_TEMPLATES[templateId];
  return {
    id: templateId,
    title: template.title,
    format: template.format,
    content: template.content,
    tags: [...template.tags],
    ...(template.backgroundColor ? { backgroundColor: template.backgroundColor } : {}),
    ...(template.backgroundPattern ? { backgroundPattern: template.backgroundPattern } : {})
  };
}

const api = Object.freeze({ listPageTemplates, getPageTemplate });
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesPageTemplates = api;
})();
