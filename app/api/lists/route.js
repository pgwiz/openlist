import { ObjectId } from "mongodb";
import { getDb } from "../../../lib/db";
import { currentUser, jsonError } from "../../../lib/auth";

export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const db = await getDb();
  const lists = await db.collection("lists").find({ userId: new ObjectId(user.id) }).sort({ createdAt: 1 }).toArray();
  const withCounts = await Promise.all(lists.map(async (list) => ({
    id: String(list._id),
    name: list.name,
    openCount: await db.collection("items").countDocuments({ listId: list._id, userId: new ObjectId(user.id), done: false }),
    totalCount: await db.collection("items").countDocuments({ listId: list._id, userId: new ObjectId(user.id) }),
  })));
  return Response.json({ lists: withCounts });
}

export async function POST(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  const { name = "" } = await req.json().catch(() => ({}));
  if (!String(name).trim()) return jsonError("Give the list a name.");
  const db = await getDb();
  const list = { userId: new ObjectId(user.id), name: String(name).trim().slice(0, 80), createdAt: new Date() };
  const { insertedId } = await db.collection("lists").insertOne(list);
  return Response.json({ list: { id: String(insertedId), name: list.name, openCount: 0, totalCount: 0 } }, { status: 201 });
}
