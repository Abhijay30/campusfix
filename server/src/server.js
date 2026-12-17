const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { describeListenError } = require('./utils/listenError');
const createApp = require('./app');

async function start() {
  try {
    await connectDB(config.mongoUri);
    console.log('MongoDB connected');
  } catch (err) {
    console.error(`Could not connect to MongoDB at ${config.mongoUri}\n${err.message}`);
    process.exit(1);
  }

  const server = createApp().listen(config.port, () => {
    console.log(`CampusFix API listening on http://localhost:${config.port}`);
  });

  // e.g. the port is already taken: explain what to do instead of an unhandled stack trace.
  server.on('error', async (err) => {
    console.error(`\n${describeListenError(err, config.port) || err.stack}\n`);
    await disconnectDB();
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
