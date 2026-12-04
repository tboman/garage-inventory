const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { refuseGuests } = require("./guest");

if (!admin.apps.length) admin.initializeApp();

/**
 * Hunapuka: reporting and blocking unwanted shared inventories.
 *
 * Anyone can type anyone's address into Share My Inventory, so an inventory
 * can turn up under Shared with Me uninvited (spam, or worse). Two remedies:
 *
 * - The recipient blocks it (blockSharedInventory). It disappears from their
 *   list at once and its owner cannot share with them again: the rules refuse
 *   a share_index entry, and read access, while
 *   share_blocks/{recipientEmail}/blocked/{ownerUid} exists. They may also
 *   report it, which files abuse_reports/{reporterUid}_{ownerUid}.
 * - A moderator reviews reports in the app's Moderation section
 *   (listAbuseReports) and may suspend the owner's sharing altogether
 *   (moderateAbuseReport "block"): sharing_blocks/{ownerUid} stops every share
 *   they have, removes them from every recipient's list, and stops new ones.
 *   "unblock" undoes that; "dismiss" closes a report with no action.
 *
 * Moderators are the hard-coded MODERATORS below, matched against the verified
 * email on their Google sign-in. The app keeps the same list only to decide
 * whether to show the section; this file is what enforces it.
 *
 * All three collections are closed to clients, except that an owner may read
 * their own sharing_blocks entry so the app can say sharing is suspended.
 */

const MODERATORS = ["tomasboman@gmail.com", "moderator@hunapuka.com"];

const REASONS = {
  spam: "Spam or advertising",
  unwanted: "I don't know this person or didn't want it",
  offensive: "Offensive or inappropriate content",
  harassment: "Harassment",
  other: "Something else",
};
const DETAILS_MAX = 2000;
const STATUSES = ["open", "blocked", "dismissed", "unblocked"];
const LIST_MAX = 200;
// How much of a reported inventory a moderator sees, to judge it.
const PREVIEW_ITEMS = 20;

const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");

function isModerator(token) {
  return Boolean(token && token.email_verified === true && MODERATORS.includes(lower(token.email)));
}

// The signed-in person's verified address, which keys their share_index
// branch. Throws for anyone who cannot have been shared with.
function verifiedEmail(auth) {
  if (!auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  refuseGuests(auth);
  const email = lower(auth.token.email);
  if (!email || auth.token.email_verified !== true) {
    throw new HttpsError("failed-precondition", "Your sign-in has no verified email address.");
  }
  return email;
}

const UID = /^[A-Za-z0-9_-]{1,128}$/;

// The owner's share list, as the app writes it.
async function sharedEmails(db, ownerUid) {
  const config = await db.collection("users").doc(ownerUid).collection("sharing").doc("config").get();
  const emails = config.exists ? config.get("emails") : null;
  return Array.isArray(emails) ? emails.filter((e) => typeof e === "string" && e) : [];
}

// Marks the owner's share list as indexed, so the app does not try to
// backfill index entries the rules would now refuse (api.js ensureShareIndex).
async function markIndexed(db, ownerUid) {
  const ref = db.collection("users").doc(ownerUid).collection("sharing").doc("config");
  if ((await ref.get()).exists) await ref.set({ indexVersion: 1 }, { merge: true });
}

/**
 * The recipient `email` (uid `uid`) blocks `ownerUid`, and with `report`
 * ({ reason, details }) also reports them. Only an inventory that is shared
 * with them, or one they blocked already, can be reported, so nobody can file
 * reports about strangers.
 */
async function blockSharer({ db, uid, email, name, ownerUid, report, now = Date.now() }) {
  if (typeof ownerUid !== "string" || !UID.test(ownerUid) || ownerUid === uid) {
    throw new HttpsError("invalid-argument", "Name the inventory to block.");
  }
  let reason = null;
  let details = "";
  if (report) {
    reason = report.reason;
    if (!Object.hasOwn(REASONS, reason)) throw new HttpsError("invalid-argument", "Pick a reason.");
    details = typeof report.details === "string" ? report.details.trim() : "";
    if (details.length > DETAILS_MAX) {
      throw new HttpsError("invalid-argument", `Keep the details under ${DETAILS_MAX} characters.`);
    }
  }

  const indexRef = db.collection("share_index").doc(email).collection("owners").doc(ownerUid);
  const blockRef = db.collection("share_blocks").doc(email).collection("blocked").doc(ownerUid);
  const [entry, earlier] = await Promise.all([indexRef.get(), blockRef.get()]);
  if (!entry.exists && !earlier.exists) {
    throw new HttpsError("not-found", "That inventory is not shared with you.");
  }
  const ownerEmail = entry.exists ? lower(entry.get("ownerEmail")) : earlier.get("ownerEmail") || "";
  const ownerName = entry.exists ? entry.get("ownerName") || "" : earlier.get("ownerName") || "";

  await blockRef.set({ ownerUid, ownerEmail, ownerName, blockedAt: now });
  await indexRef.delete();
  await markIndexed(db, ownerUid);

  if (!reason) return { reported: false };
  const reportRef = db.collection("abuse_reports").doc(`${uid}_${ownerUid}`);
  const existing = await reportRef.get();
  // A report already acted on stays as decided; a new one reopens it.
  const status = existing.exists && existing.get("status") === "blocked" ? "blocked" : "open";
  await reportRef.set({
    reporterUid: uid,
    reporterEmail: email,
    reporterName: typeof name === "string" ? name.slice(0, 200) : "",
    ownerUid,
    ownerEmail,
    ownerName,
    reason,
    details,
    status,
    createdAt: existing.exists ? existing.get("createdAt") : now,
    updatedAt: now,
  });
  return { reported: true };
}

/** Reports, newest first, with a glimpse of each reported inventory. */
async function listReports({ db, status }) {
  let query = db.collection("abuse_reports");
  if (status !== undefined && status !== "all") {
    if (!STATUSES.includes(status)) throw new HttpsError("invalid-argument", "Unknown status.");
    query = query.where("status", "==", status);
  }
  const snap = await query.orderBy("createdAt", "desc").limit(LIST_MAX).get();
  const reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const owners = new Map();
  for (const ownerUid of new Set(reports.map((r) => r.ownerUid))) {
    const [blocked, items, emails] = await Promise.all([
      db.collection("sharing_blocks").doc(ownerUid).get(),
      db.collection("users").doc(ownerUid).collection("items").limit(PREVIEW_ITEMS + 1).get(),
      sharedEmails(db, ownerUid),
    ]);
    owners.set(ownerUid, {
      blocked: blocked.exists,
      sharedWithCount: emails.length,
      itemNames: items.docs.slice(0, PREVIEW_ITEMS).map((d) => String(d.get("name") || "").slice(0, 200)),
      moreItems: items.docs.length > PREVIEW_ITEMS,
    });
  }
  const reportCounts = new Map();
  for (const r of reports) reportCounts.set(r.ownerUid, (reportCounts.get(r.ownerUid) || 0) + 1);

  return reports.map((r) => ({
    id: r.id,
    status: r.status,
    reason: r.reason,
    reasonLabel: REASONS[r.reason] || r.reason,
    details: r.details || "",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    resolvedBy: r.resolvedBy || null,
    resolvedAt: r.resolvedAt || null,
    reporter: { uid: r.reporterUid, email: r.reporterEmail, name: r.reporterName || "" },
    owner: {
      uid: r.ownerUid,
      email: r.ownerEmail,
      name: r.ownerName || "",
      reportCount: reportCounts.get(r.ownerUid),
      ...owners.get(r.ownerUid),
    },
  }));
}

// Suspends or restores all of `ownerUid`'s sharing. The recipients' index
// entries are kept on the block, so lifting it puts back exactly what the
// recipients saw, minus anyone who has since blocked the owner themselves or
// been taken off the owner's list.
async function setOwnerBlocked({ db, ownerUid, blocked, moderator, reportId, now }) {
  const blockRef = db.collection("sharing_blocks").doc(ownerUid);
  const indexRef = (email) => db.collection("share_index").doc(email).collection("owners").doc(ownerUid);
  if (blocked) {
    const earlier = await blockRef.get();
    const entries = earlier.exists ? earlier.get("entries") || [] : [];
    for (const email of await sharedEmails(db, ownerUid)) {
      const entry = await indexRef(email).get();
      if (!entry.exists) continue;
      entries.push({
        email,
        ownerEmail: entry.get("ownerEmail") || "",
        ownerName: entry.get("ownerName") || "",
        sharedAt: entry.get("sharedAt") || now,
      });
      await indexRef(email).delete();
    }
    await blockRef.set({ blockedAt: now, blockedBy: moderator, reportId, entries });
    await markIndexed(db, ownerUid);
    return;
  }
  const block = await blockRef.get();
  if (!block.exists) return;
  const stillShared = new Set(await sharedEmails(db, ownerUid));
  for (const { email, ownerEmail, ownerName, sharedAt } of block.get("entries") || []) {
    if (!stillShared.has(email)) continue;
    const own = await db.collection("share_blocks").doc(email).collection("blocked").doc(ownerUid).get();
    if (own.exists) continue;
    await indexRef(email).set({ ownerEmail, ownerName, sharedAt });
  }
  await blockRef.delete();
}

/**
 * A moderator's decision on report `reportId`: "block" suspends the owner's
 * sharing and closes every open report about them, "unblock" restores it, and
 * "dismiss" closes this report with no action.
 */
async function moderate({ db, reportId, action, moderator, now = Date.now() }) {
  if (typeof reportId !== "string" || !/^[A-Za-z0-9_-]{3,260}$/.test(reportId)) {
    throw new HttpsError("invalid-argument", "Name a report.");
  }
  const ref = db.collection("abuse_reports").doc(reportId);
  const report = await ref.get();
  if (!report.exists) throw new HttpsError("not-found", "No such report.");
  const ownerUid = report.get("ownerUid");
  const decided = { resolvedBy: moderator, resolvedAt: now, updatedAt: now };

  if (action === "dismiss") {
    await ref.set({ ...decided, status: "dismissed" }, { merge: true });
  } else if (action === "block") {
    await setOwnerBlocked({ db, ownerUid, blocked: true, moderator, reportId, now });
    const open = await db.collection("abuse_reports").where("ownerUid", "==", ownerUid).get();
    for (const d of open.docs) {
      if (d.ref.path === ref.path || d.get("status") === "open") {
        await d.ref.set({ ...decided, status: "blocked" }, { merge: true });
      }
    }
  } else if (action === "unblock") {
    await setOwnerBlocked({ db, ownerUid, blocked: false, moderator, reportId, now });
    await ref.set({ ...decided, status: "unblocked" }, { merge: true });
  } else {
    throw new HttpsError("invalid-argument", "Unknown action.");
  }
  return { status: (await ref.get()).get("status") };
}

function requireModerator(auth) {
  if (!auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  refuseGuests(auth);
  if (!isModerator(auth.token)) throw new HttpsError("permission-denied", "Only moderators can do this.");
  return lower(auth.token.email);
}

const OPTIONS = { region: "us-central1", maxInstances: 3 };

exports.blockSharedInventory = onCall(OPTIONS, async (request) => {
  const email = verifiedEmail(request.auth);
  const data = request.data || {};
  const result = await blockSharer({
    db: admin.firestore(),
    uid: request.auth.uid,
    email,
    name: request.auth.token.name,
    ownerUid: data.ownerUid,
    report: data.report || null,
  });
  console.log("blockSharedInventory", { uid: request.auth.uid, ownerUid: data.ownerUid, reported: result.reported });
  return result;
});

exports.listAbuseReports = onCall(OPTIONS, async (request) => {
  requireModerator(request.auth);
  const status = request.data && request.data.status;
  return { reports: await listReports({ db: admin.firestore(), status }) };
});

exports.moderateAbuseReport = onCall(OPTIONS, async (request) => {
  const moderator = requireModerator(request.auth);
  const { reportId, action } = request.data || {};
  const result = await moderate({ db: admin.firestore(), reportId, action, moderator });
  console.log("moderateAbuseReport", { moderator, reportId, action });
  return result;
});

Object.assign(exports, { MODERATORS, REASONS, isModerator, blockSharer, listReports, moderate });
