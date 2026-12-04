// Firestore rules tests for StorageLoot messages and marketplace placeholders.
// Needs the Firestore emulator (Java). Run from functions/ with:
//   npm run test:rules
// Not named *.test.js, so the plain `npm test` run does not pick it up.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  doc, getDoc, setDoc, updateDoc, getDocs, collection, query, where, orderBy,
  writeBatch, serverTimestamp,
} = require("firebase/firestore");

const SELLER = "seller-uid";
const BUYER = "buyer-uid";
const STRANGER = "stranger-uid";
const LISTING = "drill";
const CONVO = `${LISTING}_${BUYER}`;

let env;

test.before(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-storageloot-rules",
    firestore: { host, port: Number(port), rules: fs.readFileSync(path.join(__dirname, "../../firestore.rules"), "utf8") },
  });
});

test.after(async () => {
  await env.cleanup();
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "listings", LISTING), { sellerId: SELLER, title: "Cordless drill", status: "active" });
    await setDoc(doc(db, "listings", "sold"), { sellerId: SELLER, title: "Sold thing", status: "sold" });
  });
});

// People sign in with Google. The test library's default token says
// "custom", which is how StorageLoot guests sign in, so say so explicitly.
const as = (uid) =>
  env.authenticatedContext(uid, { firebase: { sign_in_provider: "google.com", identities: {} } }).firestore();
const asGuest = (uid) =>
  env.authenticatedContext(uid, { sl_guest: true, firebase: { sign_in_provider: "custom", identities: {} } }).firestore();
const GUEST = "sla_AAAAAAAAAAAAAAAAAAAAAA";

function conversation(overrides = {}) {
  return {
    listingId: LISTING,
    listingTitle: "Cordless drill",
    listingPhoto: null,
    sellerId: SELLER,
    sellerDisplayName: "Sally",
    buyerId: BUYER,
    buyerDisplayName: "Bob",
    participants: [SELLER, BUYER],
    createdAt: serverTimestamp(),
    lastMessageAt: serverTimestamp(),
    lastMessageText: "Is it still available?",
    lastSenderId: BUYER,
    sellerReadAt: null,
    buyerReadAt: serverTimestamp(),
    ...overrides,
  };
}

function message(uid, role, overrides = {}) {
  return { senderId: uid, senderRole: role, kind: "inquiry", text: "Is it still available?", createdAt: serverTimestamp(), ...overrides };
}

// The buyer's first write: the conversation and its first message together.
function start(db, convo = conversation(), msg = message(BUYER, "buyer"), id = CONVO) {
  const batch = writeBatch(db);
  batch.set(doc(db, "conversations", id), convo);
  batch.set(doc(db, "conversations", id, "messages", "m1"), msg);
  return batch.commit();
}

async function started() {
  await assertSucceeds(start(as(BUYER)));
}

function post(db, uid, role, msg, id = "m2") {
  const batch = writeBatch(db);
  batch.set(doc(db, "conversations", CONVO, "messages", id), msg);
  batch.update(doc(db, "conversations", CONVO), {
    lastMessageAt: serverTimestamp(),
    lastMessageText: msg.text.slice(0, 140) || "Offer",
    lastSenderId: uid,
  });
  return batch.commit();
}

test("a buyer starts a conversation with a message", async () => {
  await started();
  await assertSucceeds(getDoc(doc(as(SELLER), "conversations", CONVO)));
  await assertSucceeds(getDoc(doc(as(SELLER), "conversations", CONVO, "messages", "m1")));
});

test("a buyer can check for a conversation that does not exist yet", async () => {
  const snap = await assertSucceeds(getDoc(doc(as(BUYER), "conversations", CONVO)));
  assert.equal(snap.exists(), false);
});

test("the conversation must name the listing's real seller", async () => {
  await assertFails(
    start(as(BUYER), conversation({ sellerId: STRANGER, participants: [STRANGER, BUYER] })),
  );
});

test("a seller cannot start a conversation about their own listing", async () => {
  await assertFails(
    start(
      as(SELLER),
      conversation({ buyerId: SELLER, participants: [SELLER, SELLER], lastSenderId: SELLER }),
      message(SELLER, "buyer"),
      `${LISTING}_${SELLER}`,
    ),
  );
});

test("the id must be listing_buyer, and the listing must be active", async () => {
  await assertFails(start(as(BUYER), conversation(), message(BUYER, "buyer"), "something-else"));
  await assertFails(
    start(as(BUYER), conversation({ listingId: "sold", listingTitle: "Sold thing" }), message(BUYER, "buyer"), `sold_${BUYER}`),
  );
});

test("someone else cannot read the conversation or its messages", async () => {
  await started();
  await assertFails(getDoc(doc(as(STRANGER), "conversations", CONVO)));
  await assertFails(getDoc(doc(as(STRANGER), "conversations", CONVO, "messages", "m1")));
  await assertFails(post(as(STRANGER), STRANGER, "buyer", message(STRANGER, "buyer", { kind: "reply" })));
});

test("the message board query works for both sides", async () => {
  await started();
  for (const uid of [SELLER, BUYER]) {
    const db = as(uid);
    const q = query(collection(db, "conversations"), where("participants", "array-contains", uid), orderBy("lastMessageAt", "desc"));
    const snap = await assertSucceeds(getDocs(q));
    assert.equal(snap.size, 1);
  }
});

test("the seller replies; the seller cannot make an offer or ask for a listing", async () => {
  await started();
  await assertSucceeds(post(as(SELLER), SELLER, "seller", message(SELLER, "seller", { kind: "reply", text: "Yes!" })));
  await assertFails(
    post(as(SELLER), SELLER, "seller", message(SELLER, "seller", {
      kind: "offer", text: "", offerAmount: 100, currency: "USD", offerStatus: "pending",
    }), "m3"),
  );
  await assertFails(
    post(as(SELLER), SELLER, "seller", message(SELLER, "seller", { kind: "listing_request", text: "", platform: "ebay" }), "m4"),
  );
  // Nor pretend to be the buyer.
  await assertFails(post(as(SELLER), SELLER, "buyer", message(SELLER, "buyer", { kind: "reply", text: "hi" }), "m5"));
});

test("offers: the amount is checked; only the seller answers, once", async () => {
  await started();
  const offer = (o) => message(BUYER, "buyer", { kind: "offer", text: "", offerAmount: 3500, currency: "USD", offerStatus: "pending", ...o });
  await assertFails(post(as(BUYER), BUYER, "buyer", offer({ offerAmount: 0 }), "bad1"));
  await assertFails(post(as(BUYER), BUYER, "buyer", offer({ offerAmount: 12.5 }), "bad2"));
  await assertFails(post(as(BUYER), BUYER, "buyer", offer({ offerStatus: "accepted" }), "bad3"));
  await assertSucceeds(post(as(BUYER), BUYER, "buyer", offer(), "offer"));

  const ref = (db) => doc(db, "conversations", CONVO, "messages", "offer");
  await assertFails(updateDoc(ref(as(BUYER)), { offerStatus: "accepted", respondedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref(as(SELLER)), { offerAmount: 1, offerStatus: "accepted", respondedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref(as(SELLER)), { offerStatus: "accepted", respondedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref(as(SELLER)), { offerStatus: "declined", respondedAt: serverTimestamp() }));
});

test("listing requests name eBay or Craigslist; messages cannot claim to come from an agent", async () => {
  await started();
  const req = (o) => message(BUYER, "buyer", { kind: "listing_request", text: "", platform: "ebay", ...o });
  await assertSucceeds(post(as(BUYER), BUYER, "buyer", req(), "r1"));
  await assertFails(post(as(BUYER), BUYER, "buyer", req({ platform: "nextdoor" }), "r2"));
  await assertFails(post(as(BUYER), BUYER, "buyer", message(BUYER, "buyer", { kind: "reply", text: "hi", via: "agent" }), "r3"));
});

test("each side marks only its own side read", async () => {
  await started();
  await assertSucceeds(updateDoc(doc(as(SELLER), "conversations", CONVO), { sellerReadAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as(SELLER), "conversations", CONVO), { buyerReadAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(as(BUYER), "conversations", CONVO), { sellerId: STRANGER }));
});

test("marketplace placeholders: the seller only, and never the request count", async () => {
  const ref = (db, p = "nextdoor") => doc(db, "listings", LISTING, "marketplaces", p);
  const data = { status: "listed", url: "https://nextdoor.com/for_sale_and_free/123", updatedAt: serverTimestamp() };
  await assertFails(setDoc(ref(as(BUYER)), data));
  await assertFails(setDoc(ref(as(SELLER), "offerup"), data));
  await assertFails(setDoc(ref(as(SELLER)), { ...data, url: "javascript:alert(1)" }));
  await assertFails(setDoc(ref(as(SELLER)), { ...data, requestCount: 5 }));
  await assertSucceeds(setDoc(ref(as(SELLER)), data));
  await assertSucceeds(getDoc(ref(as(SELLER))));
  await assertFails(getDoc(ref(as(BUYER))));

  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(ref(ctx.firestore(), "ebay"), { status: "requested", requestCount: 2, updatedAt: new Date() }),
  );
  await assertSucceeds(updateDoc(ref(as(SELLER), "ebay"), { status: "planned", updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref(as(SELLER), "ebay"), { requestCount: 0, updatedAt: serverTimestamp() }));
});

test("guests: a guest writes to a seller, and its conversation says it is a guest", async () => {
  const id = `${LISTING}_${GUEST}`;
  const guestConvo = (o = {}) =>
    conversation({ buyerId: GUEST, buyerDisplayName: "Guest", participants: [SELLER, GUEST], lastSenderId: GUEST, ...o });
  // Without buyerGuest, or with it false, a guest may not start one.
  await assertFails(start(asGuest(GUEST), guestConvo(), message(GUEST, "buyer"), id));
  await assertFails(start(asGuest(GUEST), guestConvo({ buyerGuest: false }), message(GUEST, "buyer"), id));
  await assertSucceeds(start(asGuest(GUEST), guestConvo({ buyerGuest: true }), message(GUEST, "buyer"), id));
  await assertSucceeds(getDoc(doc(asGuest(GUEST), "conversations", id)));
  // The seller reads and replies; the guest reads the reply.
  await assertSucceeds(getDoc(doc(as(SELLER), "conversations", id)));
  await assertSucceeds(
    setDoc(doc(as(SELLER), "conversations", id, "messages", "s1"), message(SELLER, "seller", { kind: "reply", text: "Yes" })),
  );
  await assertSucceeds(getDocs(collection(asGuest(GUEST), "conversations", id, "messages")));
  // Another guest sees none of it.
  await assertFails(getDoc(doc(asGuest("sla_BBBBBBBBBBBBBBBBBBBBBB"), "conversations", id)));
});

test("guests: a Google account may not call itself a guest", async () => {
  await assertFails(start(as(BUYER), conversation({ buyerGuest: true })));
  await assertSucceeds(start(as(BUYER)));
});

test("guests: nothing outside conversations, not even their own space", async () => {
  const g = asGuest(GUEST);
  await assertFails(
    setDoc(doc(g, "listings", "new"), {
      sellerId: GUEST, title: "x", description: "", price: 100, condition: "good",
      category: "tools", status: "active", photos: [],
    }),
  );
  await assertFails(setDoc(doc(g, "groups", "g1"), { ownerId: GUEST, name: "Mine", type: "box" }));
  await assertFails(setDoc(doc(g, "users", GUEST, "items", "i1"), { name: "thing" }));
  await assertFails(getDoc(doc(g, "users", GUEST, "items", "i1")));
  await assertFails(setDoc(doc(g, "nursery_listings", "n1"), { sellerId: GUEST }));
  await assertFails(getDoc(doc(g, "storageloot_accounts", GUEST)));
  await assertFails(getDoc(doc(g, "storageloot_guest_sessions", "x")));
  // The same writes from a Google account still work.
  await assertSucceeds(setDoc(doc(as(BUYER), "users", BUYER, "items", "i1"), { name: "thing" }));
  await assertSucceeds(setDoc(doc(as(BUYER), "groups", "g1"), { ownerId: BUYER, name: "Mine", type: "box" }));
});

// ---- Hunapuka sharing, and blocking unwanted shares (moderation.js) -------

const OWNER = "owner-uid";
const asPerson = (uid, email) =>
  env.authenticatedContext(uid, {
    email,
    email_verified: true,
    firebase: { sign_in_provider: "google.com", identities: {} },
  }).firestore();
const owner = () => asPerson(OWNER, "owner@example.com");
const kim = () => asPerson("kim-uid", "kim@example.com");
const stamp = () => ({ ownerEmail: "owner@example.com", ownerName: "Owner", sharedAt: 1 });

async function shareWithKim() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users", OWNER, "sharing", "config"), { emails: ["kim@example.com"] });
    await setDoc(doc(db, "users", OWNER, "items", "a"), { name: "Box" });
  });
}
const blockAs = (path) =>
  env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), ...path), { blockedAt: 1 }));

test("sharing: a recipient reads a shared inventory until it is blocked", async () => {
  await shareWithKim();
  await assertSucceeds(getDocs(collection(kim(), "users", OWNER, "items")));
  await blockAs(["share_blocks", "kim@example.com", "blocked", OWNER]);
  await assertFails(getDocs(collection(kim(), "users", OWNER, "items")));
});

test("sharing: a moderator's suspension stops every share the owner has", async () => {
  await shareWithKim();
  await blockAs(["sharing_blocks", OWNER]);
  await assertFails(getDocs(collection(kim(), "users", OWNER, "items")));
  // The owner still has their own inventory, and can see they are suspended.
  await assertSucceeds(getDocs(collection(owner(), "users", OWNER, "items")));
  await assertSucceeds(getDoc(doc(owner(), "sharing_blocks", OWNER)));
  await assertFails(getDoc(doc(kim(), "sharing_blocks", OWNER)));
});

test("sharing: an owner cannot re-share with someone who blocked them, or while suspended", async () => {
  const entry = (db) => doc(db, "share_index", "kim@example.com", "owners", OWNER);
  await assertSucceeds(setDoc(entry(owner()), stamp()));
  await blockAs(["share_blocks", "kim@example.com", "blocked", OWNER]);
  await assertFails(setDoc(entry(owner()), stamp()));
  // Others can still share with kim, and the blocked owner with others.
  const lee = doc(owner(), "share_index", "lee@example.com", "owners", OWNER);
  await assertSucceeds(setDoc(lee, stamp()));
  await blockAs(["sharing_blocks", OWNER]);
  await assertFails(setDoc(lee, { ...stamp(), sharedAt: 2 }));
});

test("moderation records are closed to clients", async () => {
  await blockAs(["abuse_reports", "kim-uid_" + OWNER]);
  await blockAs(["share_blocks", "kim@example.com", "blocked", OWNER]);
  for (const db of [owner(), kim()]) {
    await assertFails(getDoc(doc(db, "abuse_reports", "kim-uid_" + OWNER)));
    await assertFails(setDoc(doc(db, "abuse_reports", "x"), { status: "open" }));
    await assertFails(getDoc(doc(db, "share_blocks", "kim@example.com", "blocked", OWNER)));
    await assertFails(setDoc(doc(db, "share_blocks", "kim@example.com", "blocked", "someone"), { blockedAt: 1 }));
    await assertFails(setDoc(doc(db, "sharing_blocks", OWNER), { blockedAt: 1 }));
  }
});
