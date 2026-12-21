import { ObjectId } from "mongodb";
import { getDb } from "../../../../lib/db";
import { currentUser, jsonError } from "../../../../lib/auth";

function ownItem(id, userId) {
  if (!ObjectId.isValid(id)) return null;
  return { _id: new ObjectId(id), userId: new ObjectId(userId) };
}

export async function PATCH(req, { params }) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { id } = await params;
  const filter = ownItem(id, user.id);
  if (!filter) return jsonError("Item not found.", 404);
  const body = await req.json().catch(() => ({}));
  const set = {};
  if ("text" in body) {
    if (!String(body.text).trim()) return jsonError("Item text cannot be empty.");
    set.text = String(body.text).trim().slice(0, 500);
  }
  if ("done" in body) set.done = !!body.done;
  if ("dueDate" in body) set.dueDate = body.dueDate || null;
  const db = await getDb();
  const result = await db.collection("items").updateOne(filter, { $set: set });
  if (!result.matchedCount) return jsonError("Item not found.", 404);
  return Response.json({ ok: true });
}

export async function DELETE(req, { params }) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { id } = await params;
  const filter = ownItem(id, user.id);
  if (!filter) return jsonError("Item not found.", 404);
  const db = await getDb();
  const result = await db.collection("items").deleteOne(filter);
  if (!result.deletedCount) return jsonError("Item not found.", 404);
  return Response.json({ ok: true });
}
