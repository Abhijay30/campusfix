const { describe, test, before, after, beforeEach, afterEach } = require('node:test');
const { expect } = require('expect');
const mongoose = require('mongoose');
const db = require('../helpers/db');
const { app, request, makeUser, validTicket, createTicket } = require('../helpers/factory');
const Ticket = require('../../src/models/Ticket');

before(db.connect);
afterEach(db.clear);
after(db.close);

let student;
let otherStudent;
let staff;
let otherStaff;
let admin;

beforeEach(async () => {
  [student, otherStudent, staff, otherStaff, admin] = await Promise.all([
    makeUser('student'),
    makeUser('student'),
    makeUser('staff', { specialization: 'electrical' }),
    makeUser('staff'),
    makeUser('admin'),
  ]);
});

const patch = (id, action, actor, body) =>
  request(app).patch(`/api/tickets/${id}/${action}`).set(actor.auth).send(body);

describe('creating tickets', () => {
  test('a student creates a ticket with number, SLA due date and history', async () => {
    const res = await request(app).post('/api/tickets').set(student.auth).send(validTicket());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      ticketNo: 'CF-0001',
      status: 'open',
      priority: 'high',
      isOverdue: false,
      reporter: { id: student.user.id },
    });
    const hours = (new Date(res.body.dueAt) - new Date(res.body.createdAt)) / 36e5;
    expect(hours).toBeCloseTo(24, 1);
    expect(res.body.history).toHaveLength(1);
    expect(res.body.history[0]).toMatchObject({ action: 'created', to: 'open' });
    expect(res.body.permissions.canDelete).toBe(true);
  });

  test('ticket numbers increase sequentially', async () => {
    await createTicket(student);
    const second = await createTicket(student);
    expect(second.ticketNo).toBe('CF-0002');
  });

  test('defaults priority to medium', async () => {
    const { priority, ...noPriority } = validTicket();
    const res = await request(app).post('/api/tickets').set(student.auth).send(noPriority);
    expect(priority).toBe('high');
    expect(res.body.priority).toBe('medium');
  });

  test('rejects invalid input with field details', async () => {
    const res = await request(app)
      .post('/api/tickets')
      .set(student.auth)
      .send({ title: 'Hi', description: 'short', category: 'magic', location: {} });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining(['title', 'description', 'category', 'location.building'])
    );
    expect(await Ticket.countDocuments()).toBe(0);
  });

  test('staff cannot raise tickets', async () => {
    const res = await request(app).post('/api/tickets').set(staff.auth).send(validTicket());
    expect(res.status).toBe(403);
  });

  test('requires authentication', async () => {
    const res = await request(app).post('/api/tickets').send(validTicket());
    expect(res.status).toBe(401);
  });
});

describe('listing and visibility', () => {
  test('each role only sees its own scope', async () => {
    const mine = await createTicket(student, { title: 'My ticket one' });
    await createTicket(otherStudent, { title: 'Someone else ticket' });
    await patch(mine.id, 'assign', admin, { assigneeId: staff.user.id });

    const asStudent = await request(app).get('/api/tickets').set(student.auth);
    const asStaff = await request(app).get('/api/tickets').set(staff.auth);
    const asOtherStaff = await request(app).get('/api/tickets').set(otherStaff.auth);
    const asAdmin = await request(app).get('/api/tickets').set(admin.auth);

    expect(asStudent.body.items.map((t) => t.title)).toEqual(['My ticket one']);
    expect(asStaff.body.items.map((t) => t.id)).toEqual([mine.id]);
    expect(asOtherStaff.body.total).toBe(0);
    expect(asAdmin.body.total).toBe(2);
  });

  test("another user's ticket is a 404, not a 403 (no information leak)", async () => {
    const t = await createTicket(student);
    const res = await request(app).get(`/api/tickets/${t.id}`).set(otherStudent.auth);
    expect(res.status).toBe(404);
  });

  test('filters, search, sort and pagination', async () => {
    await createTicket(student, { title: 'Leaking tap', category: 'plumbing', priority: 'low' });
    await createTicket(student, {
      title: 'Wifi down in lab',
      category: 'it_network',
      priority: 'urgent',
    });
    await createTicket(student, {
      title: 'Fan not working',
      category: 'electrical',
      priority: 'medium',
    });

    const byCategory = await request(app).get('/api/tickets?category=plumbing').set(admin.auth);
    expect(byCategory.body.items.map((t) => t.title)).toEqual(['Leaking tap']);

    const search = await request(app).get('/api/tickets?q=wifi').set(admin.auth);
    expect(search.body.items).toHaveLength(1);

    const sorted = await request(app).get('/api/tickets?sort=priority').set(admin.auth);
    expect(sorted.body.items.map((t) => t.priority)).toEqual(['urgent', 'medium', 'low']);

    const page2 = await request(app).get('/api/tickets?limit=2&page=2').set(admin.auth);
    expect(page2.body).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 });
    expect(page2.body.items).toHaveLength(1);

    expect(sorted.body.items[0].comments).toBeUndefined(); // list payload stays light
  });

  test('search input is treated as text, not as a regex', async () => {
    await createTicket(student, { title: 'Normal ticket title' });
    const res = await request(app).get('/api/tickets?q=.*').set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  test('overdue filter', async () => {
    const late = await createTicket(student, { title: 'Old urgent issue', priority: 'urgent' });
    await createTicket(student, { title: 'Fresh issue here' });
    await Ticket.updateOne({ _id: late.id }, { dueAt: new Date(Date.now() - 1000) });

    const res = await request(app).get('/api/tickets?overdue=true').set(admin.auth);
    expect(res.body.items.map((t) => t.id)).toEqual([late.id]);
    expect(res.body.items[0].isOverdue).toBe(true);
  });

  test('active filter hides resolved and closed tickets', async () => {
    const done = await createTicket(student, { title: 'Already handled' });
    const live = await createTicket(student, { title: 'Still pending' });
    await patch(done.id, 'status', admin, { status: 'closed', note: 'Duplicate' });

    const res = await request(app).get('/api/tickets?active=true').set(admin.auth);
    expect(res.body.items.map((t) => t.id)).toEqual([live.id]);
  });

  test('rejects invalid query params', async () => {
    const res = await request(app).get('/api/tickets?status=done&limit=500').set(admin.auth);
    expect(res.status).toBe(400);
  });

  test('invalid id → 400, unknown id → 404', async () => {
    const bad = await request(app).get('/api/tickets/123').set(admin.auth);
    const missing = await request(app)
      .get(`/api/tickets/${new mongoose.Types.ObjectId()}`)
      .set(admin.auth);
    expect(bad.status).toBe(400);
    expect(missing.status).toBe(404);
  });
});

describe('full workflow', () => {
  test('open → assigned → in_progress → resolved → closed', async () => {
    const t = await createTicket(student);

    let res = await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'assigned', assignee: { id: staff.user.id } });

    res = await request(app).get(`/api/tickets/${t.id}`).set(staff.auth);
    expect(res.body.permissions.transitions.map((x) => x.action)).toEqual(['start']);

    res = await patch(t.id, 'status', staff, { status: 'in_progress' });
    expect(res.body.status).toBe('in_progress');

    res = await patch(t.id, 'status', staff, { status: 'resolved', note: 'Replaced the fuse' });
    expect(res.body).toMatchObject({ status: 'resolved', resolutionNote: 'Replaced the fuse' });
    expect(res.body.resolvedAt).toBeTruthy();

    res = await patch(t.id, 'status', student, { status: 'closed' });
    expect(res.body.status).toBe('closed');
    expect(res.body.closedAt).toBeTruthy();

    const actions = res.body.history.map((h) => `${h.action}:${h.to}`);
    expect(actions).toEqual([
      'created:open',
      `assigned:${staff.user.name}`,
      'status_changed:in_progress',
      'status_changed:resolved',
      'status_changed:closed',
    ]);
    expect(res.body.history.every((h) => h.by && h.by.name)).toBe(true);
  });

  test('reporter can reopen a resolved ticket, which clears the resolution', async () => {
    const t = await createTicket(student);
    await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });
    await patch(t.id, 'status', staff, { status: 'in_progress' });
    await patch(t.id, 'status', staff, { status: 'resolved', note: 'Fixed' });

    const noNote = await patch(t.id, 'status', student, { status: 'in_progress' });
    expect(noNote.status).toBe(400);

    const res = await patch(t.id, 'status', student, {
      status: 'in_progress',
      note: 'Still broken',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'in_progress',
      resolvedAt: null,
      resolutionNote: null,
    });
  });

  test('invalid transitions → 409; wrong person → 403', async () => {
    const t = await createTicket(student);
    const skip = await patch(t.id, 'status', admin, { status: 'resolved', note: 'x' });
    expect(skip.status).toBe(409);

    await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });
    const studentStarts = await patch(t.id, 'status', student, { status: 'in_progress' });
    expect(studentStarts.status).toBe(403);

    const otherStaffStarts = await patch(t.id, 'status', otherStaff, { status: 'in_progress' });
    expect(otherStaffStarts.status).toBe(404); // can't even see it
  });

  test('assignment rules', async () => {
    const t = await createTicket(student);

    expect((await patch(t.id, 'assign', student, { assigneeId: staff.user.id })).status).toBe(403);
    expect((await patch(t.id, 'assign', admin, { assigneeId: student.user.id })).status).toBe(400);
    expect((await patch(t.id, 'assign', admin, { assigneeId: 'abc' })).status).toBe(400);

    await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });
    expect((await patch(t.id, 'assign', admin, { assigneeId: staff.user.id })).status).toBe(409);

    await patch(t.id, 'status', staff, { status: 'in_progress' });
    const reassigned = await patch(t.id, 'assign', admin, { assigneeId: otherStaff.user.id });
    expect(reassigned.body).toMatchObject({
      status: 'assigned',
      assignee: { id: otherStaff.user.id },
    });

    // The previous assignee loses access.
    expect((await request(app).get(`/api/tickets/${t.id}`).set(staff.auth)).status).toBe(404);
  });

  test('admin can reject an open ticket with a reason', async () => {
    const t = await createTicket(student);
    const res = await patch(t.id, 'status', admin, {
      status: 'closed',
      note: 'Duplicate of CF-0001',
    });
    expect(res.body.status).toBe('closed');
  });

  test('changing priority recalculates the due date', async () => {
    const t = await createTicket(student, { priority: 'low' });
    expect((await patch(t.id, 'priority', student, { priority: 'urgent' })).status).toBe(403);

    const res = await patch(t.id, 'priority', admin, { priority: 'urgent' });
    const hours = (new Date(res.body.dueAt) - new Date(res.body.createdAt)) / 36e5;
    expect(hours).toBeCloseTo(4, 1);
    expect(res.body.history.at(-1)).toMatchObject({
      action: 'priority_changed',
      from: 'low',
      to: 'urgent',
    });
  });
});

describe('editing', () => {
  const edit = (id, actor, body) =>
    request(app).patch(`/api/tickets/${id}`).set(actor.auth).send(body);

  test('reporter can edit an open ticket; changes are recorded in history', async () => {
    const t = await createTicket(student, { priority: 'low' });
    const res = await edit(t.id, student, {
      title: 'Projector and speakers not working',
      priority: 'urgent',
      location: { building: 'Block A', room: 'LH-205' },
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: 'Projector and speakers not working',
      priority: 'urgent',
      location: { building: 'Block A', room: 'LH-205' },
      description: t.description, // untouched fields stay as they were
    });
    const hours = (new Date(res.body.dueAt) - new Date(res.body.createdAt)) / 36e5;
    expect(hours).toBeCloseTo(4, 1); // new priority → new SLA deadline
    expect(res.body.history.at(-1)).toMatchObject({
      action: 'edited',
      note: 'Changed title, priority, location',
    });
    expect(res.body.permissions.canEdit).toBe(true);
  });

  test('saving without real changes adds no history entry', async () => {
    const t = await createTicket(student);
    const res = await edit(t.id, student, { title: t.title });
    expect(res.status).toBe(200);
    expect(res.body.history).toHaveLength(1);
  });

  test('cannot edit once the ticket is assigned (409)', async () => {
    const t = await createTicket(student);
    await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });
    const res = await edit(t.id, student, { title: 'Changed my mind here' });
    expect(res.status).toBe(409);

    const detail = await request(app).get(`/api/tickets/${t.id}`).set(student.auth);
    expect(detail.body.permissions.canEdit).toBe(false);
  });

  test('only the reporter may edit: admin 403, other users 404', async () => {
    const t = await createTicket(student);
    expect((await edit(t.id, admin, { title: 'Admin rewrite' })).status).toBe(403);
    expect((await edit(t.id, otherStudent, { title: 'Not mine at all' })).status).toBe(404);
    expect((await edit(t.id, staff, { title: 'Not mine at all' })).status).toBe(404);
  });

  test('validates input like ticket creation does', async () => {
    const t = await createTicket(student);

    const invalid = await edit(t.id, student, { title: 'Hi', category: 'magic' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['title', 'category'])
    );

    expect((await edit(t.id, student, {})).status).toBe(400); // nothing to update
    expect((await edit(t.id, student, { status: 'closed' })).status).toBe(400); // not editable here
  });
});

describe('comments', () => {
  test('reporter and assignee can comment; closed tickets cannot be commented on', async () => {
    const t = await createTicket(student);
    await patch(t.id, 'assign', admin, { assigneeId: staff.user.id });

    let res = await request(app)
      .post(`/api/tickets/${t.id}/comments`)
      .set(staff.auth)
      .send({ body: 'On my way' });
    expect(res.status).toBe(201);
    expect(res.body.comments[0]).toMatchObject({
      body: 'On my way',
      author: { name: staff.user.name },
    });

    res = await request(app)
      .post(`/api/tickets/${t.id}/comments`)
      .set(student.auth)
      .send({ body: '   ' });
    expect(res.status).toBe(400);

    await patch(t.id, 'status', admin, { status: 'closed', note: 'Done' });
    // assigned → closed via reject is admin-only and allowed; now comments are locked.
    res = await request(app)
      .post(`/api/tickets/${t.id}/comments`)
      .set(student.auth)
      .send({ body: 'Thanks' });
    expect(res.status).toBe(409);
  });
});

describe('deleting', () => {
  test('reporter can withdraw an open ticket, but not after assignment', async () => {
    const a = await createTicket(student);
    expect((await request(app).delete(`/api/tickets/${a.id}`).set(student.auth)).status).toBe(204);
    expect(await Ticket.findById(a.id)).toBeNull();

    const b = await createTicket(student);
    await patch(b.id, 'assign', admin, { assigneeId: staff.user.id });
    expect((await request(app).delete(`/api/tickets/${b.id}`).set(student.auth)).status).toBe(403);
    expect((await request(app).delete(`/api/tickets/${b.id}`).set(admin.auth)).status).toBe(204);
  });
});

describe('stats', () => {
  test('counts by status and category, overdue, and average resolution time', async () => {
    const a = await createTicket(student, { category: 'plumbing' });
    await createTicket(student, { category: 'plumbing' });
    await createTicket(otherStudent, { category: 'electrical' });

    await patch(a.id, 'assign', admin, { assigneeId: staff.user.id });
    await patch(a.id, 'status', staff, { status: 'in_progress' });
    await patch(a.id, 'status', staff, { status: 'resolved', note: 'ok' });

    const asAdmin = await request(app).get('/api/tickets/stats').set(admin.auth);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.total).toBe(3);
    expect(asAdmin.body.byStatus).toMatchObject({ open: 2, resolved: 1, closed: 0 });
    expect(asAdmin.body.byCategory[0]).toEqual({ category: 'plumbing', count: 2 });
    expect(asAdmin.body.avgResolutionHours).toEqual(expect.any(Number));

    const asStudent = await request(app).get('/api/tickets/stats').set(student.auth);
    expect(asStudent.body.total).toBe(2); // scoped to own tickets
  });
});

describe('users (admin)', () => {
  test('admin creates staff and sees their workload', async () => {
    const res = await request(app).post('/api/users').set(admin.auth).send({
      name: 'New Tech',
      email: 'tech@x.dev',
      password: 'Password1',
      role: 'staff',
      specialization: 'plumbing',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ role: 'staff', specialization: 'plumbing' });

    const t = await createTicket(student);
    await patch(t.id, 'assign', admin, { assigneeId: res.body.id });

    const list = await request(app).get('/api/users?role=staff').set(admin.auth);
    const tech = list.body.find((u) => u.id === res.body.id);
    expect(tech.activeTickets).toBe(1);
  });

  test('non-admins cannot manage users', async () => {
    expect((await request(app).get('/api/users').set(staff.auth)).status).toBe(403);
    expect((await request(app).get('/api/users').set(student.auth)).status).toBe(403);
  });
});
