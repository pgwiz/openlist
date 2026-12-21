import { getDb } from "../../../lib/db";
import { currentUser, jsonError } from "../../../lib/auth";

export async function GET() {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  if (user.role !== "admin") return jsonError("Admins only.", 403);
  const db = await getDb();
  const [users, lists, items, openItems] = await Promise.all([
    db.collection("users").countDocuments(),
    db.collection("lists").countDocuments(),
    db.collection("items").countDocuments(),
    db.collection("items").countDocuments({ done: false }),
  ]);
  const recent = await db.collection("users").find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).limit(20).toArray();
  return Response.json({
    stats: { users, lists, items, openItems },
    recentUsers: recent.map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role || "user", createdAt: u.createdAt })),
  });
}
