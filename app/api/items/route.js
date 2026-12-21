import { ObjectId } from "mongodb";
import { getDb } from "../../../lib/db";
import { currentUser, jsonError } from "../../../lib/auth";

const shape = (i) => ({ id: String(i._id), listId: String(i.listId), text: i.text, done: !!i.done, dueDate: i.dueDate || null, createdAt: i.createdAt });

export async function GET(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const listId = new URL(req.url).searchParams.get("listId") || "";
  if (!ObjectId.isValid(listId)) return jsonError("List not found.", 404);
  const db = await getDb();
  const list = await db.collection("lists").findOne({ _id: new ObjectId(listId), userId: new ObjectId(user.id) });
  if (!list) return jsonError("List not found.", 404);
  const items = await db.collection("items").find({ listId: list._id, userId: new ObjectId(user.id) }).sort({ done: 1, createdAt: 1 }).toArray();
  return Response.json({ items: items.map(shape) });
}

export async function POST(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { listId = "", text = "", dueDate = null } = await req.json().catch(() => ({}));
  if (!ObjectId.isValid(listId)) return jsonError("List not found.", 404);
  if (!String(text).trim()) return jsonError("Write something first.");
  const db = await getDb();
  const list = await db.collection("lists").findOne({ _id: new ObjectId(listId), userId: new ObjectId(user.id) });
  if (!list) return jsonError("List not found.", 404);
  const item = { userId: new ObjectId(user.id), listId: list._id, text: String(text).trim().slice(0, 500), done: false, dueDate: dueDate || null, createdAt: new Date() };
  const { insertedId } = await db.collection("items").insertOne(item);
  item._id = insertedId;
  return Response.json({ item: shape(item) }, { status: 201 });
}

export async function DELETE(req) {
  // Clear completed items in one list.
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const listId = new URL(req.url).searchParams.get("listId") || "";
  if (!ObjectId.isValid(listId)) return jsonError("List not found.", 404);
  const db = await getDb();
  const result = await db.collection("items").deleteMany({ listId: new ObjectId(listId), userId: new ObjectId(user.id), done: true });
  return Response.json({ ok: true, deleted: result.deletedCount });
}
