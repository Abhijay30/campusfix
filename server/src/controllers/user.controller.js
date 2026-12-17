const Ticket = require('../models/Ticket');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { ROLES, STATUSES } = require('../config/constants');

/** Lists users; staff entries include their active workload to help pick an assignee. */
async function list(req, res) {
  const filter = req.query.role ? { role: req.query.role } : {};
  const users = await User.find(filter).sort({ role: 1, name: 1 });

  const workload = await Ticket.aggregate([
    {
      $match: {
        assignee: { $ne: null },
        status: { $in: [STATUSES.ASSIGNED, STATUSES.IN_PROGRESS] },
      },
    },
    { $group: { _id: '$assignee', count: { $sum: 1 } } },
  ]);
  const activeById = new Map(workload.map(({ _id, count }) => [_id.toString(), count]));

  res.json(
    users.map((u) => ({
      ...u.toJSON(),
      ...(u.role === ROLES.STAFF && { activeTickets: activeById.get(u.id) || 0 }),
    }))
  );
}

async function create(req, res) {
  const { name, email, password, role, specialization } = req.body;
  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists');
  }
  const user = await User.create({
    name,
    email,
    password,
    role,
    specialization: role === ROLES.STAFF ? specialization || null : null,
  });
  res.status(201).json(user.toJSON());
}

module.exports = { list, create };
