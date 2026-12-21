// Creates (or refreshes) the judges' test account with a mixed list.
// Usage: BASE_URL=https://openlist.pgwiz.cloud node scripts/seed-test-account.mjs
const base = process.env.BASE_URL || "http://localhost:3000";
export const TEST_ACCOUNT = { name: "Openlist Tester", email: "tester@openlist.pgwiz.cloud", password: "OpenlistDemo2026!" };

let cookie = "";
async function call(path, options = {}) {
  const res = await fetch(base + path, { headers: { "Content-Type": "application/json", cookie }, ...options });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

let { res, data } = await call("/api/auth/signup", { method: "POST", body: JSON.stringify(TEST_ACCOUNT) });
if (res.status === 409) {
  ({ res, data } = await call("/api/auth/login", { method: "POST", body: JSON.stringify(TEST_ACCOUNT) }));
}
if (!res.ok) throw new Error(`seed login failed: ${JSON.stringify(data)}`);
const { data: listsData } = await call("/api/lists");
let list = listsData.lists.find((l) => l.name === "Launch Readiness");
if (!list) {
  const created = await call("/api/lists", { method: "POST", body: JSON.stringify({ name: "Launch Readiness" }) });
  list = created.data.list;
}
const { data: itemsData } = await call(`/api/items?listId=${list.id}`);
if (itemsData.items.length === 0) {
  const seed = [
    ["Book the venue", true], ["Send invitations", true],
    ["Confirm the catering menu", false], ["Print name badges", false], ["Charge the camera batteries", false],
  ];
  for (const [text, done] of seed) {
    const created = await call("/api/items", { method: "POST", body: JSON.stringify({ listId: list.id, text }) });
    if (done) await call(`/api/items/${created.data.item.id}`, { method: "PATCH", body: JSON.stringify({ done: true }) });
  }
}
console.log(`Test account ready: ${TEST_ACCOUNT.email} / ${TEST_ACCOUNT.password} (list: Launch Readiness)`);
