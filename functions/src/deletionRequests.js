const crypto = require("crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { isModerator, MODERATORS } = require("./moderation");
const { refuseGuests } = require("./guest");
const { deleteAccountData, BUCKET_NAME } = require("./deleteAccount");

if (!admin.apps.length) admin.initializeApp();

/**
 * hunapuka.com/delete-account → Ask Us to Delete It. Anyone, signed in or
 * not, can ask for the account that uses an email address to be deleted. The
 * request lands in account_deletion_requests/{email} and shows in the
 * moderators' Moderation tab (Account Deletion), where a moderator deletes the
 * account by hand with the same deleteAccountData that Settings uses, or
 * dismisses the request.
 *
 * A request made while signed in to that same verified address is marked
 * `verified`. Anyone else's could be someone asking to delete another
 * person's account, so moderators confirm with the address first; the page
 * says so. The answer is the same whether or not an account exists, so the
 * form cannot be used to find out who uses HunaPuka.
 *
 * Requests and the per-address counts are closed to clients (firestore.rules'
 * default deny). Handled requests stay as the record that the deletion was
 * done (the privacy policy says so).
 */

const COLLECTION = "account_deletion_requests";
const IP_COLLECTION = "account_deletion_ip";
const NOTE_MAX = 1000;
const PER_IP_PER_HOUR = 5;
const STATUSES = ["open", "deleted", "dismissed"];
const LIST_MAX = 200;
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

const lower = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const hash = (v) => crypto.createHash("sha256").update(String(v)).digest("hex").slice(0, 32);

/**
 * Files or refreshes the request for `email`. `auth` is the caller's Firebase
 * auth, if signed in; `ip` their address, for the hourly limit.
 */
async function fileRequest({ db, email, note, auth, ip, now = Date.now() }) {
  const address = lower(email);
  if (!EMAIL.test(address) || address.length > 254) {
    throw new HttpsError("invalid-argument", "Enter the email address you use with HunaPuka.");
  }
  if (note !== undefined && note !== null && typeof note !== "string") {
    throw new HttpsError("invalid-argument", "The note must be text.");
  }
  const text = (note || "").trim();
  if (text.length > NOTE_MAX) {
    throw new HttpsError("invalid-argument", `Keep the note under ${NOTE_MAX} characters.`);
  }

  const hour = Math.floor(now / 3600000);
  const counter = db.collection(IP_COLLECTION).doc(`${hash(ip || "unknown")}_${hour}`);
  const counted = await counter.get();
  const count = counted.exists ? counted.get("count") || 0 : 0;
  if (count >= PER_IP_PER_HOUR) {
    throw new HttpsError("resource-exhausted", "Too many requests from here. Try again in an hour.");
  }
  await counter.set({ count: count + 1, expires_at: (hour + 2) * 3600000 });

  const signedIn = auth && auth.token && auth.token.firebase && auth.token.firebase.sign_in_provider !== "custom";
  const verified = Boolean(signedIn && auth.token.email_verified === true && lower(auth.token.email) === address);

  const ref = db.collection(COLLECTION).doc(address);
  const before = await ref.get();
  const open = before.exists && before.get("status") === "open";
  await ref.set({
    email: address,
    note: text,
    status: "open",
    createdAt: open ? before.get("createdAt") : now,
    updatedAt: now,
    requestCount: (open ? before.get("requestCount") || 1 : 0) + 1,
    // Once verified, a later unverified request does not undo it.
    verified: verified || Boolean(open && before.get("verified")),
    requesterUid: verified ? auth.uid : open ? before.get("requesterUid") || null : null,
    resolvedBy: null,
    resolvedAt: null,
    result: null,
  });
  return { received: true, verified };
}

// The HunaPuka account that uses `email`, if any, for the moderator's view.
async function accountFor(auth, email) {
  try {
    const u = await auth.getUserByEmail(email);
    return {
      uid: u.uid,
      name: u.displayName || null,
      emailVerified: Boolean(u.emailVerified),
      createdAt: u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : null,
      lastSignInAt: u.metadata && u.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : null,
    };
  } catch (err) {
    if (err && err.code === "auth/user-not-found") return null;
    throw err;
  }
}

async function listRequests({ db, auth, status }) {
  if (status !== "all" && !STATUSES.includes(status)) {
    throw new HttpsError("invalid-argument", "Unknown status.");
  }
  let query = db.collection(COLLECTION);
  if (status !== "all") query = query.where("status", "==", status);
  const snap = await query.orderBy("updatedAt", "desc").limit(LIST_MAX).get();
  return Promise.all(
    snap.docs.map(async (d) => {
      const r = d.data();
      return {
        id: d.id,
        email: r.email,
        note: r.note || "",
        status: r.status,
        verified: Boolean(r.verified),
        requestCount: r.requestCount || 1,
        createdAt: r.createdAt || null,
        updatedAt: r.updatedAt || null,
        resolvedBy: r.resolvedBy || null,
        resolvedAt: r.resolvedAt || null,
        result: r.result || null,
        // Only open requests are looked up; a handled one names what happened.
        account: r.status === "open" ? await accountFor(auth, r.email) : null,
      };
    }),
  );
}

/**
 * action 'delete': deletes the account that uses the request's address, the
 * way Settings → Delete Account does. 'dismiss': closes it without deleting.
 */
async function resolveRequest({ db, auth, bucket, requestId, action, moderator, now = Date.now(), deleteAccount = deleteAccountData }) {
  const id = lower(requestId);
  if (!EMAIL.test(id)) throw new HttpsError("invalid-argument", "Name a request.");
  const ref = db.collection(COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "No such request.");
  if (snap.get("status") !== "open") throw new HttpsError("failed-precondition", "This request is already handled.");

  if (action === "dismiss") {
    await ref.set({ status: "dismissed", resolvedBy: moderator, resolvedAt: now, result: null }, { merge: true });
    return { status: "dismissed" };
  }
  if (action !== "delete") throw new HttpsError("invalid-argument", "Unknown action.");

  const account = await accountFor(auth, id);
  if (!account) {
    throw new HttpsError("not-found", "No HunaPuka account uses this address. Dismiss the request instead.");
  }
  if (MODERATORS.includes(id)) {
    throw new HttpsError("failed-precondition", "A moderator account can only be deleted from its own Settings.");
  }
  const { signInKept } = await deleteAccount({ db, bucket, auth, uid: account.uid, email: id });
  const result = signInKept ? "deleted-signin-kept" : "deleted";
  await ref.set({ status: "deleted", resolvedBy: moderator, resolvedAt: now, result, deletedUid: account.uid }, { merge: true });
  return { status: "deleted", signInKept };
}

function requireModerator(auth) {
  if (!auth) throw new HttpsError("unauthenticated", "Must be signed in.");
  refuseGuests(auth);
  if (!isModerator(auth.token)) throw new HttpsError("permission-denied", "Only moderators can do this.");
  return lower(auth.token.email);
}

exports.requestAccountDeletion = onCall({ region: "us-central1", maxInstances: 3 }, async (request) => {
  const data = request.data || {};
  const ip = request.rawRequest && request.rawRequest.ip;
  const result = await fileRequest({ db: admin.firestore(), email: data.email, note: data.note, auth: request.auth, ip });
  console.log("requestAccountDeletion", { verified: result.verified });
  return result;
});

exports.listDeletionRequests = onCall({ region: "us-central1", maxInstances: 3 }, async (request) => {
  requireModerator(request.auth);
  const status = (request.data && request.data.status) || "open";
  return { requests: await listRequests({ db: admin.firestore(), auth: admin.auth(), status }) };
});

exports.resolveDeletionRequest = onCall(
  { region: "us-central1", maxInstances: 3, timeoutSeconds: 540, memory: "512MiB" },
  async (request) => {
    const moderator = requireModerator(request.auth);
    const { requestId, action } = request.data || {};
    try {
      const result = await resolveRequest({
        db: admin.firestore(),
        auth: admin.auth(),
        bucket: admin.storage().bucket(BUCKET_NAME),
        requestId,
        action,
        moderator,
      });
      console.log("resolveDeletionRequest", { moderator, action, status: result.status });
      return result;
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      console.error("resolveDeletionRequest: failed", { moderator, message: err.message });
      throw new HttpsError("internal", "The account could not be fully deleted. Try again.");
    }
  },
);

Object.assign(exports, { fileRequest, listRequests, resolveRequest, NOTE_MAX, PER_IP_PER_HOUR });
