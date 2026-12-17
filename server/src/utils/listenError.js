/**
 * Turns a server "listen" failure into a short, actionable message.
 * Returns null for errors we don't recognise (those are re-thrown).
 */
function describeListenError(err, port) {
  if (err?.code === 'EADDRINUSE') {
    return [
      `Port ${port} is already in use, so the API cannot start.`,
      '  • Another copy of the app is probably still running: stop it with Ctrl+C in its terminal,',
      '    or on Windows find it with:  Get-NetTCPConnection -LocalPort ' + port + ' -State Listen',
      `  • Or use a different port: set PORT in server/.env (the React dev server follows it).`,
    ].join('\n');
  }
  if (err?.code === 'EACCES') {
    return `Permission denied to use port ${port}. Pick a port above 1024 in server/.env (PORT=5000).`;
  }
  return null;
}

module.exports = { describeListenError };
