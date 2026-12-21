import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./db";

const COOKIE = "openlist_session";
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-change-me");

// The main admin claim: whoever signs in with this email is the main admin.
// Set MAIN_ADMIN_EMAIL in the environment; defaults to Peter's address.
export const MAIN_ADMIN_EMAIL = (process.env.MAIN_ADMIN_EMAIL || "gwpeterbrian@gmail.com").trim().toLowerCase();

export function roleForEmail(email, existingRole) {
  if (String(email || "").trim().toLowerCase() === MAIN_ADMIN_EMAIL) return "admin";
  return existingRole === "admin" ? "admin" : "user";
}

export async function createSession(user) {
  const token = await new SignJWT({ sub: String(user._id), email: user.email, role: user.role || "user" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function currentUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: new ObjectId(payload.sub) });
    if (!user || user.disabled) return null;
    // Claim main admin on every login/session check, in case the account
    // was created before the claim existed.
    const role = roleForEmail(user.email, user.role);
    if (role !== user.role) {
      await db.collection("users").updateOne({ _id: user._id }, { $set: { role } });
      user.role = role;
    }
    return publicUser(user);
  } catch {
    return null;
  }
}

export function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email,
    role: user.role || "user",
    disabled: !!user.disabled,
    isMainAdmin: String(user.email).toLowerCase() === MAIN_ADMIN_EMAIL,
  };
}

export function jsonError(message, status = 400) {
  return Response.json({ error: message }, { status });
}
