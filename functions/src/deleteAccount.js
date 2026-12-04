const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { refuseGuests } = require("./guest");

if (!admin.apps.length) admin.initializeApp();

/**
 * Hunapuka: Settings → Delete Account. Deletes everything HunaPuka keeps for
 * the person, then their sign-in.
 *
 * What goes:
 * - their items and share list (users/{uid}/items, users/{uid}/sharing), and
 *   the entries their shares wrote under other people's addresses (share_index)
 * - uploaded profile pictures (Storage avatars/{uid}/)
 * - AI agent connections to hunapuka.com: grants, tokens, codes, web sessions
 * - photo naming counts (vision_usage/{month}/users/{uid})
 * - reports they filed about inventories shared with them (abuse_reports),
 *   and the inventories they blocked (share_blocks/{email}). Reports about
 *   them, and a moderator's suspension of their sharing (sharing_blocks), are
 *   moderation records and stay.
 * - the Firebase Auth account, unless the same sign-in is still in use on
 *   storageloot.shop or the nursery site (listings, groups, conversations, a
 *   linked eBay account). Those sites share this Firebase project and its
 *   sign-in; deleting it would strand their data, so it stays and the person
 *   is told so.
 *
 * Item photos are in the person's own Google Drive (the HunaPuka folder) and
 * are not touched; the app only has drive.file access and they are the
 * person's files.
 */

const CONFIRM_WORD = "DELETE";
const PAGE = 300;

// hunapuka.com Poppy records that carry the person's uid.
const AGENT_RECORDS = [
  "poppy_grants",
  "poppy_access_tokens",
  "poppy_codes",
  "poppy_device_codes",
  "poppy_web_sessions",
];

// Signs that the same sign-in is used on the other sites in this project.
const OTHER_SITE_USES = [
  ["listings", "sellerId", "=="],
  ["groups", "ownerId", "=="],
  ["nursery_listings", "sellerId", "=="],
  ["nursery_groups", "ownerId", "=="],
  ["conversations", "participants", "array-contains"],
];

// Deletes every document a query matches, a page at a time.
async function deleteMatching(db, query) {
  for (;;) {
    const snap = await query.limit(PAGE).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    if (snap.size < PAGE) return;
  }
}

async function usedElsewhere(db, uid) {
  for (const [name, field, op] of OTHER_SITE_USES) {
    const snap = await db.collection(name).where(field, op, uid).limit(1).get();
    if (!snap.empty) return true;
  }
  const ebay = await db.collection("users").doc(uid).collection("integrations").limit(1).get();
  return !ebay.empty;
}

/**
 * Does the deleting. `db` is Firestore, `bucket` the Storage bucket, `auth`
 * Firebase Auth (admin). Returns { signInKept }.
 */
async function deleteAccountData({ db, bucket, auth, uid, email }) {
  // Agents first, so nothing writes to the inventory while it is going.
  for (const name of AGENT_RECORDS) {
    await deleteMatching(db, db.collection(name).where("uid", "==", uid));
  }
  await db.collection("poppy_device_attempts").doc(uid).delete();

  // The entries this person's shares wrote under each recipient's address.
  const userRef = db.collection("users").doc(uid);
  const config = await userRef.collection("sharing").doc("config").get();
  const emails = config.exists && Array.isArray(config.get("emails")) ? config.get("emails") : [];
  for (const email of emails) {
    if (typeof email === "string" && email) {
      await db.collection("share_index").doc(email).collection("owners").doc(uid).delete();
    }
  }

  await db.recursiveDelete(userRef.collection("items"));
  await db.recursiveDelete(userRef.collection("sharing"));

  await bucket.deleteFiles({ prefix: `avatars/${uid}/` });

  await deleteMatching(db, db.collection("abuse_reports").where("reporterUid", "==", uid));
  if (typeof email === "string" && email) {
    await db.recursiveDelete(db.collection("share_blocks").doc(email.toLowerCase()));
  }

  const months = await db.collection("vision_usage").listDocuments();
  for (const month of months) {
    await month.collection("users").doc(uid).delete();
  }

  if (await usedElsewhere(db, uid)) {
    return { signInKept: true };
  }

  await db.recursiveDelete(userRef);
  try {
    await auth.deleteUser(uid);
  } catch (err) {
    if (!err || err.code !== "auth/user-not-found") throw err;
  }
  return { signInKept: false };
}

const BUCKET_NAME = "hunapuka-34ce6.firebasestorage.app";

exports.deleteHunapukaAccount = onCall(
  { region: "us-central1", maxInstances: 3, timeoutSeconds: 540, memory: "512MiB" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Must be signed in.");
    }
    refuseGuests(request.auth);
    if (!request.data || request.data.confirm !== CONFIRM_WORD) {
      throw new HttpsError("invalid-argument", `Type ${CONFIRM_WORD} to confirm.`);
    }

    const uid = request.auth.uid;
    try {
      const result = await deleteAccountData({
        db: admin.firestore(),
        bucket: admin.storage().bucket(BUCKET_NAME),
        auth: admin.auth(),
        uid,
        email: request.auth.token.email_verified === true ? request.auth.token.email : null,
      });
      console.log("deleteHunapukaAccount: done", { uid, signInKept: result.signInKept });
      return result;
    } catch (err) {
      console.error("deleteHunapukaAccount: failed", { uid, message: err.message });
      throw new HttpsError("internal", "The account could not be fully deleted. Try again, or email hunapuka@xentranet.com.");
    }
  },
);

exports.deleteAccountData = deleteAccountData;
exports.BUCKET_NAME = BUCKET_NAME;
exports.CONFIRM_WORD = CONFIRM_WORD;
