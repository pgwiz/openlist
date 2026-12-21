import test from "node:test";
import assert from "node:assert/strict";
import { shapeNotification } from "../lib/notifications.js";

test("notification shape hides internals and derives read state", () => {
  const n = shapeNotification({ _id: "abc", type: "due", title: "Item due soon", body: "x", icon: "checklist", readAt: null, createdAt: new Date(0), dedupeKey: "secret" });
  assert.equal(n.id, "abc");
  assert.equal(n.read, false);
  assert.equal("dedupeKey" in n, false);
  assert.equal(shapeNotification({ _id: "d", title: "t", readAt: new Date() }).read, true);
});
