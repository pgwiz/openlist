import { ObjectId } from "mongodb";
import { getDb } from "../../../lib/db";
import { currentUser, jsonError, MAIN_ADMIN_EMAIL } from "../../../lib/auth";
import { audit, notify } from "../../../lib/notifications";

const isLoadtest = (email) => /^loadtest-.*@openlist\.test$/i.test(email || "");

export async function GET(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  if (user.role !== "admin") return jsonError("Admins only.", 403);
  const db = await getDb();
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  const userFilter = q ? { $or: [{ email: { $regex: q, $options: "i" } }, { name: { $regex: q, $options: "i" } }] } : {};
  const [users, lists, items, openItems, admins, disabled, notifications, recent, auditRows] = await Promise.all([
    db.collection("users").countDocuments(),
    db.collection("lists").countDocuments(),
    db.collection("items").countDocuments(),
    db.collection("items").countDocuments({ done: false }),
    db.collection("users").countDocuments({ role: "admin" }),
    db.collection("users").countDocuments({ disabled: true }),
    db.collection("notifications").countDocuments(),
    db.collection("users").find(userFilter, { projection: { passwordHash: 0 } }).sort({ createdAt: -1 }).limit(100).toArray(),
    db.collection("auditLogs").find({}).sort({ createdAt: -1 }).limit(30).toArray(),
  ]);
  const shaped = await Promise.all(recent.map(async (u) => ({
    id: String(u._id), name: u.name, email: u.email, role: u.role || "user",
    disabled: !!u.disabled, isMainAdmin: String(u.email).toLowerCase() === MAIN_ADMIN_EMAIL,
    isLoadtest: isLoadtest(u.email), createdAt: u.createdAt,
    lists: await db.collection("lists").countDocuments({ userId: u._id }),
    items: await db.collection("items").countDocuments({ userId: u._id }),
  })));
  return Response.json({
    canOperate: !!user.isMainAdmin,
    stats: { users, lists, items, openItems, admins, disabled, notifications,
      loadtestUsers: shaped.filter((u) => u.isLoadtest).length },
    users: shaped,
    audit: auditRows.map((a) => ({ id: String(a._id), actorEmail: a.actorEmail, action: a.action, detail: a.detail, createdAt: a.createdAt })),
  });
}

export async function POST(req) {
  const user = await currentUser();
  if (!user) return jsonError("Not signed in.", 401);
  if (!user.isMainAdmin) return jsonError("Only the main admin can run super admin operations.", 403);
  const body = await req.json().catch(() => ({}));
  const db = await getDb();

  if (body.action === "broadcast") {
    const title = String(body.title || "").trim().slice(0, 120);
    const text = String(body.body || "").trim().slice(0, 500);
    if (!title) return jsonError("Give the announcement a title.");
    let targets;
    if (body.audience === "admins") targets = await db.collection("users").find({ role: "admin" }).toArray();
    else if (body.audience === "user" && ObjectId.isValid(body.userId || ""))
      targets = await db.collection("users").find({ _id: new ObjectId(body.userId) }).toArray();
    else targets = await db.collection("users").find({ disabled: { $ne: true } }).toArray();
    for (const t of targets) await notify(db, t._id, { type: "announcement", icon: "bell", title, body: text });
    await audit(db, user, "broadcast", `${title} → ${targets.length} user(s)`);
    return Response.json({ ok: true, sent: targets.length });
  }

  if (body.action === "cleanup-loadtest") {
    const victims = (await db.collection("users").find({}).toArray()).filter((u) => isLoadtest(u.email));
    const ids = victims.map((u) => u._id);
    if (ids.length) {
      await Promise.all([
        db.collection("items").deleteMany({ userId: { $in: ids } }),
        db.collection("lists").deleteMany({ userId: { $in: ids } }),
        db.collection("notifications").deleteMany({ userId: { $in: ids } }),
      ]);
      await db.collection("users").deleteMany({ _id: { $in: ids } });
    }
    await audit(db, user, "cleanup-loadtest", `${ids.length} load-test account(s) removed`);
    return Response.json({ ok: true, deleted: ids.length });
  }

  return jsonError("Unknown operation.");
}
