/**
 * Safe additive migration for the Attendance compound sort index:
 *   { workDate: -1, checkInAt: -1, _id: 1 }
 *
 * Guarantees:
 * - Dry-run by default (no writes unless --apply is passed).
 * - Strictly additive: calls collection.createIndex() only.
 * - Never calls syncIndexes(), dropIndex(), or dropIndexes().
 * - Never prints MONGO_URI, passwords, or cluster hostnames.
 *
 * Usage (from repository root):
 *   Dry run:  node server/utils/migrateAttendanceIndex.js
 *   Apply:    node server/utils/migrateAttendanceIndex.js --apply --confirm-db=workboard_prod
 */
const mongoose = require('mongoose');
const env = require('../config/env');

const TARGET_COLLECTION = 'attendances';
const TARGET_INDEX_KEYS = Object.freeze({
  workDate: -1,
  checkInAt: -1,
  _id: 1,
});
const TARGET_INDEX_NAME = 'workDate_-1_checkInAt_-1__id_1';

const hasSameKeySpec = (existingKey = {}, expectedKey = TARGET_INDEX_KEYS) => {
  const existingEntries = Object.entries(existingKey);
  const expectedEntries = Object.entries(expectedKey);
  if (existingEntries.length !== expectedEntries.length) return false;
  return expectedEntries.every(
    ([field, dir], idx) =>
      existingEntries[idx][0] === field && existingEntries[idx][1] === dir
  );
};

const parseArgs = (argv = process.argv.slice(2)) => {
  const apply = argv.includes('--apply');
  const confirmArg = argv.find((arg) => arg.startsWith('--confirm-db='));
  const confirmDb = confirmArg ? confirmArg.slice('--confirm-db='.length).trim() : '';
  return { apply, confirmDb };
};

const ensureAttendanceSortIndex = async ({
  db,
  apply = false,
  confirmDb = '',
} = {}) => {
  if (!db) {
    throw new Error('A connected MongoDB db instance is required.');
  }

  const dbName = db.databaseName;
  const collection = db.collection(TARGET_COLLECTION);
  const collections = await db
    .listCollections({ name: TARGET_COLLECTION }, { nameOnly: true })
    .toArray();

  if (collections.length === 0) {
    return {
      database: dbName,
      collection: TARGET_COLLECTION,
      collectionExists: false,
      alreadyExists: false,
      created: false,
      existingIndexes: [],
      message: `Collection "${TARGET_COLLECTION}" does not exist yet in "${dbName}".`,
    };
  }

  const existingIndexes = await collection.indexes();
  const matchingIndex = existingIndexes.find((idx) =>
    hasSameKeySpec(idx.key, TARGET_INDEX_KEYS)
  );

  if (matchingIndex) {
    return {
      database: dbName,
      collection: TARGET_COLLECTION,
      collectionExists: true,
      alreadyExists: true,
      created: false,
      indexName: matchingIndex.name,
      existingIndexes: existingIndexes.map((idx) => ({
        name: idx.name,
        key: idx.key,
        unique: Boolean(idx.unique),
      })),
      message: `Target index already exists as "${matchingIndex.name}". No changes made.`,
    };
  }

  if (!apply) {
    return {
      database: dbName,
      collection: TARGET_COLLECTION,
      collectionExists: true,
      alreadyExists: false,
      created: false,
      plannedIndex: { name: TARGET_INDEX_NAME, key: TARGET_INDEX_KEYS },
      existingIndexes: existingIndexes.map((idx) => ({
        name: idx.name,
        key: idx.key,
        unique: Boolean(idx.unique),
      })),
      message:
        'Dry run only. Re-run with --apply --confirm-db=' +
        dbName +
        ' to create the index additively.',
    };
  }

  if (!confirmDb || confirmDb !== dbName) {
    throw new Error(
      `Safety check failed: --confirm-db="${confirmDb}" does not match connected database "${dbName}".`
    );
  }

  const createdName = await collection.createIndex(TARGET_INDEX_KEYS, {
    name: TARGET_INDEX_NAME,
  });

  return {
    database: dbName,
    collection: TARGET_COLLECTION,
    collectionExists: true,
    alreadyExists: false,
    created: true,
    indexName: createdName,
    existingIndexes: existingIndexes.map((idx) => ({
      name: idx.name,
      key: idx.key,
      unique: Boolean(idx.unique),
    })),
    message: `Created index "${createdName}" additively on "${dbName}.${TARGET_COLLECTION}". Existing indexes were preserved.`,
  };
};

const runCli = async () => {
  const { apply, confirmDb } = parseArgs();

  if (!env.MONGO_URI) {
    throw new Error('MONGO_URI is required to run the Attendance index migration.');
  }

  // Disable autoIndex so connecting does not create or alter any other collection indexes
  await mongoose.connect(env.MONGO_URI, {
    autoIndex: false,
    serverSelectionTimeoutMS: 10000,
  });

  try {
    const result = await ensureAttendanceSortIndex({
      db: mongoose.connection.db,
      apply,
      confirmDb,
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  runCli().catch((err) => {
    console.error(`Migration aborted: ${err.message}`);
    process.exit(1);
  });
}

module.exports = {
  TARGET_COLLECTION,
  TARGET_INDEX_KEYS,
  TARGET_INDEX_NAME,
  hasSameKeySpec,
  parseArgs,
  ensureAttendanceSortIndex,
};
