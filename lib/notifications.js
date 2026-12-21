import { ObjectId } from "mongodb";

export const shapeNotification = (n) => ({
  id: String(n._id), type: n.type || "system", title: n.title, body: n.body || "",
  icon: n.icon || "bell", read: !!n.readAt, createdAt: n.createdAt,
});

export async function notify(db, userId, { type = "system", title, body = "", icon = "bell", dedupeKey = null }) {
  const doc = { userId: new ObjectId(userId), type, title, body, icon, dedupeKey, readAt: null, createdAt: new Date() };
  if (dedupeKey) {
    await db.collection("notifications").updateOne(
      { userId: doc.userId, dedupeKey }, { $setOnInsert: doc }, { upsert: true });
  } else {
    await db.collection("notifications").insertOne(doc);
  }
  return doc;
}

export async function audit(db, actor, action, detail = "") {
  await db.collection("auditLogs").insertOne({
    actorId: new ObjectId(actor.id), actorEmail: actor.email, action, detail, createdAt: new Date(),
  }).catch(() => {});
}
