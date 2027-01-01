import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { app } from "../src/app.js";
import { connect, disconnect } from "../src/db.js";
import { Entry, Session, User } from "../src/models.js";

let base = "";
const server = app.listen(0);
before(async () => {
  await connect();
  base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server.close();
  await disconnect();
});

function client() {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", cookie, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
}

const ana = client();
const eve = client();
const stamp = Date.now();
let taskId = "";
let entryId = "";
let recovery = "";
const entry = { date: "2027-01-01", title: "A quiet secret", content: "Snow and tea.", mood: "peaceful" };

test("auth: register, reject duplicates and bad input", async () => {
  const user = { email: `ana${stamp}@x.test`, password: "longpassword", name: "Ana" };
  assert.equal((await ana("POST", "/auth/register", user)).status, 201);
  assert.equal((await client()("POST", "/auth/register", user)).status, 409);
  assert.equal((await client()("POST", "/auth/register", { ...user, email: "nope" })).status, 400);
  assert.equal((await client()("POST", "/auth/login", { email: user.email, password: "wrongwrong" })).status, 401);
  assert.equal((await client()("GET", "/tasks")).status, 401);
  assert.equal((await eve("POST", "/auth/register", { ...user, email: `eve${stamp}@x.test` })).status, 201);
});

test("tasks: CRUD, filters and isolation between users", async () => {
  const made = await ana("POST", "/tasks", { title: "Water flowers", date: "2027-01-01", priority: "high" });
  assert.equal(made.status, 201);
  taskId = made.body.id;
  assert.equal((await ana("POST", "/tasks", { title: "", date: "2027-01-01" })).status, 400);
  assert.equal((await ana("POST", "/tasks", { title: "x", date: "2027-02-30" })).status, 400);
  const done = await ana("PATCH", `/tasks/${taskId}`, { completed: true });
  assert.ok(done.body.completedAt);
  assert.equal(done.body.priority, "high");
  assert.equal((await ana("GET", "/tasks?status=pending")).body.length, 0);
  assert.equal((await ana("PATCH", `/tasks/${taskId}`, { completed: false })).body.completedAt, null);
  assert.equal((await ana("GET", "/tasks?priority=high")).body.length, 1);
  assert.equal((await eve("GET", "/tasks")).body.length, 0);
  assert.equal((await eve("PATCH", `/tasks/${taskId}`, { title: "hacked" })).status, 404);
  assert.equal((await eve("DELETE", `/tasks/${taskId}`)).status, 404);
  assert.equal((await ana("DELETE", `/tasks/${taskId}`)).status, 204);
});

test("journal: locked until password, CRUD, search, isolation", async () => {
  assert.equal((await ana("GET", "/journal/entries")).status, 423);
  const setup = await ana("POST", "/journal/setup", { password: "2468" });
  recovery = setup.body.recoveryCode;
  const made = await ana("POST", "/journal/entries", entry);
  assert.equal(made.status, 201);
  entryId = made.body.id;
  assert.equal((await ana("GET", "/journal/entries?q=SNOW")).body.length, 1);
  assert.equal((await ana("GET", "/journal/entries?q=zzz")).body.length, 0);
  assert.equal((await ana("PUT", `/journal/entries/${entryId}`, { ...entry, title: "Edited" })).body.title, "Edited");

  const raw = await Entry.findById(entryId).lean();
  assert.ok(!raw!.content.includes("Snow"), "content must be encrypted at rest");
  const stored = await User.findOne({ email: `ana${stamp}@x.test` }).lean();
  assert.match(stored!.journalPasswordHash!, /^\$2/);

  await eve("POST", "/journal/setup", { password: "1357" });
  assert.equal((await eve("GET", "/journal/entries")).body.length, 0);
  assert.equal((await eve("PUT", `/journal/entries/${entryId}`, entry)).status, 404);
  assert.equal((await eve("DELETE", `/journal/entries/${entryId}`)).status, 404);
});

test("journal: lock, expiry, change and recovery", async () => {
  await ana("POST", "/journal/lock");
  assert.equal((await ana("GET", "/journal/entries")).status, 423);
  assert.equal((await ana("POST", "/journal/touch")).status, 423);
  assert.equal((await ana("POST", "/journal/unlock", { password: "0000" })).status, 403);
  assert.equal((await ana("POST", "/journal/unlock", { password: "2468" })).status, 204);

  const me = await User.findOne({ email: `ana${stamp}@x.test` }).lean();
  await Session.updateMany({ userId: me!._id }, { journalUnlockedUntil: new Date(Date.now() - 1000) });
  assert.equal((await ana("GET", "/journal/entries")).status, 423, "expired unlock is refused");

  const changed = await ana("POST", "/journal/change-password", { current: "2468", next: "9999" });
  assert.equal(changed.status, 200);
  const old = { accountPassword: "longpassword", recoveryCode: recovery, next: "5555" };
  assert.equal((await ana("POST", "/journal/reset", old)).status, 403, "old recovery code is dead");
  const reset = await ana("POST", "/journal/reset", { ...old, recoveryCode: changed.body.recoveryCode });
  assert.equal(reset.status, 200);
  assert.equal((await ana("POST", "/journal/unlock", { password: "5555" })).status, 204);
  assert.equal((await ana("DELETE", `/journal/entries/${entryId}`)).status, 204);
});

test("journal: repeated wrong guesses are blocked, even in parallel", async () => {
  await eve("POST", "/journal/lock");
  await Promise.all(Array.from({ length: 12 }, () => eve("POST", "/journal/unlock", { password: "0000" })));
  assert.equal((await eve("POST", "/journal/unlock", { password: "1357" })).status, 429);
});

test("settings persist, are validated, and foreign origins are refused", async () => {
  const saved = await ana("PATCH", "/me", { preferences: { journalColor: "#123456", theme: "dark" } });
  assert.equal(saved.status, 200);
  await ana("PATCH", "/me", { preferences: { textSize: 24 } });
  const me = await ana("GET", "/me");
  assert.equal(me.body.preferences.journalColor, "#123456");
  assert.equal(me.body.preferences.textSize, 24);
  assert.ok(!("passwordHash" in me.body));
  assert.equal((await ana("PATCH", "/me", { preferences: { accent: "red" } })).status, 400);
  assert.equal((await ana("PATCH", "/me", { name: "x" }, { origin: "https://evil.test" })).status, 403);
  assert.equal((await ana("POST", "/auth/logout")).status, 204);
  assert.equal((await ana("GET", "/me")).status, 401);
});
