import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";

// Point the fallback at a throwaway file before importing the db module,
// and make sure no Mongo URI leaks in from the environment.
process.env.SQLITE_PATH = join(mkdtempSync(join(tmpdir(), "openlist-sqlite-")), "test.sqlite");
delete process.env.MONGODB_URI;

const { getDb } = await import("../lib/db.js");
const { DEMO_USER } = await import("../lib/sqlite-db.js");

test("falls back to SQLite when MONGODB_URI is not set", async () => {
  const db = await getDb();
  assert.equal(db.backend, "sqlite");
  assert.deepEqual(await db.command({ ping: 1 }), { ok: 1 });
});

test("demo user is seeded once with a list and items", async () => {
  const db = await getDb();
  const demo = await db.collection("users").findOne({ email: DEMO_USER.email });
  assert.ok(demo, "demo user exists");
  assert.ok(demo._id instanceof ObjectId);
  assert.ok(demo.createdAt instanceof Date);
  assert.equal(await bcrypt.compare(DEMO_USER.password, demo.passwordHash), true);
  const lists = await db.collection("lists").find({ userId: demo._id }).toArray();
  assert.equal(lists.length, 1);
  const items = await db.collection("items").find({ listId: lists[0]._id }).sort({ done: 1, createdAt: 1 }).toArray();
  assert.equal(items.length, 3);
  assert.equal(items.filter((i) => !i.done).length, 2);
});

test("collection API: insert, filter operators, sort, update, delete", async () => {
  const db = await getDb();
  const col = db.collection("items");
  const owner = new ObjectId();
  await col.insertMany([
    { userId: owner, text: "alpha", done: false, dueDate: "2026-12-22", createdAt: new Date("2026-12-21T10:00:00Z") },
    { userId: owner, text: "Beta", done: true, dueDate: null, createdAt: new Date("2026-12-21T11:00:00Z") },
  ]);
  assert.equal(await col.countDocuments({ userId: owner, done: false }), 1);
  const due = await col.find({ userId: owner, done: false, dueDate: { $ne: null, $lte: "2026-12-23" } }).toArray();
  assert.deepEqual(due.map((i) => i.text), ["alpha"]);
  const searched = await db.collection("users")
    .find({ $or: [{ email: { $regex: "DEMO@", $options: "i" } }, { name: { $regex: "nobody", $options: "i" } }] },
      { projection: { passwordHash: 0 } })
    .toArray();
  assert.equal(searched.length, 1);
  assert.equal(searched[0].passwordHash, undefined);

  const r = await col.updateMany({ userId: owner, done: false }, { $set: { done: true } });
  assert.equal(r.modifiedCount, 1);
  const upserted = await db.collection("notifications").updateOne(
    { userId: owner, dedupeKey: "k1" },
    { $setOnInsert: { userId: owner, dedupeKey: "k1", title: "hi", readAt: null, createdAt: new Date() } },
    { upsert: true }
  );
  assert.equal(upserted.upsertedCount, 1);
  const again = await db.collection("notifications").updateOne(
    { userId: owner, dedupeKey: "k1" },
    { $setOnInsert: { userId: owner, dedupeKey: "k1", title: "changed", readAt: null, createdAt: new Date() } },
    { upsert: true }
  );
  assert.equal(again.upsertedCount, 0);
  assert.equal((await db.collection("notifications").findOne({ dedupeKey: "k1" })).title, "hi");

  const deleted = await col.deleteMany({ userId: { $in: [owner] } });
  assert.equal(deleted.deletedCount, 2);
});

test("duplicate user email is rejected like Mongo's unique index", async () => {
  const db = await getDb();
  await assert.rejects(
    db.collection("users").insertOne({ email: DEMO_USER.email, passwordHash: "x", createdAt: new Date() }),
    /duplicate key/
  );
});
