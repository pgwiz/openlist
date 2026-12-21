import { getDb } from "../../../lib/db";
import { currentAuth, listSessions, publicUser, jsonError } from "../../../lib/auth";
import { validateProfileName } from "../../../lib/profile";
import { notify } from "../../../lib/notifications";

// Profile tab data: who you are, and every device signed in as you.
export async function GET() {
  const auth = await currentAuth();
  if (!auth) return jsonError("Not signed in.", 401);
  const sessions = await listSessions(auth.user.id, auth.sessionId);
  if (auth.legacy) {
    // Cookie from before server-side sessions existed. It still works, and
    // "Sign out other devices" (which rotates the session) retires it.
    sessions.unshift({
      id: "legacy", device: "This device", ip: "",
      createdAt: null, lastSeenAt: new Date(), expiresAt: null, current: true, legacy: true,
    });
  }
  return Response.json({ user: auth.user, sessions });
}

export async function PATCH(req) {
  const auth = await currentAuth();
  if (!auth) return jsonError("Not signed in.", 401);
  const body = await req.json().catch(() => ({}));
  const { name, error } = validateProfileName(body.name);
  if (error) return jsonError(error);
  const db = await getDb();
  await db.collection("users").updateOne(
    { _id: auth.userDoc._id },
    { $set: { name, updatedAt: new Date() } }
  );
  auth.userDoc.name = name;
  await notify(db, auth.userDoc._id, {
    type: "profile", icon: "users",
    title: "Profile updated", body: `Your display name is now “${name}”.`,
  }).catch(() => {});
  return Response.json({ user: publicUser(auth.userDoc) });
}
