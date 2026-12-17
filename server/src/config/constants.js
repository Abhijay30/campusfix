/**
 * Domain constants shared by models, validators and the workflow service.
 * Keeping them in one place means a new category or status is a one-line change.
 */

const ROLES = Object.freeze({
  STUDENT: 'student',
  STAFF: 'staff',
  ADMIN: 'admin',
});

const CATEGORIES = Object.freeze([
  'electrical',
  'plumbing',
  'it_network',
  'furniture',
  'cleanliness',
  'hostel',
  'other',
]);

const PRIORITIES = Object.freeze(['low', 'medium', 'high', 'urgent']);

/** Used for sorting by priority (higher = more important). */
const PRIORITY_RANK = Object.freeze({ low: 1, medium: 2, high: 3, urgent: 4 });

/** Service-level target: hours allowed to resolve a ticket, by priority. */
const SLA_HOURS = Object.freeze({ low: 168, medium: 72, high: 24, urgent: 4 });

const STATUSES = Object.freeze({
  OPEN: 'open',
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  RESOLVED: 'resolved',
  CLOSED: 'closed',
});

const STATUS_LIST = Object.freeze(Object.values(STATUSES));

/** Statuses where the work is finished — no SLA clock, no overdue flag. */
const DONE_STATUSES = Object.freeze([STATUSES.RESOLVED, STATUSES.CLOSED]);

module.exports = {
  ROLES,
  CATEGORIES,
  PRIORITIES,
  PRIORITY_RANK,
  SLA_HOURS,
  STATUSES,
  STATUS_LIST,
  DONE_STATUSES,
};
