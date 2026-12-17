/**
 * Ticket workflow rules — the single source of truth for who may do what.
 *
 * Pure functions only (no database access), so the rules are unit-tested
 * in isolation and the API can send the client the list of actions the
 * current user is allowed to take (the UI never re-implements these rules).
 *
 *   open ──assign──▶ assigned ──start──▶ in_progress ──resolve──▶ resolved ──close──▶ closed
 *                                            ▲                        │
 *                                            └─────────reopen─────────┘
 *   admin may also reject (close) an open/assigned ticket, with a reason.
 */
const ApiError = require('../utils/ApiError');
const { ROLES, STATUSES, DONE_STATUSES } = require('../config/constants');

const { OPEN, ASSIGNED, IN_PROGRESS, RESOLVED, CLOSED } = STATUSES;

/** Relationship of a user to a ticket, used as the permission unit. */
const ACTOR = Object.freeze({ ADMIN: 'admin', REPORTER: 'reporter', ASSIGNEE: 'assignee' });

/**
 * from-status → to-status → rule.
 * `actors`: who may perform it. `noteRequired`: a reason must be given.
 */
const TRANSITIONS = Object.freeze({
  [OPEN]: {
    [CLOSED]: { action: 'reject', label: 'Reject', actors: [ACTOR.ADMIN], noteRequired: true },
  },
  [ASSIGNED]: {
    [IN_PROGRESS]: { action: 'start', label: 'Start work', actors: [ACTOR.ASSIGNEE, ACTOR.ADMIN] },
    [CLOSED]: { action: 'reject', label: 'Reject', actors: [ACTOR.ADMIN], noteRequired: true },
  },
  [IN_PROGRESS]: {
    [RESOLVED]: {
      action: 'resolve',
      label: 'Mark resolved',
      actors: [ACTOR.ASSIGNEE, ACTOR.ADMIN],
      noteRequired: true,
    },
  },
  [RESOLVED]: {
    [CLOSED]: { action: 'close', label: 'Confirm & close', actors: [ACTOR.REPORTER, ACTOR.ADMIN] },
    [IN_PROGRESS]: {
      action: 'reopen',
      label: 'Reopen',
      actors: [ACTOR.REPORTER, ACTOR.ADMIN],
      noteRequired: true,
    },
  },
  [CLOSED]: {},
});

const ASSIGNABLE_STATUSES = Object.freeze([OPEN, ASSIGNED, IN_PROGRESS]);

/** Accepts an ObjectId, a populated document, or a string id. */
function idOf(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value._id) return value._id.toString();
  return value.toString();
}

function actorsFor(ticket, user) {
  const actors = new Set();
  if (!user) return actors;
  const userId = idOf(user.id || user._id);
  if (user.role === ROLES.ADMIN) actors.add(ACTOR.ADMIN);
  if (idOf(ticket.reporter) === userId) actors.add(ACTOR.REPORTER);
  if (ticket.assignee && idOf(ticket.assignee) === userId) actors.add(ACTOR.ASSIGNEE);
  return actors;
}

const isAnyOf = (actors, allowed) => allowed.some((a) => actors.has(a));

function canView(ticket, user) {
  return actorsFor(ticket, user).size > 0;
}

function canComment(ticket, user) {
  return canView(ticket, user) && ticket.status !== CLOSED;
}

function canAssign(ticket, user) {
  return user?.role === ROLES.ADMIN && ASSIGNABLE_STATUSES.includes(ticket.status);
}

function canChangePriority(ticket, user) {
  return user?.role === ROLES.ADMIN && !DONE_STATUSES.includes(ticket.status);
}

/** Reporters may correct their own ticket until someone is assigned to it. */
function canEdit(ticket, user) {
  return actorsFor(ticket, user).has(ACTOR.REPORTER) && ticket.status === OPEN;
}

/** Reporters may withdraw a ticket nobody has picked up yet; admins may delete any. */
function canDelete(ticket, user) {
  const actors = actorsFor(ticket, user);
  return actors.has(ACTOR.ADMIN) || (actors.has(ACTOR.REPORTER) && ticket.status === OPEN);
}

/** Status transitions this user may perform right now. */
function allowedTransitions(ticket, user) {
  const actors = actorsFor(ticket, user);
  const rules = TRANSITIONS[ticket.status] || {};
  return Object.entries(rules)
    .filter(([, rule]) => isAnyOf(actors, rule.actors))
    .map(([to, rule]) => ({
      to,
      action: rule.action,
      label: rule.label,
      noteRequired: Boolean(rule.noteRequired),
    }));
}

/**
 * Throws a precise ApiError if the transition is not allowed:
 * 409 — the move itself is invalid from the current status,
 * 403 — the move is valid but not for this user,
 * 400 — a required note is missing.
 */
function assertTransition(ticket, user, to, note) {
  const rule = TRANSITIONS[ticket.status]?.[to];
  if (!rule) {
    throw ApiError.conflict(`Cannot change status from "${ticket.status}" to "${to}"`);
  }
  if (!isAnyOf(actorsFor(ticket, user), rule.actors)) {
    throw ApiError.forbidden(`Only the ${rule.actors.join(' or ')} can ${rule.action} this ticket`);
  }
  if (rule.noteRequired && !note?.trim()) {
    throw ApiError.badRequest(`A note is required to ${rule.action} a ticket`, [
      { field: 'note', message: 'Required for this action' },
    ]);
  }
  return rule;
}

/** Everything the client needs to render the action buttons for this user. */
function permissionsFor(ticket, user) {
  return {
    canEdit: canEdit(ticket, user),
    canComment: canComment(ticket, user),
    canAssign: canAssign(ticket, user),
    canChangePriority: canChangePriority(ticket, user),
    canDelete: canDelete(ticket, user),
    transitions: allowedTransitions(ticket, user),
  };
}

module.exports = {
  ACTOR,
  TRANSITIONS,
  idOf,
  actorsFor,
  canView,
  canComment,
  canEdit,
  canAssign,
  canChangePriority,
  canDelete,
  allowedTransitions,
  assertTransition,
  permissionsFor,
};
