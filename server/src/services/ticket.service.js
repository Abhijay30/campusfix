/**
 * Ticket business logic: database access + workflow rules.
 * Controllers stay thin (HTTP in, HTTP out); everything here is reusable
 * from scripts or tests without going through Express.
 */
const Counter = require('../models/Counter');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const workflow = require('./ticketWorkflow');
const { ROLES, STATUSES, DONE_STATUSES } = require('../config/constants');

const USER_FIELDS = 'name email role specialization';

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  priority: { priorityRank: -1, createdAt: -1 },
  due: { dueAt: 1 },
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Students see what they reported, staff see what they're assigned, admins see all. */
function scopeFor(user) {
  if (user.role === ROLES.ADMIN) return {};
  if (user.role === ROLES.STAFF) return { assignee: user._id };
  return { reporter: user._id };
}

function populateTicket(query) {
  return query
    .populate('reporter', USER_FIELDS)
    .populate('assignee', USER_FIELDS)
    .populate('comments.author', 'name role')
    .populate('history.by', 'name role');
}

/** Ticket JSON plus the actions the current user may take on it. */
function serialize(ticket, user) {
  return { ...ticket.toJSON(), permissions: workflow.permissionsFor(ticket, user) };
}

async function findVisibleTicket(id, user) {
  const ticket = await populateTicket(Ticket.findById(id));
  // Same 404 whether it doesn't exist or isn't yours: don't reveal other people's tickets.
  if (!ticket || !workflow.canView(ticket, user)) throw ApiError.notFound('Ticket not found');
  return ticket;
}

async function reloadAndSerialize(ticket, user) {
  const fresh = await populateTicket(Ticket.findById(ticket._id));
  return serialize(fresh, user);
}

async function createTicket(input, user) {
  const seq = await Counter.next('ticket');
  const ticket = await Ticket.create({
    ...input,
    ticketNo: `CF-${String(seq).padStart(4, '0')}`,
    reporter: user._id,
    history: [{ action: 'created', to: STATUSES.OPEN, by: user._id }],
  });
  return reloadAndSerialize(ticket, user);
}

async function listTickets(query, user) {
  const { status, category, priority, q, overdue, active, sort, page, limit } = query;
  const filter = { ...scopeFor(user) };
  const now = new Date();

  if (status) filter.status = status;
  if (category) filter.category = category;
  if (priority) filter.priority = priority;

  const and = [];
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    and.push({
      $or: [
        { title: pattern },
        { description: pattern },
        { ticketNo: pattern },
        { 'location.building': pattern },
      ],
    });
  }
  if (active === 'true') and.push({ status: { $nin: DONE_STATUSES } });
  if (overdue === 'true') {
    and.push({ status: { $nin: DONE_STATUSES }, dueAt: { $lt: now } });
  } else if (overdue === 'false') {
    and.push({ $or: [{ status: { $in: DONE_STATUSES } }, { dueAt: { $gte: now } }] });
  }
  if (and.length) filter.$and = and;

  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .select('-comments -history')
      .sort(SORT_OPTIONS[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('reporter', 'name')
      .populate('assignee', 'name'),
    Ticket.countDocuments(filter),
  ]);

  return {
    items: items.map((t) => t.toJSON()),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

async function getTicket(id, user) {
  return serialize(await findVisibleTicket(id, user), user);
}

async function changeStatus(id, { status, note }, user) {
  const ticket = await findVisibleTicket(id, user);
  workflow.assertTransition(ticket, user, status, note);

  const from = ticket.status;
  ticket.status = status;

  if (status === STATUSES.RESOLVED) {
    ticket.resolvedAt = new Date();
    ticket.resolutionNote = note.trim();
  }
  if (status === STATUSES.CLOSED) ticket.closedAt = new Date();
  if (from === STATUSES.RESOLVED && status === STATUSES.IN_PROGRESS) {
    // Reopened: the earlier fix didn't hold.
    ticket.resolvedAt = null;
    ticket.resolutionNote = null;
  }

  ticket.history.push({
    action: 'status_changed',
    from,
    to: status,
    note: note || null,
    by: user._id,
  });
  await ticket.save();
  return reloadAndSerialize(ticket, user);
}

async function assignTicket(id, assigneeId, user) {
  const ticket = await findVisibleTicket(id, user);
  if (!workflow.canAssign(ticket, user)) {
    throw user.role === ROLES.ADMIN
      ? ApiError.conflict(`A ${ticket.status} ticket cannot be reassigned`)
      : ApiError.forbidden('Only an admin can assign tickets');
  }

  const assignee = await User.findById(assigneeId);
  if (!assignee || assignee.role !== ROLES.STAFF) {
    throw ApiError.badRequest('Assignee must be an existing staff member', [
      { field: 'assigneeId', message: 'Not a staff member' },
    ]);
  }
  if (ticket.assignee && workflow.idOf(ticket.assignee) === assignee.id) {
    throw ApiError.conflict(`Ticket is already assigned to ${assignee.name}`);
  }

  const previousName = ticket.assignee?.name || null;
  ticket.assignee = assignee._id;
  // (Re)assigning always puts the ticket in "assigned": the new person starts fresh.
  // The "assigned" history entry implies that status, so no separate entry is logged.
  ticket.status = STATUSES.ASSIGNED;

  ticket.history.push({ action: 'assigned', from: previousName, to: assignee.name, by: user._id });
  await ticket.save();
  return reloadAndSerialize(ticket, user);
}

const EDITABLE_FIELDS = ['title', 'description', 'category', 'priority', 'location'];
const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function updateTicket(id, changes, user) {
  const ticket = await findVisibleTicket(id, user);
  if (!workflow.canEdit(ticket, user)) {
    throw workflow.actorsFor(ticket, user).has(workflow.ACTOR.REPORTER)
      ? ApiError.conflict('A ticket can only be edited while it is open (before it is assigned)')
      : ApiError.forbidden('Only the person who reported this ticket can edit it');
  }

  const changed = [];
  for (const field of EDITABLE_FIELDS) {
    if (changes[field] === undefined) continue;
    const current =
      field === 'location'
        ? { building: ticket.location.building, room: ticket.location.room }
        : ticket[field];
    if (!sameValue(current, changes[field])) {
      ticket[field] = changes[field]; // a priority change also recalculates dueAt (pre-validate hook)
      changed.push(field);
    }
  }
  if (!changed.length) return serialize(ticket, user);

  ticket.history.push({ action: 'edited', note: `Changed ${changed.join(', ')}`, by: user._id });
  await ticket.save();
  return reloadAndSerialize(ticket, user);
}

async function changePriority(id, priority, user) {
  const ticket = await findVisibleTicket(id, user);
  if (!workflow.canChangePriority(ticket, user)) {
    throw ApiError.forbidden('Only an admin can change the priority of an unresolved ticket');
  }
  if (ticket.priority === priority) return serialize(ticket, user);

  ticket.history.push({
    action: 'priority_changed',
    from: ticket.priority,
    to: priority,
    by: user._id,
  });
  ticket.priority = priority; // pre-validate hook recomputes dueAt from createdAt
  await ticket.save();
  return reloadAndSerialize(ticket, user);
}

async function addComment(id, body, user) {
  const ticket = await findVisibleTicket(id, user);
  if (!workflow.canComment(ticket, user)) {
    throw ApiError.conflict('Comments are closed on this ticket');
  }
  ticket.comments.push({ author: user._id, body });
  await ticket.save();
  return reloadAndSerialize(ticket, user);
}

async function deleteTicket(id, user) {
  const ticket = await findVisibleTicket(id, user);
  if (!workflow.canDelete(ticket, user)) {
    throw ApiError.forbidden('You can only withdraw your own ticket before it is assigned');
  }
  await ticket.deleteOne();
}

async function getStats(user) {
  const now = new Date();
  const [result] = await Ticket.aggregate([
    { $match: scopeFor(user) },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byCategory: [
          { $group: { _id: '$category', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ],
        overdue: [
          { $match: { status: { $nin: DONE_STATUSES }, dueAt: { $lt: now } } },
          { $count: 'count' },
        ],
        resolution: [
          { $match: { resolvedAt: { $ne: null } } },
          {
            $group: {
              _id: null,
              avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  const byStatus = Object.fromEntries(Object.values(STATUSES).map((s) => [s, 0]));
  result.byStatus.forEach(({ _id, count }) => {
    byStatus[_id] = count;
  });
  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  const avgMs = result.resolution[0]?.avgMs;

  return {
    total,
    byStatus,
    byCategory: result.byCategory.map(({ _id, count }) => ({ category: _id, count })),
    overdue: result.overdue[0]?.count || 0,
    avgResolutionHours: avgMs == null ? null : Math.round((avgMs / 36e5) * 10) / 10,
  };
}

module.exports = {
  createTicket,
  listTickets,
  getTicket,
  updateTicket,
  changeStatus,
  assignTicket,
  changePriority,
  addComment,
  deleteTicket,
  getStats,
  scopeFor,
};
