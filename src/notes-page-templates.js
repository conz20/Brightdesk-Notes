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
  })
});

const PAGE_TEMPLATE_LABEL_KEYS = Object.freeze({
  blank: 'notes.templateBlank',
  meeting: 'notes.templateMeeting',
  project: 'notes.templateProject',
  study: 'notes.templateStudy'
});

function listPageTemplates() {
  return Object.keys(PAGE_TEMPLATES).map(id => ({
    id,
    labelKey: PAGE_TEMPLATE_LABEL_KEYS[id]
  }));
}

function getPageTemplate(templateId = 'blank') {
  if (typeof templateId !== 'string' || !Object.prototype.hasOwnProperty.call(PAGE_TEMPLATES, templateId)) {
    throw new Error('Unknown page template.');
  }
  const template = PAGE_TEMPLATES[templateId];
  return {
    id: templateId,
    title: template.title,
    format: template.format,
    content: template.content,
    tags: [...template.tags]
  };
}

const api = Object.freeze({ listPageTemplates, getPageTemplate });
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.BrightdeskNotesPageTemplates = api;
})();
