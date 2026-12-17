const { SLA_HOURS, DONE_STATUSES } = require('../config/constants');

const HOUR_MS = 60 * 60 * 1000;

/** When a ticket of this priority, raised at `createdAt`, should be resolved by. */
function computeDueAt(priority, createdAt = new Date()) {
  const hours = SLA_HOURS[priority];
  if (!hours) throw new Error(`Unknown priority: ${priority}`);
  return new Date(new Date(createdAt).getTime() + hours * HOUR_MS);
}

/** A ticket is overdue if work isn't finished and its due time has passed. */
function isOverdue(ticket, now = new Date()) {
  if (!ticket?.dueAt || DONE_STATUSES.includes(ticket.status)) return false;
  return new Date(ticket.dueAt).getTime() < now.getTime();
}

module.exports = { computeDueAt, isOverdue, HOUR_MS };
