const { describe, test, before, after, afterEach } = require('node:test');
const { expect } = require('expect');
const db = require('../helpers/db');
const { app, request, makeUser, PASSWORD } = require('../helpers/factory');

before(db.connect);
afterEach(db.clear);
after(db.close);

describe('POST /api/auth/register', () => {
  const payload = { name: 'Ananya S', email: 'Ananya@Example.com', password: 'secret123' };

  test('creates a student account and returns a token', async () => {
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      name: 'Ananya S',
      email: 'ananya@example.com',
      role: 'student',
    });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user._id).toBeUndefined();
  });

  test('ignores attempts to self-register as admin', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...payload, role: 'admin' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/Unknown field/);
  });

  test('rejects a duplicate email (case-insensitive) with 409', async () => {
    await request(app).post('/api/auth/register').send(payload);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...payload, email: 'ANANYA@example.com' });
    expect(res.status).toBe(409);
  });

  test('returns field-level validation errors', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test('stores a hashed password, never the plain text', async () => {
    await request(app).post('/api/auth/register').send(payload);
    const User = require('../../src/models/User');
    const stored = await User.findOne({ email: 'ananya@example.com' }).select('+password');
    expect(stored.password).not.toBe(payload.password);
    expect(stored.password).toMatch(/^\$2[aby]\$/);
  });
});

describe('POST /api/auth/login', () => {
  test('logs in with correct credentials', async () => {
    const { user } = await makeUser('staff');
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('staff');
  });

  test('gives the same 401 for wrong password and unknown email', async () => {
    const { user } = await makeUser();
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'nope12345' });
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'x@y.dev', password: 'nope12345' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });
});

describe('GET /api/auth/me', () => {
  test('returns the current user for a valid token', async () => {
    const { user, auth } = await makeUser();
    const res = await request(app).get('/api/auth/me').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });

  for (const [label, headers] of [
    ['no header', {}],
    ['malformed header', { Authorization: 'Token abc' }],
    ['bad token', { Authorization: 'Bearer not.a.jwt' }],
  ]) {
    test(`401 with ${label}`, async () => {
      const res = await request(app).get('/api/auth/me').set(headers);
      expect(res.status).toBe(401);
    });
  }

  test('401 if the account was deleted after the token was issued', async () => {
    const { user, auth } = await makeUser();
    await user.deleteOne();
    const res = await request(app).get('/api/auth/me').set(auth);
    expect(res.status).toBe(401);
  });
});

describe('general API behaviour', () => {
  test('unknown routes return a JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/Route not found/);
  });

  test('malformed JSON returns 400, not 500', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/not valid JSON/);
  });

  test('health check reports database status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.body).toEqual({ status: 'ok', database: true });
  });
});
