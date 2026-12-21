import bcrypt from "bcryptjs";
import { getDb } from "../../../../lib/db";
import { currentAuth, rotateSession, jsonError } from "../../../../lib/auth";
import { validatePasswordChange } from "../../../../lib/profile";
import { notify } from "../../../../lib/notifications";

// Change password. Every other device is signed out; this one gets a
// fresh session so you are not kicked out of the tab you are standing in.
export async function POST(req) {
  const auth = await currentAuth();
  if (!auth) return jsonError("Not signed in.", 401);
  const body = await req.json().catch(() => ({}));
  const { error } = validatePasswordChange(body);
  if (error) return jsonError(error);
  const user = auth.userDoc;
  if (!(await bcrypt.compare(String(body.currentPassword), user.passwordHash))) {
    return jsonError("Current password is wrong.", 401);
  }
  const db = await getDb();
  user.passwordHash = await bcrypt.hash(String(body.newPassword), 12);
  await db.collection("users").updateOne(
    { _id: user._id },
    { $set: { passwordHash: user.passwordHash, passwordChangedAt: new Date() } }
  );
  await rotateSession(user, req);
  await notify(db, user._id, {
    type: "security", icon: "shield",
    title: "Password changed",
    body: "Your password was changed and other devices were signed out.",
  }).catch(() => {});
  return Response.json({ ok: true });
}
