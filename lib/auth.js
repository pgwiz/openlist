import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { deviceLabel } from "./profile";

const COOKIE = "openlist_session";
const SESSION_DAYS = 30;
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-change-me");

// The main admin claim: whoever signs in with this email is the main admin.
// Set MAIN_ADMIN_EMAIL in the environment; defaults to Peter's address.
export const MAIN_ADMIN_EMAIL = (process.env.MAIN_ADMIN_EMAIL || "gwpeterbrian@gmail.com").trim().toLowerCase();

export function roleForEmail(email, existingRole) {
  if (String(email || "").trim().toLowerCase() === MAIN_ADMIN_EMAIL) return "admin";
  return existingRole === "admin" ? "admin" : "user";
}

function requestMeta(req) {
  const headers = req?.headers;
  const forwarded = headers?.get?.("x-forwarded-for") || "";
  return {
    userAgent: String(headers?.get?.("user-agent") || "").slice(0, 300),
    ip: String(forwarded.split(",")[0] || headers?.get?.("x-real-ip") || "").trim().slice(0, 64),
  };
}

// Every sign-in gets a server-side session record, so the Profile tab can
// list devices and revoke them. The cookie carries the session id (jti)
// plus the user's sessionVersion: bumping the version kills every older
// cookie at once, including pre-sessions legacy cookies.
export async function createSession(user, req) {
  const db = await getDb();
  const now = new Date();
  const session = {
    _id: new ObjectId(),
    userId: user._id,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000),
    revokedAt: null,
    ...requestMeta(req),
  };
  await db.collection("sessions").insertOne(session);
  const token = await new SignJWT({
    sub: String(user._id),
    email: user.email,
    role: user.role || "user",
    sv: user.sessionVersion || 0,
    jti: String(session._id),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
  });
  return String(session._id);
}

// Sign out everywhere else: bump sessionVersion (kills legacy cookies too),
// revoke every recorded session, then hand this device a fresh one.
export async function rotateSession(user, req) {
  const db = await getDb();
  const sessionVersion = (user.sessionVersion || 0) + 1;
  await db.collection("users").updateOne({ _id: user._id }, { $set: { sessionVersion } });
  await db.collection("sessions").updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
  user.sessionVersion = sessionVersion;
  return createSession(user, req);
}

async function sessionPayload() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload;
  } catch {
    return null;
  }
}

export async function clearSession() {
  const payload = await sessionPayload();
  if (payload?.jti && ObjectId.isValid(payload.jti)) {
    const db = await getDb();
    await db.collection("sessions").updateOne(
      { _id: new ObjectId(payload.jti) },
      { $set: { revokedAt: new Date() } }
    ).catch(() => {});
  }
  const jar = await cookies();
  jar.delete(COOKIE);
}

// Full auth context: the public user plus which session this request is on.
export async function currentAuth() {
  const payload = await sessionPayload();
  if (!payload?.sub || !ObjectId.isValid(payload.sub)) return null;
  try {
    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: new ObjectId(payload.sub) });
    if (!user || user.disabled) return null;
    if ((payload.sv || 0) !== (user.sessionVersion || 0)) return null;
    let sessionId = null;
    if (payload.jti && ObjectId.isValid(payload.jti)) {
      const session = await db.collection("sessions").findOne({ _id: new ObjectId(payload.jti), userId: user._id });
      if (!session || session.revokedAt || new Date(session.expiresAt) <= new Date()) return null;
      sessionId = String(session._id);
      if (Date.now() - new Date(session.lastSeenAt).getTime() > 5 * 60 * 1000) {
        await db.collection("sessions").updateOne(
          { _id: session._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
      }
    }
    // Claim main admin on every login/session check, in case the account
    // was created before the claim existed.
    const role = roleForEmail(user.email, user.role);
    if (role !== user.role) {
      await db.collection("users").updateOne({ _id: user._id }, { $set: { role } });
      user.role = role;
    }
    return { user: publicUser(user), userDoc: user, sessionId, legacy: !sessionId };
  } catch {
    return null;
  }
}

export async function currentUser() {
  const auth = await currentAuth();
  return auth ? auth.user : null;
}

export async function listSessions(userId, currentSessionId) {
  const db = await getDb();
  const rows = await db.collection("sessions")
    .find({ userId: new ObjectId(userId), revokedAt: null, expiresAt: { $gt: new Date() } })
    .sort({ lastSeenAt: -1 })
    .limit(50)
    .toArray();
  return rows.map((s) => ({
    id: String(s._id),
    device: deviceLabel(s.userAgent),
    ip: s.ip || "",
    createdAt: s.createdAt,
    lastSeenAt: s.lastSeenAt,
    expiresAt: s.expiresAt,
    current: String(s._id) === currentSessionId,
  }));
}

export function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email,
    role: user.role || "user",
    disabled: !!user.disabled,
    isMainAdmin: String(user.email).toLowerCase() === MAIN_ADMIN_EMAIL,
    createdAt: user.createdAt || null,
  };
}

export function jsonError(message, status = 400) {
  return Response.json({ error: message }, { status });
}
