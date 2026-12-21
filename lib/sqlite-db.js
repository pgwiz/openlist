// SQLite fallback store, used only when MONGODB_URI is not set.
//
// It deliberately speaks the small slice of the MongoDB driver API the app
// already uses (collection/find/findOne/insertOne/updateOne/...), so no
// route code changes between backends. Documents are stored as JSON in one
// table; ObjectIds and Dates round-trip through tagged values so callers
// keep getting the same types back.
//
// This is for local development and small self-hosted installs. On
// serverless hosts the filesystem is ephemeral, so production should set
// MONGODB_URI (see README).
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";

export const DEMO_USER = {
  name: "Demo User",
  email: "demo@openlist.local",
  password: "openlist-demo",
};

const encode = (value) => {
  if (value instanceof ObjectId) return { $oid: String(value) };
  if (value instanceof Date) return { $date: value.toISOString() };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  }
  return value;
};

const decode = (value) => {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    if (keys.length === 1 && keys[0] === "$oid") return new ObjectId(value.$oid);
    if (keys.length === 1 && keys[0] === "$date") return new Date(value.$date);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v)]));
  }
  return value;
};

const same = (a, b) => {
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return a === b;
};

const compare = (a, b) => {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === null || x === undefined) return -1;
  if (y === null || y === undefined) return 1;
  return x < y ? -1 : 1;
};

function matches(doc, filter = {}) {
  for (const [key, condition] of Object.entries(filter)) {
    if (key === "$or") {
      if (!condition.some((sub) => matches(doc, sub))) return false;
      continue;
    }
    const value = doc[key];
    if (condition && typeof condition === "object" && !(condition instanceof ObjectId) && !(condition instanceof Date)
        && Object.keys(condition).some((k) => k.startsWith("$"))) {
      for (const [op, operand] of Object.entries(condition)) {
        if (op === "$options") continue;
        if (op === "$ne" && same(value ?? null, operand)) return false;
        if (op === "$gt" && !(compare(value, operand) > 0)) return false;
        if (op === "$gte" && !(compare(value, operand) >= 0)) return false;
        if (op === "$lt" && !(compare(value, operand) < 0)) return false;
        if (op === "$lte" && !(compare(value, operand) <= 0)) return false;
        if (op === "$in" && !operand.some((o) => same(value, o))) return false;
        if (op === "$regex") {
          const flags = String(condition.$options || "").replace(/[^imsuyg]/g, "");
          let re;
          try { re = new RegExp(operand, flags); } catch { return false; }
          if (!re.test(String(value ?? ""))) return false;
        }
      }
    } else if (!same(value ?? null, condition ?? null)) {
      return false;
    }
  }
  return true;
}

class SqliteCollection {
  constructor(store, name) {
    this.store = store;
    this.name = name;
  }

  rows() {
    return this.store.db
      .prepare("SELECT id, doc FROM docs WHERE collection = ? ORDER BY rowid")
      .all(this.name)
      .map((r) => decode(JSON.parse(r.doc)));
  }

  save(doc) {
    this.store.db
      .prepare("INSERT INTO docs (collection, id, doc) VALUES (?, ?, ?) "
        + "ON CONFLICT(collection, id) DO UPDATE SET doc = excluded.doc")
      .run(this.name, String(doc._id), JSON.stringify(encode(doc)));
  }

  remove(id) {
    return this.store.db
      .prepare("DELETE FROM docs WHERE collection = ? AND id = ?")
      .run(this.name, String(id)).changes;
  }

  async createIndex() { return "ok"; }

  async findOne(filter = {}) {
    return this.rows().find((d) => matches(d, filter)) || null;
  }

  find(filter = {}, options = {}) {
    let rows = this.rows().filter((d) => matches(d, filter));
    const projection = options.projection || {};
    const cursor = {
      sort(spec = {}) {
        const keys = Object.entries(spec);
        rows = [...rows].sort((a, b) => {
          for (const [key, dir] of keys) {
            const c = compare(a[key], b[key]);
            if (c) return dir < 0 ? -c : c;
          }
          return 0;
        });
        return cursor;
      },
      limit(n) {
        rows = rows.slice(0, n);
        return cursor;
      },
      async toArray() {
        return rows.map((doc) => {
          const out = { ...doc };
          for (const [key, keep] of Object.entries(projection)) {
            if (!keep) delete out[key];
          }
          return out;
        });
      },
    };
    return cursor;
  }

  async insertOne(doc) {
    const stored = { ...doc, _id: doc._id || new ObjectId() };
    // Mirror Mongo's unique indexes the app relies on.
    if (this.name === "users" && this.rows().some((u) => u.email === stored.email)) {
      const err = new Error("E11000 duplicate key: users.email");
      err.code = 11000;
      throw err;
    }
    this.save(stored);
    return { insertedId: stored._id, acknowledged: true };
  }

  async insertMany(docs) {
    const insertedIds = {};
    for (const [i, doc] of docs.entries()) {
      insertedIds[i] = (await this.insertOne(doc)).insertedId;
    }
    return { insertedIds, insertedCount: docs.length, acknowledged: true };
  }

  async updateOne(filter, update, options = {}) {
    const existing = this.rows().find((d) => matches(d, filter));
    if (!existing) {
      if (!options.upsert) return { matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
      const inserted = { ...(update.$setOnInsert || {}), ...(update.$set || {}) };
      for (const [k, v] of Object.entries(filter)) {
        if (!k.startsWith("$") && inserted[k] === undefined
            && !(v && typeof v === "object" && !(v instanceof ObjectId) && !(v instanceof Date))) {
          inserted[k] = v;
        }
      }
      const { insertedId } = await this.insertOne(inserted);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: insertedId };
    }
    const updated = { ...existing, ...(update.$set || {}) };
    this.save(updated);
    return { matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
  }

  async updateMany(filter, update) {
    const rows = this.rows().filter((d) => matches(d, filter));
    for (const doc of rows) this.save({ ...doc, ...(update.$set || {}) });
    return { matchedCount: rows.length, modifiedCount: rows.length };
  }

  async deleteOne(filter) {
    const existing = this.rows().find((d) => matches(d, filter));
    return { deletedCount: existing ? Number(this.remove(existing._id)) : 0 };
  }

  async deleteMany(filter = {}) {
    const rows = this.rows().filter((d) => matches(d, filter));
    let deletedCount = 0;
    for (const doc of rows) deletedCount += Number(this.remove(doc._id));
    return { deletedCount };
  }

  async countDocuments(filter = {}) {
    return this.rows().filter((d) => matches(d, filter)).length;
  }
}

async function seedDemoUser(db) {
  const users = db.collection("users");
  if (await users.findOne({ email: DEMO_USER.email })) return;
  const now = new Date();
  const { insertedId } = await users.insertOne({
    name: DEMO_USER.name,
    email: DEMO_USER.email,
    passwordHash: await bcrypt.hash(DEMO_USER.password, 12),
    role: "user",
    createdAt: now,
  });
  const { insertedId: listId } = await db.collection("lists").insertOne({
    userId: insertedId, name: "Demo list", createdAt: now,
  });
  await db.collection("items").insertMany([
    { userId: insertedId, listId, text: "Try ticking this off", done: false, dueDate: null, createdAt: now },
    { userId: insertedId, listId, text: "This one is already done", done: true, dueDate: null, createdAt: now },
    { userId: insertedId, listId, text: "Add your own task above", done: false, dueDate: null, createdAt: now },
  ]);
  await db.collection("notifications").insertOne({
    userId: insertedId, type: "welcome", icon: "checklist", dedupeKey: "welcome-v1",
    title: "Welcome to Openlist",
    body: "You are signed in as the demo user on the local SQLite database.",
    readAt: null, createdAt: now,
  });
}

export async function openSqliteDb() {
  const path = process.env.SQLITE_PATH || resolve(process.cwd(), "data", "openlist.sqlite");
  let sqlite;
  try {
    mkdirSync(dirname(path), { recursive: true });
    sqlite = new DatabaseSync(path);
  } catch {
    // Read-only working directory (e.g. serverless): fall back to /tmp so
    // the app still runs, knowing data there is ephemeral.
    sqlite = new DatabaseSync("/tmp/openlist.sqlite");
  }
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS docs (
      collection TEXT NOT NULL,
      id TEXT NOT NULL,
      doc TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS docs_collection ON docs(collection);
  `);
  const store = { db: sqlite };
  const db = {
    backend: "sqlite",
    collection: (name) => new SqliteCollection(store, name),
    command: async () => ({ ok: 1 }),
  };
  await seedDemoUser(db);
  return db;
}
