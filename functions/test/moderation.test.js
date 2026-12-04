const test = require("node:test");
const assert = require("node:assert/strict");
const { isModerator, blockSharer, listReports, moderate, MODERATORS } = require("../src/moderation");

// Just enough of Firestore for moderation.js: documents kept by path.
function fakeDb(initial = {}) {
  const docs = new Map(Object.entries(initial).map(([p, d]) => [p, structuredClone(d)]));
  const snapOf = (path) => {
    const data = docs.get(path);
    return {
      id: path.split("/").at(-1),
      exists: data !== undefined,
      ref: docRef(path),
      data: () => structuredClone(data),
      get: (f) => (data || {})[f],
    };
  };
  const docRef = (path) => ({
    path,
    async get() {
      return snapOf(path);
    },
    async set(data, { merge = false } = {}) {
      docs.set(path, structuredClone(merge ? { ...(docs.get(path) || {}), ...data } : data));
    },
    async delete() {
      docs.delete(path);
    },
    collection: (name) => collRef(`${path}/${name}`),
  });
  const query = (path, filters = [], order = null, max = 0) => ({
    where: (f, op, v) => query(path, [...filters, [f, v]], order, max),
    orderBy: (f, dir) => query(path, filters, [f, dir], max),
    limit: (n) => query(path, filters, order, n),
    async get() {
      const depth = path.split("/").length + 1;
      let hits = [...docs.keys()].filter(
        (p) => p.startsWith(`${path}/`) && p.split("/").length === depth && filters.every(([f, v]) => docs.get(p)[f] === v),
      );
      if (order) {
        const [f, dir] = order;
        hits.sort((a, b) => (docs.get(a)[f] - docs.get(b)[f]) * (dir === "desc" ? -1 : 1));
      }
      if (max) hits = hits.slice(0, max);
      const out = hits.map(snapOf);
      return { docs: out, size: out.length, empty: out.length === 0 };
    },
  });
  const collRef = (path) => ({ doc: (id) => docRef(`${path}/${id}`), ...query(path) });
  return { docs, collection: (name) => collRef(name) };
}

// Spammer `sp` shares with kim and lee; friend `fr` shares with kim.
const world = () =>
  fakeDb({
    "users/sp/sharing/config": { emails: ["kim@example.com", "lee@example.com"] },
    "users/sp/items/1": { name: "BUY CHEAP WATCHES" },
    "users/sp/items/2": { name: "visit spam.example" },
    "share_index/kim@example.com/owners/sp": { ownerEmail: "sp@example.com", ownerName: "Spam Co", sharedAt: 1 },
    "share_index/lee@example.com/owners/sp": { ownerEmail: "sp@example.com", ownerName: "Spam Co", sharedAt: 2 },
    "users/fr/sharing/config": { emails: ["kim@example.com"], indexVersion: 1 },
    "share_index/kim@example.com/owners/fr": { ownerEmail: "fr@example.com", ownerName: "Friend", sharedAt: 3 },
  });
const kim = { uid: "kim", email: "kim@example.com", name: "Kim" };
const lee = { uid: "lee", email: "lee@example.com", name: "Lee" };

test("moderators are the two hard-coded addresses, verified, in any case", () => {
  assert.deepEqual(MODERATORS, ["tomasboman@gmail.com", "moderator@hunapuka.com"]);
  assert.ok(isModerator({ email: "TomasBoman@gmail.com", email_verified: true }));
  assert.ok(isModerator({ email: "moderator@hunapuka.com", email_verified: true }));
  assert.ok(!isModerator({ email: "moderator@hunapuka.com", email_verified: false }));
  assert.ok(!isModerator({ email: "someone@hunapuka.com", email_verified: true }));
  assert.ok(!isModerator(undefined));
});

test("a recipient blocks an inventory: it leaves their list, and can be reported", async () => {
  const db = world();
  const result = await blockSharer({
    db,
    ...kim,
    ownerUid: "sp",
    report: { reason: "spam", details: "  ads everywhere  " },
    now: 100,
  });
  assert.deepEqual(result, { reported: true });
  assert.ok(!db.docs.has("share_index/kim@example.com/owners/sp"));
  assert.ok(db.docs.has("share_index/lee@example.com/owners/sp"), "only kim's list changes");
  assert.ok(db.docs.has("share_index/kim@example.com/owners/fr"));
  assert.deepEqual(db.docs.get("share_blocks/kim@example.com/blocked/sp"), {
    ownerUid: "sp",
    ownerEmail: "sp@example.com",
    ownerName: "Spam Co",
    blockedAt: 100,
  });
  // The owner's app will not try to put the entry back.
  assert.equal(db.docs.get("users/sp/sharing/config").indexVersion, 1);
  const report = db.docs.get("abuse_reports/kim_sp");
  assert.equal(report.status, "open");
  assert.equal(report.reason, "spam");
  assert.equal(report.details, "ads everywhere");
  assert.equal(report.reporterEmail, "kim@example.com");
  assert.equal(report.ownerEmail, "sp@example.com");

  // Blocking alone files no report.
  assert.deepEqual(await blockSharer({ db, ...lee, ownerUid: "sp", report: null }), { reported: false });
  assert.ok(!db.docs.has("abuse_reports/lee_sp"));
  // A blocked inventory can still be reported afterwards.
  assert.deepEqual(await blockSharer({ db, ...lee, ownerUid: "sp", report: { reason: "unwanted" } }), { reported: true });
  assert.equal(db.docs.get("abuse_reports/lee_sp").ownerName, "Spam Co");
});

test("only an inventory shared with you can be reported, and reports are checked", async () => {
  const db = world();
  const attempt = (fields) => blockSharer({ db, ...kim, ownerUid: "sp", report: { reason: "spam" }, ...fields });
  await assert.rejects(attempt({ ownerUid: "stranger" }), /not shared with you/);
  await assert.rejects(attempt({ ownerUid: "kim" }), /Name the inventory/);
  await assert.rejects(attempt({ ownerUid: "../x" }), /Name the inventory/);
  await assert.rejects(attempt({ report: { reason: "because" } }), /Pick a reason/);
  await assert.rejects(attempt({ report: { reason: "spam", details: "x".repeat(2001) } }), /under 2000/);
  assert.ok(db.docs.has("share_index/kim@example.com/owners/sp"), "a refused report changes nothing");
});

test("moderators see reports newest first, with a glimpse of the inventory", async () => {
  const db = world();
  await blockSharer({ db, ...kim, ownerUid: "sp", report: { reason: "spam" }, now: 100 });
  await blockSharer({ db, ...lee, ownerUid: "sp", report: { reason: "offensive", details: "rude" }, now: 200 });
  const reports = await listReports({ db, status: "open" });
  assert.deepEqual(reports.map((r) => r.id), ["lee_sp", "kim_sp"]);
  const [first] = reports;
  assert.equal(first.reasonLabel, "Offensive or inappropriate content");
  assert.equal(first.details, "rude");
  assert.deepEqual(first.reporter, { uid: "lee", email: "lee@example.com", name: "Lee" });
  assert.equal(first.owner.reportCount, 2);
  assert.equal(first.owner.blocked, false);
  assert.equal(first.owner.sharedWithCount, 2);
  assert.deepEqual(first.owner.itemNames, ["BUY CHEAP WATCHES", "visit spam.example"]);
  assert.equal(first.owner.moreItems, false);
  await assert.rejects(listReports({ db, status: "bogus" }), /Unknown status/);
});

test("a moderator's block stops all of the owner's sharing, and unblocking restores it", async () => {
  const db = world();
  db.docs.set("share_index/max@example.com/owners/sp", { ownerEmail: "sp@example.com", ownerName: "Spam Co", sharedAt: 4 });
  db.docs.get("users/sp/sharing/config").emails.push("max@example.com");
  await blockSharer({ db, ...kim, ownerUid: "sp", report: { reason: "spam" }, now: 100 });

  const { status } = await moderate({ db, reportId: "kim_sp", action: "block", moderator: "moderator@hunapuka.com", now: 300 });
  assert.equal(status, "blocked");
  const block = db.docs.get("sharing_blocks/sp");
  assert.equal(block.blockedBy, "moderator@hunapuka.com");
  assert.equal(block.reportId, "kim_sp");
  // Gone from every recipient's list.
  assert.ok(!db.docs.has("share_index/lee@example.com/owners/sp"));
  assert.ok(!db.docs.has("share_index/max@example.com/owners/sp"));
  assert.ok(db.docs.has("share_index/kim@example.com/owners/fr"), "other owners are untouched");
  assert.equal(db.docs.get("abuse_reports/kim_sp").resolvedBy, "moderator@hunapuka.com");

  // Lifting it puts back what recipients saw, except for kim, who blocked sp
  // herself, and anyone the owner has since taken off the list.
  db.docs.get("users/sp/sharing/config").emails = ["kim@example.com", "lee@example.com"];
  assert.equal((await moderate({ db, reportId: "kim_sp", action: "unblock", moderator: "tomasboman@gmail.com", now: 400 })).status, "unblocked");
  assert.ok(!db.docs.has("sharing_blocks/sp"));
  assert.deepEqual(db.docs.get("share_index/lee@example.com/owners/sp"), {
    ownerEmail: "sp@example.com",
    ownerName: "Spam Co",
    sharedAt: 2,
  });
  assert.ok(!db.docs.has("share_index/kim@example.com/owners/sp"));
  assert.ok(!db.docs.has("share_index/max@example.com/owners/sp"));
});

test("dismissing closes a report with no action; unknown reports and actions are refused", async () => {
  const db = world();
  await blockSharer({ db, ...kim, ownerUid: "fr", report: { reason: "other", details: "by mistake" }, now: 100 });
  assert.equal((await moderate({ db, reportId: "kim_fr", action: "dismiss", moderator: "m" })).status, "dismissed");
  assert.ok(!db.docs.has("sharing_blocks/fr"));
  assert.ok(db.docs.has("share_index/lee@example.com/owners/sp"));
  await assert.rejects(moderate({ db, reportId: "nope_nope", action: "dismiss", moderator: "m" }), /No such report/);
  await assert.rejects(moderate({ db, reportId: "kim_fr", action: "delete", moderator: "m" }), /Unknown action/);
  await assert.rejects(moderate({ db, reportId: "../../x", action: "dismiss", moderator: "m" }), /Name a report/);
  // Reporting again reopens a dismissed report.
  await blockSharer({ db, ...kim, ownerUid: "fr", report: { reason: "harassment" }, now: 200 });
  assert.equal(db.docs.get("abuse_reports/kim_fr").status, "open");
  assert.equal(db.docs.get("abuse_reports/kim_fr").createdAt, 100);
});
