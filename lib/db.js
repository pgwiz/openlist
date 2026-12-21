import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is not set");

let clientPromise;
if (!global._openlistMongo) {
  const client = new MongoClient(uri, { maxPoolSize: 10 });
  global._openlistMongo = client.connect();
}
clientPromise = global._openlistMongo;

export async function getDb() {
  const client = await clientPromise;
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
  return db;
}
