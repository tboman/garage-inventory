const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { refuseGuests } = require("./guest");
const { suggestFromVision } = require("./visionSuggest");

if (!admin.apps.length) admin.initializeApp();

/**
 * Hunapuka: suggests a name, notes and tags for a photo item, using Google
 * Cloud Vision (labels, web "best guess", and printed text).
 *
 * The app sends a small JPEG (about 1000px), never a Drive link or token.
 * Vision runs as this function's own service account, so there is no key.
 *
 * Each photo uses three Vision features, and each feature is free for the
 * first 1,000 photos a month per project. To keep this free, photos are
 * counted per calendar month in `vision_usage/{YYYY-MM}` (closed to clients),
 * across the project and per account, and refused past the limits.
 */
const MONTHLY_PHOTO_LIMIT = 1000;
const MONTHLY_PHOTO_LIMIT_PER_USER = 500;
// About 1.1 MB of JPEG once decoded; the app sends far less.
const MAX_IMAGE_BASE64 = 1_500_000;

let visionClient = null;
function vision() {
  // Loaded on first use so the other functions in this codebase do not pay for it.
  if (!visionClient) {
    const { ImageAnnotatorClient } = require("@google-cloud/vision");
    visionClient = new ImageAnnotatorClient();
  }
  return visionClient;
}

const monthKey = (date = new Date()) => date.toISOString().slice(0, 7);

// Counts one photo against both limits, or refuses it. Counted before the
// Vision call, so a failed call still uses up one; it cannot be abused to
// get past the limit.
async function reservePhoto(db, uid) {
  const month = db.collection("vision_usage").doc(monthKey());
  const mine = month.collection("users").doc(uid);
  await db.runTransaction(async (tx) => {
    const [monthSnap, mineSnap] = await Promise.all([tx.get(month), tx.get(mine)]);
    const total = (monthSnap.exists && monthSnap.get("count")) || 0;
    const own = (mineSnap.exists && mineSnap.get("count")) || 0;
    if (total >= MONTHLY_PHOTO_LIMIT || own >= MONTHLY_PHOTO_LIMIT_PER_USER) {
      throw new HttpsError("resource-exhausted", "Photo naming has reached this month's free limit.");
    }
    const now = admin.firestore.FieldValue.serverTimestamp();
    tx.set(month, { count: total + 1, updatedAt: now }, { merge: true });
    tx.set(mine, { count: own + 1, updatedAt: now }, { merge: true });
  });
}

exports.suggestItemName = onCall({ region: "us-central1", maxInstances: 3, memory: "512MiB" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Must be signed in.");
  }
  refuseGuests(request.auth);

  const image = request.data && request.data.image;
  const placeName = request.data && typeof request.data.placeName === "string"
    ? request.data.placeName.slice(0, 200)
    : "";
  if (typeof image !== "string" || image.length < 100 || image.length > MAX_IMAGE_BASE64 ||
      !/^[A-Za-z0-9+/=]+$/.test(image)) {
    throw new HttpsError("invalid-argument", "Send a small JPEG as base64 in `image`.");
  }

  await reservePhoto(admin.firestore(), request.auth.uid);

  let response;
  try {
    [response] = await vision().annotateImage({
      image: { content: image },
      features: [
        { type: "LABEL_DETECTION", maxResults: 15 },
        { type: "WEB_DETECTION", maxResults: 5 },
        { type: "TEXT_DETECTION" },
      ],
      imageContext: { webDetectionParams: { includeGeoResults: false } },
    });
  } catch (err) {
    console.error("suggestItemName: Vision call failed", err.message);
    throw new HttpsError("unavailable", "Could not reach Google Cloud Vision.");
  }
  if (response && response.error && response.error.message) {
    console.error("suggestItemName: Vision returned an error", response.error.message);
    throw new HttpsError("internal", "Google Cloud Vision could not read that photo.");
  }

  return suggestFromVision(response, placeName);
});

exports.monthKey = monthKey;
exports.MONTHLY_PHOTO_LIMIT = MONTHLY_PHOTO_LIMIT;
