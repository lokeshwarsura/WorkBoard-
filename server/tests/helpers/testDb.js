const mongoose = require('mongoose');
const ConnectionString = require('mongodb-connection-string-url').default;
const env = require('../../config/env');

const resolveIsolatedTestUri = () => {
  if (process.env.MONGO_TEST_URI) {
    return process.env.MONGO_TEST_URI;
  }

  if (!env.MONGO_URI) {
    throw new Error(
      'MONGO_TEST_URI or MONGO_URI must be configured to run database integration tests.'
    );
  }

  const cs = new ConnectionString(env.MONGO_URI);
  const currentDb = (cs.pathname || '/workboard').replace(/^\//, '') || 'workboard';
  const testDbName = currentDb.endsWith('_test')
    ? currentDb
    : `${currentDb}_test`;

  cs.pathname = `/${testDbName}`;
  return cs.toString();
};

const connectTestDB = async () => {
  const testUri = resolveIsolatedTestUri();
  mongoose.set('strictQuery', true);
  mongoose.set('bufferCommands', false);

  await mongoose.connect(testUri, {
    serverSelectionTimeoutMS: 8000,
  });

  if (!mongoose.connection.name.endsWith('_test')) {
    await mongoose.disconnect();
    throw new Error(
      `Refusing to run tests against non-test database: "${mongoose.connection.name}"`
    );
  }

  // Ensure collections & indexes match current schemas prior to multi-document ACID transactions
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes())
  );

  return mongoose.connection.name;
};

const clearTestCollections = async () => {
  if (!mongoose.connection.name || !mongoose.connection.name.endsWith('_test')) {
    throw new Error('Safety block: clearTestCollections requires a *_test database.');
  }

  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
};

const disconnectTestDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close(true);
  }
  await mongoose.disconnect();
};

module.exports = {
  resolveIsolatedTestUri,
  connectTestDB,
  clearTestCollections,
  disconnectTestDB,
};
