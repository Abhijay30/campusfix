const { describe, test } = require('node:test');
const { expect } = require('expect');
const { computeDueAt, isOverdue, HOUR_MS } = require('../../src/services/sla');

describe('SLA', () => {
  const created = new Date('2026-01-01T00:00:00Z');

  for (const [priority, hours] of [
    ['urgent', 4],
    ['high', 24],
    ['medium', 72],
    ['low', 168],
  ]) {
    test(`${priority} tickets are due ${hours} hours after creation`, () => {
      expect(computeDueAt(priority, created).getTime() - created.getTime()).toBe(hours * HOUR_MS);
    });
  }

  test('rejects an unknown priority', () => {
    expect(() => computeDueAt('critical', created)).toThrow('Unknown priority');
  });

  test('an unfinished ticket past its due time is overdue', () => {
    const now = new Date('2026-01-02T00:00:00Z');
    expect(isOverdue({ status: 'in_progress', dueAt: new Date('2026-01-01T12:00:00Z') }, now)).toBe(
      true
    );
    expect(isOverdue({ status: 'open', dueAt: new Date('2026-01-03T00:00:00Z') }, now)).toBe(false);
  });

  test('resolved and closed tickets are never overdue', () => {
    const past = new Date('2020-01-01');
    expect(isOverdue({ status: 'resolved', dueAt: past })).toBe(false);
    expect(isOverdue({ status: 'closed', dueAt: past })).toBe(false);
  });
});
