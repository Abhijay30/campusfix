const { describe, test } = require('node:test');
const { expect } = require('expect');
const { describeListenError } = require('../../src/utils/listenError');

describe('describeListenError', () => {
  test('explains a busy port and how to fix it', () => {
    const message = describeListenError({ code: 'EADDRINUSE' }, 5000);
    expect(message).toMatch(/Port 5000 is already in use/);
    expect(message).toMatch(/set PORT in server\/\.env/);
  });

  test('explains a permission error', () => {
    expect(describeListenError({ code: 'EACCES' }, 80)).toMatch(/Permission denied to use port 80/);
  });

  test('returns null for unknown errors so they are not swallowed', () => {
    expect(describeListenError(new Error('boom'), 5000)).toBeNull();
  });
});
