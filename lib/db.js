import { MongoClient } from "mongodb";
import { openSqliteDb } from "./sqlite-db.js";

// MongoDB is the production database. When MONGODB_URI is not set the app
// falls back to a local SQLite file (data/openlist.sqlite, or SQLITE_PATH)
// with a seeded demo user, so a fresh clone runs with zero setup.
let dbPromise;

async function openMongoDb(uri) {
  if (!global._openlistMongo) {
    const client = new MongoClient(uri, { maxPoolSize: 10 });
    global._openlistMongo = client.connect();
  }
  const client = await global._openlistMongo;
  const db = client.db(process.env.MONGODB_DB || "openlist");
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("lists").createIndex({ userId: 1, createdAt: 1 }),
    db.collection("items").createIndex({ listId: 1, userId: 1, createdAt: 1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("notifications").createIndex({ userId: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } }),
    db.collection("auditLogs").createIndex({ createdAt: -1 }),
    db.collection("sessions").createIndex({ userId: 1, revokedAt: 1, lastSeenAt: -1 }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  db.backend = "mongodb";
  return db;
}

export async function getDb() {
  if (!dbPromise) {
    const uri = process.env.MONGODB_URI;
    dbPromise = uri ? openMongoDb(uri) : openSqliteDb();
    // Don't cache a failed connection forever; let the next request retry.
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}
