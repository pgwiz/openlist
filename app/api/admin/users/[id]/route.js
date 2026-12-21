import { ObjectId } from "mongodb";
import { getDb } from "../../../../../lib/db";
import { currentUser, jsonError, MAIN_ADMIN_EMAIL } from "../../../../../lib/auth";
import { audit, notify } from "../../../../../lib/notifications";

async function guard(id) {
  const user = await currentUser();
  if (!user) return { error: jsonError("Not signed in.", 401) };
  if (!user.isMainAdmin) return { error: jsonError("Only the main admin can run super admin operations.", 403) };
  if (!ObjectId.isValid(id)) return { error: jsonError("User not found.", 404) };
  const db = await getDb();
  const target = await db.collection("users").findOne({ _id: new ObjectId(id) });
  if (!target) return { error: jsonError("User not found.", 404) };
  if (String(target.email).toLowerCase() === MAIN_ADMIN_EMAIL)
    return { error: jsonError("The main admin account cannot be changed here.", 403) };
  return { user, db, target };
}

export async function PATCH(req, { params }) {
  const { id } = await params;
  const g = await guard(id);
  if (g.error) return g.error;
  const body = await req.json().catch(() => ({}));
  const set = {};
  if (body.role === "admin" || body.role === "user") set.role = body.role;
  if (typeof body.disabled === "boolean") set.disabled = body.disabled;
  if (!Object.keys(set).length) return jsonError("Nothing to change.");
  await g.db.collection("users").updateOne({ _id: g.target._id }, { $set: set });
  const what = set.role ? `role → ${set.role}` : set.disabled ? "account disabled" : "account enabled";
  await audit(g.db, g.user, "user-update", `${g.target.email}: ${what}`);
  await notify(g.db, g.target._id, {
    type: "account", icon: "shield", title: "Your account was updated",
    body: set.role ? `You are now ${set.role === "admin" ? "an admin" : "a regular user"}.`
      : set.disabled ? "Your account has been disabled by the main admin." : "Your account has been enabled again.",
  });
  return Response.json({ ok: true });
}

export async function DELETE(req, { params }) {
  const { id } = await params;
  const g = await guard(id);
  if (g.error) return g.error;
  await Promise.all([
    g.db.collection("items").deleteMany({ userId: g.target._id }),
    g.db.collection("lists").deleteMany({ userId: g.target._id }),
    g.db.collection("notifications").deleteMany({ userId: g.target._id }),
  ]);
  await g.db.collection("users").deleteOne({ _id: g.target._id });
  await audit(g.db, g.user, "user-delete", g.target.email);
  return Response.json({ ok: true });
}
