import { ObjectId } from "mongodb";
import { getDb } from "../../../../lib/db";
import { currentUser, jsonError } from "../../../../lib/auth";

function ownList(id, userId) {
  if (!ObjectId.isValid(id)) return null;
  return { _id: new ObjectId(id), userId: new ObjectId(userId) };
}

export async function PATCH(req, { params }) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { id } = await params;
  const filter = ownList(id, user.id);
  if (!filter) return jsonError("List not found.", 404);
  const { name = "" } = await req.json().catch(() => ({}));
  if (!String(name).trim()) return jsonError("Give the list a name.");
  const db = await getDb();
  const result = await db.collection("lists").updateOne(filter, { $set: { name: String(name).trim().slice(0, 80) } });
  if (!result.matchedCount) return jsonError("List not found.", 404);
  return Response.json({ ok: true });
}

export async function DELETE(req, { params }) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { id } = await params;
  const filter = ownList(id, user.id);
  if (!filter) return jsonError("List not found.", 404);
  const db = await getDb();
  const result = await db.collection("lists").deleteOne(filter);
  if (!result.deletedCount) return jsonError("List not found.", 404);
  await db.collection("items").deleteMany({ listId: filter._id, userId: filter.userId });
  return Response.json({ ok: true });
}
