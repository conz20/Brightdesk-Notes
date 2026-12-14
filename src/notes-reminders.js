'use strict';
const MAX_NOTES_REMINDERS = 5000;
const MAX_TIMER_DELAY_MS = 2147483647;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function normaliseReminder(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A Notes reminder entry is invalid.');
  const pageId = typeof value.pageId === 'string' ? value.pageId.trim() : '';
  const pageTitle = typeof value.pageTitle === 'string' ? value.pageTitle.trim() : '';
  const notebookTitle = typeof value.notebookTitle === 'string' ? value.notebookTitle.trim() : '';
  const reminderAt = value.reminderAt;
  if (!pageId || pageId.length > 128 || !pageTitle || pageTitle.length > 200 || !notebookTitle || notebookTitle.length > 200 ||
      typeof reminderAt !== 'string' || !ISO_UTC.test(reminderAt) || !Number.isFinite(Date.parse(reminderAt)) ||
      new Date(reminderAt).toISOString() !== reminderAt) throw new Error('A Notes reminder contains invalid page details or date/time.');
  return Object.freeze({ pageId, pageTitle, notebookTitle, reminderAt, dueAt: Date.parse(reminderAt) });
}
function createNotesReminderScheduler(options = {}) {
  const setTimer = typeof options.setTimer === 'function' ? options.setTimer : setTimeout;
  const clearTimer = typeof options.clearTimer === 'function' ? options.clearTimer : clearTimeout;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const notify = typeof options.notify === 'function' ? options.notify : () => {};
  const timers = new Map();
  function clear() { for (const timer of timers.values()) clearTimer(timer); timers.clear(); }
  function schedule(reminder) {
    const tick = () => {
      const remaining = reminder.dueAt - now();
      if (remaining > 0) { timers.set(reminder.pageId, setTimer(tick, Math.min(remaining, MAX_TIMER_DELAY_MS))); return; }
      timers.delete(reminder.pageId);
      try { notify(reminder); } catch {}
    };
    timers.set(reminder.pageId, setTimer(tick, Math.min(reminder.dueAt - now(), MAX_TIMER_DELAY_MS)));
  }
  function replace(values) {
    if (!Array.isArray(values) || values.length > MAX_NOTES_REMINDERS) throw new Error('The Notes reminder list is invalid or exceeds the 5,000-reminder limit.');
    const normalised = values.map(normaliseReminder), identifiers = new Set();
    for (const reminder of normalised) {
      if (identifiers.has(reminder.pageId)) throw new Error('A Notes reminder list contains a duplicate page.');
      identifiers.add(reminder.pageId);
    }
    clear();
    let scheduled = 0, skippedPast = 0;
    for (const reminder of normalised) {
      if (reminder.dueAt <= now()) { skippedPast += 1; continue; }
      schedule(reminder); scheduled += 1;
    }
    return { scheduled, skippedPast };
  }
  return Object.freeze({ replace, clear, dispose: clear, get pendingCount() { return timers.size; } });
}
module.exports = { createNotesReminderScheduler, MAX_NOTES_REMINDERS };
