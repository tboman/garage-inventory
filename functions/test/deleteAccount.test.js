const test = require("node:test");
const assert = require("node:assert");
const { deleteAccountData } = require("../src/deleteAccount");

// Just enough of Firestore for deleteAccountData: documents kept by path.
function fakeDb(initial) {
  const docs = new Map(Object.entries(initial));
  const childrenOf = (path) => [...docs.keys()].filter(
    (p) => p.startsWith(path + "/") && p.split("/").length === path.split("/").length + 1,
  );
  const docRef = (path) => ({
    path,
    ref: null,
    async get() {
      const data = docs.get(path);
      return { exists: data !== undefined, get: (f) => (data || {})[f] };
    },
    async delete() { docs.delete(path); },
    collection: (name) => collRef(`${path}/${name}`),
  });
  const query = (path, filters, max) => ({
    where: (field, op, value) => query(path, [...filters, [field, op, value]], max),
    limit: (n) => query(path, filters, n),
    async get() {
      let hits = childrenOf(path).filter((p) => filters.every(([f, op, v]) => {
        const val = docs.get(p)[f];
        return op === "array-contains" ? Array.isArray(val) && val.includes(v) : val === v;
      }));
      if (max) hits = hits.slice(0, max);
      const out = hits.map((p) => ({ ref: docRef(p) }));
      return { empty: out.length === 0, size: out.length, docs: out };
    },
  });
  const collRef = (path) => ({
    path,
    doc: (id) => docRef(`${path}/${id}`),
    ...query(path, [], 0),
    async listDocuments() {
      const depth = path.split("/").length + 1;
      const ids = new Set([...docs.keys()]
        .filter((p) => p.startsWith(path + "/"))
        .map((p) => p.split("/").slice(0, depth).join("/")));
      return [...ids].map(docRef);
    },
  });
  return {
    docs,
    collection: (name) => collRef(name),
    batch() {
      const pending = [];
      return { delete: (ref) => pending.push(ref.path), async commit() { pending.forEach((p) => docs.delete(p)); } };
    },
    async recursiveDelete(ref) {
      for (const p of [...docs.keys()]) {
        if (p === ref.path || p.startsWith(ref.path + "/")) docs.delete(p);
      }
    },
  };
}

const fakeBucket = () => ({ deleted: [], async deleteFiles({ prefix }) { this.deleted.push(prefix); } });
const fakeAuth = () => ({ deleted: [], async deleteUser(uid) { this.deleted.push(uid); } });

const hunapukaAccount = () => ({
  "users/u1/items/a": { name: "Garage", locationId: null },
  "users/u1/items/b": { name: "Drill", locationId: "a" },
  "users/u1/sharing/config": { emails: ["kim@example.com"] },
  "share_index/kim@example.com/owners/u1": { ownerName: "Sam" },
  "share_index/kim@example.com/owners/u2": { ownerName: "Someone else" },
  "poppy_grants/g1": { uid: "u1", revoked: false },
  "poppy_grants/g2": { uid: "u2", revoked: false },
  "poppy_access_tokens/t1": { uid: "u1" },
  "poppy_codes/c1": { uid: "u1" },
  "poppy_web_sessions/w1": { uid: "u1" },
  "poppy_device_attempts/u1": { count: 2 },
  "vision_usage/2026-11": { count: 40 },
  "vision_usage/2026-11/users/u1": { count: 3 },
  "vision_usage/2026-11/users/u2": { count: 5 },
  "users/u2/items/z": { name: "Not mine" },
  // Moderation: a report u1 filed and an inventory u1 blocked go; a report
  // about u1, someone else's block of u1, and u1's suspension stay.
  "abuse_reports/u1_u9": { reporterUid: "u1", ownerUid: "u9" },
  "abuse_reports/u7_u1": { reporterUid: "u7", ownerUid: "u1" },
  "share_blocks/sam@example.com/blocked/u9": { ownerUid: "u9" },
  "share_blocks/kim@example.com/blocked/u1": { ownerUid: "u1" },
  "sharing_blocks/u1": { blockedBy: "moderator@hunapuka.com" },
});

test("deletes everything HunaPuka keeps for the person, and their sign-in", async () => {
  const db = fakeDb(hunapukaAccount());
  const bucket = fakeBucket();
  const auth = fakeAuth();

  const result = await deleteAccountData({ db, bucket, auth, uid: "u1", email: "Sam@example.com" });

  assert.deepStrictEqual(result, { signInKept: false });
  assert.deepStrictEqual(auth.deleted, ["u1"]);
  assert.deepStrictEqual(bucket.deleted, ["avatars/u1/"]);
  const left = [...db.docs.keys()].sort();
  assert.deepStrictEqual(left, [
    "abuse_reports/u7_u1",
    "poppy_grants/g2",
    "share_blocks/kim@example.com/blocked/u1",
    "share_index/kim@example.com/owners/u2",
    "sharing_blocks/u1",
    "users/u2/items/z",
    "vision_usage/2026-11",
    "vision_usage/2026-11/users/u2",
  ]);
});

test("keeps the sign-in, and StorageLoot's data, when StorageLoot still uses it", async () => {
  const db = fakeDb({
    ...hunapukaAccount(),
    "listings/l1": { sellerId: "u1", title: "Bike" },
    "users/u1/integrations/ebay": { linked: true },
  });
  const auth = fakeAuth();

  const result = await deleteAccountData({ db, bucket: fakeBucket(), auth, uid: "u1" });

  assert.deepStrictEqual(result, { signInKept: true });
  assert.deepStrictEqual(auth.deleted, []);
  assert.ok(db.docs.has("listings/l1"));
  assert.ok(db.docs.has("users/u1/integrations/ebay"));
  assert.ok(!db.docs.has("users/u1/items/a"));
  assert.ok(!db.docs.has("users/u1/sharing/config"));
  assert.ok(!db.docs.has("poppy_grants/g1"));
});

test("a conversation on StorageLoot also keeps the sign-in", async () => {
  const db = fakeDb({ "conversations/l9_u1": { participants: ["s1", "u1"] } });
  const auth = fakeAuth();
  const result = await deleteAccountData({ db, bucket: fakeBucket(), auth, uid: "u1" });
  assert.deepStrictEqual(result, { signInKept: true });
  assert.deepStrictEqual(auth.deleted, []);
});

test("an account already gone from Firebase Auth still finishes", async () => {
  const db = fakeDb({ "users/u1/items/a": { name: "Box" } });
  const auth = { async deleteUser() { const e = new Error("gone"); e.code = "auth/user-not-found"; throw e; } };
  const result = await deleteAccountData({ db, bucket: fakeBucket(), auth, uid: "u1" });
  assert.deepStrictEqual(result, { signInKept: false });
  assert.strictEqual(db.docs.size, 0);
});
