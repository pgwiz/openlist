import bcrypt from "bcryptjs";
import { getDb } from "../../../../lib/db";
import { createSession, publicUser, roleForEmail, jsonError, MAIN_ADMIN_EMAIL } from "../../../../lib/auth";
import { notify } from "../../../../lib/notifications";

export async function POST(req) {
  const { name = "", email = "", password = "" } = await req.json().catch(() => ({}));
  const cleanEmail = String(email).trim().toLowerCase();
  if (!cleanEmail || !password) return jsonError("Email and password are required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return jsonError("Enter a valid email address.");
  if (String(password).length < 8) return jsonError("Password must be at least 8 characters.");
  const db = await getDb();
  const existing = await db.collection("users").findOne({ email: cleanEmail });
  if (existing) return jsonError("An account with this email already exists. Try logging in.", 409);
  const user = {
    name: String(name).trim() || cleanEmail.split("@")[0],
    email: cleanEmail,
    passwordHash: await bcrypt.hash(String(password), 12),
    role: roleForEmail(cleanEmail),
    createdAt: new Date(),
  };
  const { insertedId } = await db.collection("users").insertOne(user);
  user._id = insertedId;
  // A friendly first list so nobody lands on a blank page.
  const list = { userId: insertedId, name: "My first list", createdAt: new Date() };
  const { insertedId: listId } = await db.collection("lists").insertOne(list);
  await db.collection("items").insertMany([
    { userId: insertedId, listId, text: "Add your first task above", done: false, dueDate: null, createdAt: new Date() },
    { userId: insertedId, listId, text: "Tick this one off to see it move down", done: false, dueDate: null, createdAt: new Date() },
  ]);
  await notify(db, insertedId, { type: "welcome", icon: "checklist", dedupeKey: "welcome-v1",
    title: "Welcome to Openlist", body: "Your first list is ready. Notifications will live in their own tab." });
  const mainAdmin = await db.collection("users").findOne({ email: MAIN_ADMIN_EMAIL });
  if (mainAdmin && String(mainAdmin._id) !== String(insertedId))
    await notify(db, mainAdmin._id, { type: "signup", icon: "users", title: "New user joined", body: cleanEmail });
  await createSession(user, req);
  return Response.json({ user: publicUser(user) }, { status: 201 });
}
