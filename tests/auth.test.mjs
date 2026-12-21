import test from "node:test";
import assert from "node:assert/strict";

// Mirror of lib/auth.js role claim, kept dependency-free for CI.
const MAIN = "gwpeterbrian@gmail.com";
const roleForEmail = (email, existing) =>
  String(email || "").trim().toLowerCase() === MAIN ? "admin" : existing === "admin" ? "admin" : "user";

test("main admin email claims admin", () => {
  assert.equal(roleForEmail("gwpeterbrian@gmail.com"), "admin");
  assert.equal(roleForEmail("  GwPeterBrian@Gmail.com "), "admin");
});
test("other users stay users", () => {
  assert.equal(roleForEmail("someone@example.com"), "user");
  assert.equal(roleForEmail("gwpetebrian@gmail.com"), "user"); // typo address is not the claim
});
