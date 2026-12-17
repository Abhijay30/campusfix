import { describe, expect, test } from 'vitest';
import { categoryLabel, formatLocation, initials, relativeTime } from '../utils/format';
import { validateAccount, validateTicket } from '../utils/validation';

describe('validateTicket', () => {
  const valid = {
    title: 'Projector broken',
    description: 'Does not power on at all',
    category: 'electrical',
    location: { building: 'Block A', room: '' },
  };

  test('accepts a valid ticket', () => {
    expect(validateTicket(valid)).toEqual({});
  });

  test('reports every invalid field, ignoring surrounding spaces', () => {
    const errors = validateTicket({
      title: '   hi   ',
      description: 'short',
      category: '',
      location: { building: '  ', room: '' },
    });
    expect(Object.keys(errors).sort()).toEqual([
      'category',
      'description',
      'location.building',
      'title',
    ]);
  });
});

describe('validateAccount', () => {
  test('requires a letter and a number in the password', () => {
    expect(
      validateAccount({ name: 'Ann', email: 'a@b.co', password: 'abcdefgh' }).password
    ).toMatch(/number/);
    expect(validateAccount({ name: 'Ann', email: 'a@b.co', password: 'abcdefg1' })).toEqual({});
  });

  test('rejects a malformed email', () => {
    expect(
      validateAccount({ name: 'Ann', email: 'nope', password: 'abcdefg1' }).email
    ).toBeDefined();
  });
});

describe('format helpers', () => {
  test('relativeTime', () => {
    const now = new Date('2026-01-01T12:00:00Z').getTime();
    expect(relativeTime('2026-01-01T09:00:00Z', now)).toBe('3 hours ago');
    expect(relativeTime('2026-01-03T12:00:00Z', now)).toBe('in 2 days');
    expect(relativeTime('2026-01-01T11:59:40Z', now)).toBe('just now');
  });

  test('formatLocation skips empty parts', () => {
    expect(formatLocation({ building: 'Block A', room: '' })).toBe('Block A');
    expect(formatLocation({ building: 'Block A', room: 'LH-1' })).toBe('Block A · LH-1');
  });

  test('initials and labels', () => {
    expect(initials('ananya s rao')).toBe('AS');
    expect(categoryLabel('it_network')).toBe('IT / Network');
    expect(categoryLabel('unknown')).toBe('unknown');
  });
});
