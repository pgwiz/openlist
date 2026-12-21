// Pure profile helpers, kept dependency-free so they can be unit tested
// without a database or a Next server.

export function validateProfileName(value) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Enter your name." };
  if (name.length > 80) return { error: "Name must be 80 characters or fewer." };
  return { name };
}

export function validatePasswordChange({ currentPassword = "", newPassword = "", confirmPassword = "" } = {}) {
  if (!currentPassword) return { error: "Enter your current password." };
  if (String(newPassword).length < 8) return { error: "New password must be at least 8 characters." };
  if (newPassword === currentPassword) return { error: "New password must be different from your current password." };
  if (confirmPassword !== newPassword) return { error: "New passwords do not match." };
  return { ok: true };
}

// A friendly label for a session row, e.g. "Chrome on Android".
export function deviceLabel(userAgent = "") {
  const ua = String(userAgent || "");
  if (!ua) return "Unknown device";
  const os =
    /iPhone/i.test(ua) ? "iPhone" :
    /iPad/i.test(ua) ? "iPad" :
    /Android/i.test(ua) ? "Android" :
    /Windows/i.test(ua) ? "Windows" :
    /Macintosh|Mac OS X/i.test(ua) ? "Mac" :
    /Linux/i.test(ua) ? "Linux" : "";
  const browser =
    /Edg\//i.test(ua) ? "Edge" :
    /OPR\/|Opera/i.test(ua) ? "Opera" :
    /Firefox\//i.test(ua) ? "Firefox" :
    /Chrome\/|CriOS/i.test(ua) ? "Chrome" :
    /Safari\//i.test(ua) ? "Safari" : "";
  if (browser && os) return `${browser} on ${os}`;
  return browser || os || "Unknown device";
}
