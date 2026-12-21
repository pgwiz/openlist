import test from "node:test";
import assert from "node:assert/strict";
import { validateProfileName, validatePasswordChange, deviceLabel } from "../lib/profile.js";

test("profile name is trimmed and required", () => {
  assert.deepEqual(validateProfileName("  Peter   Brian "), { name: "Peter Brian" });
  assert.ok(validateProfileName("").error);
  assert.ok(validateProfileName("   ").error);
  assert.ok(validateProfileName("x".repeat(81)).error);
});

test("password change rules", () => {
  const good = { currentPassword: "old-password", newPassword: "new-password", confirmPassword: "new-password" };
  assert.deepEqual(validatePasswordChange(good), { ok: true });
  assert.ok(validatePasswordChange({ ...good, currentPassword: "" }).error);
  assert.ok(validatePasswordChange({ ...good, newPassword: "short", confirmPassword: "short" }).error);
  assert.ok(validatePasswordChange({ ...good, newPassword: good.currentPassword, confirmPassword: good.currentPassword }).error);
  assert.ok(validatePasswordChange({ ...good, confirmPassword: "different-password" }).error);
});

test("session device labels", () => {
  assert.equal(deviceLabel("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36"), "Chrome on Android");
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1"), "Safari on iPhone");
  assert.equal(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36 Edg/126.0"), "Edge on Windows");
  assert.equal(deviceLabel(""), "Unknown device");
});
