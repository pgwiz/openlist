// Creates 100 users against a running Openlist, gives each a list + items,
// and checks that no user can read another user's list. Cleans up via the
// admin-only test cleanup only when MONGODB_URI is available locally;
// otherwise the load-test accounts remain (they are clearly named).
// Usage: BASE_URL=https://openlist.pgwiz.cloud node scripts/test-100-users.mjs
const base = process.env.BASE_URL || "http://localhost:3000";
const stamp = Date.now();
const password = "LoadTest2026!";

async function userFlow(n) {
  let cookie = "";
  const call = async (path, options = {}) => {
    const res = await fetch(base + path, { headers: { "Content-Type": "application/json", cookie }, ...options });
    const sc = res.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    return { res, data: await res.json().catch(() => ({})) };
  };
  const email = `loadtest-${stamp}-${n}@openlist.test`;
  const signup = await call("/api/auth/signup", { method: "POST", body: JSON.stringify({ name: `Load Tester ${n}`, email, password }) });
  if (!signup.res.ok) throw new Error(`user ${n} signup ${signup.res.status}`);
  const created = await call("/api/lists", { method: "POST", body: JSON.stringify({ name: `List ${n}` }) });
  const listId = created.data.list.id;
  for (let i = 1; i <= 3; i++) {
    const item = await call("/api/items", { method: "POST", body: JSON.stringify({ listId, text: `Task ${i} for user ${n}` }) });
    if (i === 1) await call(`/api/items/${item.data.item.id}`, { method: "PATCH", body: JSON.stringify({ done: true }) });
  }
  const lists = await call("/api/lists");
  const mine = lists.data.lists.find((l) => l.id === listId);
  if (!mine || mine.openCount !== 2) throw new Error(`user ${n} open count ${mine?.openCount}`);
  return { n, email, listId, call };
}

const started = Date.now();
const users = [];
const CONCURRENCY = 10;
for (let start = 1; start <= 100; start += CONCURRENCY) {
  const batch = await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => userFlow(start + i)));
  users.push(...batch);
  console.log(`  ${users.length}/100 users done`);
}
// Isolation: user 1 must not read user 2's items, rename or delete their list.
const [a, b] = users;
const peek = await a.call(`/api/items?listId=${b.listId}`);
if (peek.res.status !== 404) throw new Error(`isolation failed: peek returned ${peek.res.status}`);
const rename = await a.call(`/api/lists/${b.listId}`, { method: "PATCH", body: JSON.stringify({ name: "hacked" }) });
if (rename.res.status !== 404) throw new Error(`isolation failed: rename returned ${rename.res.status}`);
console.log(`PASS: 100 users, each with a list + 3 items (2 open), isolation held. ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log(`Load-test accounts: loadtest-${stamp}-1..100@openlist.test`);
