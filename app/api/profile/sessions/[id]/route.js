import { ObjectId } from "mongodb";
import { getDb } from "../../../../../lib/db";
import { currentAuth, jsonError } from "../../../../../lib/auth";

// Revoke one signed-in device. Only your own sessions, never the current
// one (use Log out for that), and unknown ids look the same as others'.
export async function DELETE(_req, { params }) {
  const auth = await currentAuth();
  if (!auth) return jsonError("Not signed in.", 401);
  const { id } = await params;
  if (!ObjectId.isValid(id)) return jsonError("Session not found.", 404);
  if (id === auth.sessionId) return jsonError("That is this device — use Log out instead.");
  const db = await getDb();
  const result = await db.collection("sessions").updateOne(
    { _id: new ObjectId(id), userId: auth.userDoc._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  if (!result.matchedCount) return jsonError("Session not found.", 404);
  return Response.json({ ok: true });
}
