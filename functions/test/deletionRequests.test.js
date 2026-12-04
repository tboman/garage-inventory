const test = require("node:test");
const assert = require("node:assert/strict");
const { fileRequest, listRequests, resolveRequest, PER_IP_PER_HOUR } = require("../src/deletionRequests");

// Just enough of Firestore: documents kept by path, with where/orderBy/limit.
function fakeDb() {
  const docs = new Map();
  const snapOf = (path) => {
    const data = docs.get(path);
    return {
      id: path.split("/").at(-1),
      exists: data !== undefined,
      data: () => structuredClone(data),
      get: (f) => (data || {})[f],
    };
  };
  const docRef = (path) => ({
    async get() {
      return snapOf(path);
    },
    async set(data, { merge = false } = {}) {
      docs.set(path, structuredClone(merge ? { ...(docs.get(path) || {}), ...data } : data));
    },
  });
  const query = (path, filters = [], order = null, max = 0) => ({
    where: (f, op, v) => query(path, [...filters, [f, v]], order, max),
    orderBy: (f, dir) => query(path, filters, [f, dir], max),
    limit: (n) => query(path, filters, order, n),
    async get() {
      let hits = [...docs.keys()].filter(
        (p) => p.startsWith(`${path}/`) && filters.every(([f, v]) => docs.get(p)[f] === v),
      );
      if (order) hits.sort((a, b) => (docs.get(a)[order[0]] - docs.get(b)[order[0]]) * (order[1] === "desc" ? -1 : 1));
      if (max) hits = hits.slice(0, max);
      return { docs: hits.map(snapOf) };
    },
  });
  return { docs, collection: (name) => ({ doc: (id) => docRef(`${name}/${id}`), ...query(name) }) };
}

const users = {
  "kim@example.com": {
    uid: "kim",
    displayName: "Kim",
    emailVerified: true,
    metadata: { creationTime: "Mon, 01 Jun 2026 10:00:00 GMT", lastSignInTime: "Tue, 01 Dec 2026 10:00:00 GMT" },
  },
  "moderator@hunapuka.com": { uid: "mod", emailVerified: true, metadata: {} },
};
const fakeAuth = {
  async getUserByEmail(email) {
    if (users[email]) return users[email];
    throw Object.assign(new Error("no user"), { code: "auth/user-not-found" });
  },
};
const signedIn = (email, verified = true) => ({
  uid: "u1",
  token: { email, email_verified: verified, firebase: { sign_in_provider: "google.com" } },
});

test("anyone can ask for an account to be deleted, and it reaches the moderators", async () => {
  const db = fakeDb();
  const out = await fileRequest({ db, email: "  Kim@Example.com ", note: " please ", ip: "1.2.3.4", now: 1000 });
  assert.deepEqual(out, { received: true, verified: false });
  const r = db.docs.get("account_deletion_requests/kim@example.com");
  assert.equal(r.status, "open");
  assert.equal(r.note, "please");
  assert.equal(r.verified, false);

  // Asking again while signed in as that address marks it verified, and keeps
  // when it was first asked.
  const again = await fileRequest({ db, email: "kim@example.com", auth: signedIn("kim@example.com"), ip: "1.2.3.4", now: 2000 });
  assert.equal(again.verified, true);
  const r2 = db.docs.get("account_deletion_requests/kim@example.com");
  assert.equal(r2.createdAt, 1000);
  assert.equal(r2.requestCount, 2);
  assert.equal(r2.requesterUid, "u1");

  // Signed in as someone else, or unverified, is not verified, and does not
  // undo an earlier verified request.
  assert.equal((await fileRequest({ db, email: "kim@example.com", auth: signedIn("lee@example.com"), ip: "5.6.7.8" })).verified, false);
  assert.equal((await fileRequest({ db, email: "lee@example.com", auth: signedIn("lee@example.com", false), ip: "5.6.7.8" })).verified, false);
  assert.equal(db.docs.get("account_deletion_requests/kim@example.com").verified, true);

  // The same answer for an address with no account.
  assert.deepEqual(await fileRequest({ db, email: "nobody@example.com", ip: "9.9.9.9" }), { received: true, verified: false });
});

test("requests are checked and limited per network address per hour", async () => {
  const db = fakeDb();
  await assert.rejects(fileRequest({ db, email: "not-an-email", ip: "1" }), /email address you use/);
  await assert.rejects(fileRequest({ db, email: "a/b@example.com", ip: "1" }), /email address you use/);
  await assert.rejects(fileRequest({ db, email: "a@example.com", note: "x".repeat(1001), ip: "1" }), /under 1000/);
  await assert.rejects(fileRequest({ db, email: "a@example.com", note: 5, ip: "1" }), /must be text/);
  const now = 10 * 3600000;
  for (let i = 0; i < PER_IP_PER_HOUR; i++) await fileRequest({ db, email: `p${i}@example.com`, ip: "7.7.7.7", now });
  await assert.rejects(fileRequest({ db, email: "q@example.com", ip: "7.7.7.7", now }), /Too many requests/);
  await fileRequest({ db, email: "q@example.com", ip: "7.7.7.8", now });
  await fileRequest({ db, email: "q@example.com", ip: "7.7.7.7", now: now + 3600000 });
  const counter = [...db.docs.entries()].find(([p]) => p.startsWith("account_deletion_ip/"))[1];
  assert.equal(counter.expires_at, now + 2 * 3600000, "the hourly cleanup can sweep the counts");
});

test("moderators see open requests with the matching account, and delete or dismiss them", async () => {
  const db = fakeDb();
  await fileRequest({ db, email: "kim@example.com", note: "moving on", ip: "1", now: 100 });
  await fileRequest({ db, email: "ghost@example.com", ip: "2", now: 200 });

  const open = await listRequests({ db, auth: fakeAuth, status: "open" });
  assert.deepEqual(open.map((r) => r.id), ["ghost@example.com", "kim@example.com"]);
  assert.equal(open[0].account, null);
  assert.equal(open[1].account.uid, "kim");
  assert.equal(open[1].account.name, "Kim");
  assert.equal(open[1].account.lastSignInAt, Date.parse("Tue, 01 Dec 2026 10:00:00 GMT"));
  assert.equal(open[1].note, "moving on");
  await assert.rejects(listRequests({ db, auth: fakeAuth, status: "bogus" }), /Unknown status/);

  const deleted = [];
  const deleteAccount = async (args) => {
    deleted.push({ uid: args.uid, email: args.email });
    return { signInKept: false };
  };
  const base = { db, auth: fakeAuth, bucket: {}, moderator: "tomasboman@gmail.com", deleteAccount, now: 300 };

  await assert.rejects(resolveRequest({ ...base, requestId: "ghost@example.com", action: "delete" }), /No HunaPuka account/);
  assert.deepEqual(await resolveRequest({ ...base, requestId: "ghost@example.com", action: "dismiss" }), { status: "dismissed" });

  assert.deepEqual(await resolveRequest({ ...base, requestId: "kim@example.com", action: "delete" }), {
    status: "deleted",
    signInKept: false,
  });
  assert.deepEqual(deleted, [{ uid: "kim", email: "kim@example.com" }]);
  const r = db.docs.get("account_deletion_requests/kim@example.com");
  assert.equal(r.status, "deleted");
  assert.equal(r.resolvedBy, "tomasboman@gmail.com");
  assert.equal(r.deletedUid, "kim");

  await assert.rejects(resolveRequest({ ...base, requestId: "kim@example.com", action: "delete" }), /already handled/);
  await assert.rejects(resolveRequest({ ...base, requestId: "nope@example.com", action: "dismiss" }), /No such request/);
  await assert.rejects(resolveRequest({ ...base, requestId: "../x", action: "dismiss" }), /Name a request/);

  // A moderator's own account is not deleted from here.
  await fileRequest({ db, email: "moderator@hunapuka.com", ip: "3" });
  await assert.rejects(resolveRequest({ ...base, requestId: "moderator@hunapuka.com", action: "delete" }), /its own Settings/);
  await fileRequest({ db, email: "kim@example.com", ip: "4" });
  await assert.rejects(resolveRequest({ ...base, requestId: "kim@example.com", action: "wipe" }), /Unknown action/);
  assert.equal(deleted.length, 1);

  // Asking again after a deletion opens a new request.
  assert.equal(db.docs.get("account_deletion_requests/kim@example.com").status, "open");
});
