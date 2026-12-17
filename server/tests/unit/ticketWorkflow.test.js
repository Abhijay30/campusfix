const { describe, test } = require('node:test');
const { expect } = require('expect');
const workflow = require('../../src/services/ticketWorkflow');

const admin = { id: 'a1', role: 'admin' };
const reporter = { id: 'r1', role: 'student' };
const staff = { id: 's1', role: 'staff' };
const otherStudent = { id: 'x1', role: 'student' };
const otherStaff = { id: 's2', role: 'staff' };

const ticket = (status, extra = {}) => ({ status, reporter: 'r1', assignee: 's1', ...extra });
const targets = (t, u) => workflow.allowedTransitions(t, u).map((x) => x.to);

describe('ticket workflow rules', () => {
  test('visibility: reporter, assignee and admin only', () => {
    const t = ticket('assigned');
    expect(workflow.canView(t, reporter)).toBe(true);
    expect(workflow.canView(t, staff)).toBe(true);
    expect(workflow.canView(t, admin)).toBe(true);
    expect(workflow.canView(t, otherStudent)).toBe(false);
    expect(workflow.canView(t, otherStaff)).toBe(false);
  });

  test('works with populated documents as well as raw ids', () => {
    const t = ticket('assigned', { reporter: { _id: 'r1', name: 'R' }, assignee: { _id: 's1' } });
    expect(workflow.actorsFor(t, reporter).has('reporter')).toBe(true);
    expect(workflow.actorsFor(t, staff).has('assignee')).toBe(true);
  });

  test('only the assignee or admin can start work', () => {
    expect(targets(ticket('assigned'), staff)).toContain('in_progress');
    expect(targets(ticket('assigned'), admin)).toContain('in_progress');
    expect(targets(ticket('assigned'), reporter)).toEqual([]);
  });

  test('reporter can close or reopen a resolved ticket, not the assignee', () => {
    expect(targets(ticket('resolved'), reporter).sort()).toEqual(['closed', 'in_progress']);
    expect(targets(ticket('resolved'), staff)).toEqual([]);
  });

  test('closed tickets allow no transitions and no comments', () => {
    const t = ticket('closed');
    expect(targets(t, admin)).toEqual([]);
    expect(workflow.canComment(t, reporter)).toBe(false);
  });

  test('assertTransition: invalid move → 409', () => {
    expect(() => workflow.assertTransition(ticket('open'), admin, 'resolved')).toThrow(
      expect.objectContaining({ statusCode: 409 })
    );
  });

  test('assertTransition: valid move by wrong person → 403', () => {
    expect(() =>
      workflow.assertTransition(ticket('in_progress'), reporter, 'resolved', 'done')
    ).toThrow(expect.objectContaining({ statusCode: 403 }));
  });

  test('assertTransition: missing required note → 400', () => {
    expect(() =>
      workflow.assertTransition(ticket('in_progress'), staff, 'resolved', '   ')
    ).toThrow(expect.objectContaining({ statusCode: 400 }));
    expect(() =>
      workflow.assertTransition(ticket('in_progress'), staff, 'resolved', 'fixed')
    ).not.toThrow();
  });

  test('reporter may withdraw only while open; admin may always delete', () => {
    expect(workflow.canDelete(ticket('open', { assignee: null }), reporter)).toBe(true);
    expect(workflow.canDelete(ticket('assigned'), reporter)).toBe(false);
    expect(workflow.canDelete(ticket('closed'), admin)).toBe(true);
    expect(workflow.canDelete(ticket('open'), staff)).toBe(false);
  });

  test('only the reporter can edit, and only while the ticket is open', () => {
    expect(workflow.canEdit(ticket('open', { assignee: null }), reporter)).toBe(true);
    expect(workflow.canEdit(ticket('assigned'), reporter)).toBe(false);
    expect(workflow.canEdit(ticket('open', { assignee: null }), admin)).toBe(false);
    expect(workflow.canEdit(ticket('open', { assignee: null }), otherStudent)).toBe(false);
    expect(workflow.permissionsFor(ticket('open', { assignee: null }), reporter).canEdit).toBe(
      true
    );
  });

  test('only admin can assign, and not once resolved/closed', () => {
    expect(workflow.canAssign(ticket('open'), admin)).toBe(true);
    expect(workflow.canAssign(ticket('in_progress'), admin)).toBe(true);
    expect(workflow.canAssign(ticket('resolved'), admin)).toBe(false);
    expect(workflow.canAssign(ticket('open'), staff)).toBe(false);
  });
});
