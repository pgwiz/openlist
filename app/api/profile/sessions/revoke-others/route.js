import { currentAuth, rotateSession, jsonError } from "../../../../../lib/auth";

// Sign out every other device. Rotating the session version also retires
// legacy cookies that have no server-side session record.
export async function POST(req) {
  const auth = await currentAuth();
  if (!auth) return jsonError("Not signed in.", 401);
  await rotateSession(auth.userDoc, req);
  return Response.json({ ok: true });
}
