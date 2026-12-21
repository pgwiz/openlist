import { ObjectId } from "mongodb";
import { getDb } from "../../../lib/db";
import { currentUser, jsonError } from "../../../lib/auth";
import { notify, shapeNotification } from "../../../lib/notifications";

async function seedDerived(db, user) {
  const uid = new ObjectId(user.id);
  await notify(db, uid, {
    type: "welcome", icon: "checklist", dedupeKey: "welcome-v1",
    title: "Notifications live here now",
    body: "Due items, account changes and announcements from the Openlist team will appear in this tab — never on top of your workspace.",
  });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const soon = new Date(today); soon.setDate(soon.getDate() + 2);
  const due = await db.collection("items").find({
    userId: uid, done: false, dueDate: { $ne: null, $lte: soon.toISOString().slice(0, 10) },
  }).limit(50).toArray();
  for (const item of due) {
    const overdue = item.dueDate < today.toISOString().slice(0, 10);
    await notify(db, uid, {
      type: overdue ? "overdue" : "due", icon: "checklist",
      dedupeKey: `due:${item._id}:${item.dueDate}`,
      title: overdue ? "Item overdue" : "Item due soon",
      body: `“${item.text}” was due ${item.dueDate}.`,
    });
  }
}

export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const db = await getDb();
  await seedDerived(db, user);
  const rows = await db.collection("notifications")
    .find({ userId: new ObjectId(user.id) }).sort({ createdAt: -1 }).limit(100).toArray();
  const notifications = rows.map(shapeNotification);
  return Response.json({ notifications, unread: notifications.filter((n) => !n.read).length });
}

export async function PATCH(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { id = null, all = false } = await req.json().catch(() => ({}));
  const db = await getDb();
  const filter = { userId: new ObjectId(user.id), readAt: null };
  if (!all) {
    if (!ObjectId.isValid(id)) return jsonError("Notification not found.", 404);
    filter._id = new ObjectId(id);
  }
  const r = await db.collection("notifications").updateMany(filter, { $set: { readAt: new Date() } });
  return Response.json({ ok: true, updated: r.modifiedCount });
}

export async function DELETE(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const id = new URL(req.url).searchParams.get("id") || "";
  const db = await getDb();
  if (id === "read") {
    const r = await db.collection("notifications").deleteMany({ userId: new ObjectId(user.id), readAt: { $ne: null } });
    return Response.json({ ok: true, deleted: r.deletedCount });
  }
  if (!ObjectId.isValid(id)) return jsonError("Notification not found.", 404);
  const r = await db.collection("notifications").deleteOne({ _id: new ObjectId(id), userId: new ObjectId(user.id) });
  return Response.json({ ok: true, deleted: r.deletedCount });
}
