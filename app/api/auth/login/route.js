import bcrypt from "bcryptjs";
import { getDb } from "../../../../lib/db";
import { createSession, publicUser, roleForEmail, jsonError } from "../../../../lib/auth";

export async function POST(req) {
  const { email = "", password = "" } = await req.json().catch(() => ({}));
  const cleanEmail = String(email).trim().toLowerCase();
  if (!cleanEmail || !password) return jsonError("Email and password are required.");
  const db = await getDb();
  const user = await db.collection("users").findOne({ email: cleanEmail });
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
    return jsonError("Wrong email or password.", 401);
  }
  if (user.disabled) return jsonError("This account has been disabled. Contact the main admin.", 403);
  const role = roleForEmail(user.email, user.role);
  if (role !== user.role) {
    await db.collection("users").updateOne({ _id: user._id }, { $set: { role } });
    user.role = role;
  }
  await createSession(user, req);
  return Response.json({ user: publicUser(user) });
}
