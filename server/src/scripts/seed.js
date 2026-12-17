/**
 * Resets the database to a realistic demo state.
 *   npm run seed
 * Creates an admin, maintenance staff, students, and tickets at every stage
 * of the workflow (driven through the real service layer, so the history
 * trail is genuine). All demo accounts use the password: Password123
 */
const mongoose = require('mongoose');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { SLA_HOURS } = require('../config/constants');
const Counter = require('../models/Counter');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const svc = require('../services/ticket.service');

const PASSWORD = 'Password123';
const HOUR = 36e5;

const USERS = [
  { key: 'admin', name: 'Priya Admin', email: 'admin@campusfix.dev', role: 'admin' },
  {
    key: 'ravi',
    name: 'Ravi Kumar',
    email: 'ravi@campusfix.dev',
    role: 'staff',
    specialization: 'electrical',
  },
  {
    key: 'meena',
    name: 'Meena Rao',
    email: 'meena@campusfix.dev',
    role: 'staff',
    specialization: 'it_network',
  },
  {
    key: 'joseph',
    name: 'Joseph D',
    email: 'joseph@campusfix.dev',
    role: 'staff',
    specialization: 'plumbing',
  },
  { key: 'ananya', name: 'Ananya S', email: 'student@campusfix.dev', role: 'student' },
  { key: 'karthik', name: 'Karthik M', email: 'karthik@campusfix.dev', role: 'student' },
];

// [reporter, hoursAgo, ticket, steps]  steps: assign:<staff> | start | resolve | close | reopen | comment:<who>:<text>
const TICKETS = [
  [
    'ananya',
    2,
    {
      title: 'Projector not turning on in lecture hall',
      description: 'The ceiling projector in LH-204 shows no power light. Class at 2pm needs it.',
      category: 'electrical',
      priority: 'high',
      location: { building: 'Academic Block A', room: 'LH-204' },
    },
    ['assign:ravi', 'start', 'comment:ravi:Checked the socket, replacing the power cable now.'],
  ],
  [
    'karthik',
    30,
    {
      title: 'Wi-Fi keeps dropping on 3rd floor',
      description:
        'Connection to DSU-Students drops every few minutes near the library reading room.',
      category: 'it_network',
      priority: 'medium',
      location: { building: 'Central Library', room: '3rd floor' },
    },
    ['assign:meena'],
  ],
  [
    'ananya',
    80,
    {
      title: 'Leaking tap in hostel washroom',
      description:
        'Tap in the second washroom on the ground floor has been leaking continuously for two days.',
      category: 'plumbing',
      priority: 'medium',
      location: { building: 'Boys Hostel 2', room: 'Ground floor' },
    },
    ['assign:joseph', 'start', 'resolve:Replaced the washer and tightened the valve.'],
  ],
  [
    'karthik',
    120,
    {
      title: 'Broken chair in seminar room',
      description: 'Two chairs in the front row have cracked seats and are unsafe to sit on.',
      category: 'furniture',
      priority: 'low',
      location: { building: 'Academic Block B', room: 'SR-11' },
    },
    ['assign:ravi', 'start', 'resolve:Both chairs replaced from store.', 'close'],
  ],
  [
    'ananya',
    6,
    {
      title: 'Corridor lights flickering',
      description: 'Tube lights along the 1st floor corridor flicker badly in the evenings.',
      category: 'electrical',
      priority: 'medium',
      location: { building: 'Academic Block A', room: '1st floor corridor' },
    },
    [],
  ],
  [
    'karthik',
    10,
    {
      title: 'Lab PCs cannot reach the internet',
      description: 'All systems in Lab 3 show "no internet" since this morning; lab exam tomorrow.',
      category: 'it_network',
      priority: 'urgent',
      location: { building: 'CSE Block', room: 'Lab 3' },
    },
    ['assign:meena', 'start'],
  ],
  [
    'ananya',
    200,
    {
      title: 'Water cooler not cooling',
      description: 'The water cooler near the canteen dispenses warm water.',
      category: 'other',
      priority: 'low',
      location: { building: 'Canteen', room: '' },
    },
    [
      'assign:joseph',
      'start',
      'resolve:Refilled gas and cleaned the condenser.',
      'reopen:Still warm by afternoon.',
    ],
  ],
  [
    'karthik',
    1,
    {
      title: 'Overflowing dustbins near block entrance',
      description: 'Dustbins at the main entrance have not been emptied and are overflowing.',
      category: 'cleanliness',
      priority: 'medium',
      location: { building: 'Academic Block B', room: 'Entrance' },
    },
    ['comment:karthik:Attaching more detail: it is the bins next to the notice board.'],
  ],
];

async function run() {
  await connectDB(config.mongoUri);
  console.log(`Seeding ${mongoose.connection.name}…`);
  await Promise.all([User.deleteMany({}), Ticket.deleteMany({}), Counter.deleteMany({})]);

  const users = {};
  for (const { key, ...data } of USERS) {
    users[key] = await User.create({ ...data, password: PASSWORD });
  }

  for (const [reporterKey, hoursAgo, input, steps] of TICKETS) {
    const reporter = users[reporterKey];
    const { id } = await svc.createTicket(input, reporter);

    // Backdate so the demo has realistic ages and some overdue tickets.
    const createdAt = new Date(Date.now() - hoursAgo * HOUR);
    const dueAt = new Date(createdAt.getTime() + SLA_HOURS[input.priority] * HOUR);
    await Ticket.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { createdAt, dueAt, 'history.0.at': createdAt } }
    );

    for (const step of steps) {
      const [op, arg, text] = step.split(':');
      const current = await Ticket.findById(id);
      const assignee = current.assignee && (await User.findById(current.assignee));
      if (op === 'assign') await svc.assignTicket(id, users[arg].id, users.admin);
      if (op === 'start') await svc.changeStatus(id, { status: 'in_progress' }, assignee);
      if (op === 'resolve') await svc.changeStatus(id, { status: 'resolved', note: arg }, assignee);
      if (op === 'close') await svc.changeStatus(id, { status: 'closed' }, reporter);
      if (op === 'reopen')
        await svc.changeStatus(id, { status: 'in_progress', note: arg }, reporter);
      if (op === 'comment') await svc.addComment(id, text, users[arg]);
    }
  }

  console.log(`Created ${USERS.length} users and ${TICKETS.length} tickets.`);
  console.log(`Log in with any of these (password: ${PASSWORD}):`);
  USERS.forEach((u) => console.log(`  ${u.role.padEnd(7)} ${u.email}`));
  await disconnectDB();
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
