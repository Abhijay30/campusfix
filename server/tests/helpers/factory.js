const request = require('supertest');
const createApp = require('../../src/app');
const User = require('../../src/models/User');
const { signToken } = require('../../src/middleware/auth');

const app = createApp();
const PASSWORD = 'Password123';

let counter = 0;

/** Creates a user directly in the DB and returns { user, token, auth } for requests. */
async function makeUser(role = 'student', overrides = {}) {
  counter += 1;
  const user = await User.create({
    name: `${role} user ${counter}`,
    email: `${role}${counter}@test.dev`,
    password: PASSWORD,
    role,
    ...overrides,
  });
  const token = signToken(user);
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
}

const validTicket = (overrides = {}) => ({
  title: 'Projector not working',
  description: 'The projector in LH-204 does not turn on at all.',
  category: 'electrical',
  priority: 'high',
  location: { building: 'Block A', room: 'LH-204' },
  ...overrides,
});

async function createTicket(actor, overrides) {
  const res = await request(app).post('/api/tickets').set(actor.auth).send(validTicket(overrides));
  if (res.status !== 201) throw new Error(`createTicket failed: ${JSON.stringify(res.body)}`);
  return res.body;
}

module.exports = { app, request, makeUser, validTicket, createTicket, PASSWORD };
