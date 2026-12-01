/**
 * Turns a Cloud Vision answer into a suggested name, notes and tags for a
 * Hunapuka photo item. No network here, so it can be tested on its own.
 *
 * Name: Vision's "best guess" for the photo when it has one, else the
 * strongest label that says what the thing is rather than what it is made of
 * or looks like. Tags: the next few confident labels. Notes: printed text
 * found in the photo, such as a brand or a box label.
 */

// Labels that describe a photo's surface, colour or shape rather than the thing in it.
const GENERIC = new Set([
  "textile", "material property", "rectangle", "font", "pattern", "wood", "metal", "plastic",
  "tints and shades", "electric blue", "magenta", "darkness", "close-up", "macro photography",
  "still life photography", "photography", "snapshot", "circle", "line", "parallel", "symmetry",
  "transparency", "room", "floor", "flooring", "table", "shelf", "shelving", "wall", "event",
  "art", "visual arts", "graphics", "illustration", "brand", "logo", "label", "paper", "liquid",
  "fluid", "composite material", "aqua", "azure", "beige", "black", "white", "grey", "gray",
  "red", "blue", "green", "yellow", "orange", "purple", "pink", "brown", "silver", "gold",
  "cobalt blue", "carmine", "monochrome", "monochrome photography", "black-and-white", "darkness",
  "hardwood", "wood stain", "plank", "triangle", "square", "number", "auto part", "household supply",
  "gadget", "space", "night", "sky", "fun", "leisure", "recreation", "image", "photograph",
]);

const NAME_MIN_SCORE = 0.6;
const TAG_MIN_SCORE = 0.7;
const MAX_TAGS = 5;
const MAX_NOTE = 120;

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const isGeneric = (s) => GENERIC.has(s.toLowerCase());

// A best guess is worth using when it is a short phrase of words, not a
// colour, a year, a file name or a web page title.
function usableGuess(label, placeName) {
  const s = clean(label);
  if (s.length < 3 || s.length > 40) return false;
  if (!/[a-z]/i.test(s) || /^[0-9\s.-]+$/.test(s)) return false;
  if (/https?:|www\.|\.(jpe?g|png|com)\b|stock|photo|image|wallpaper|clipart/i.test(s)) return false;
  if (isGeneric(s)) return false;
  if (placeName && s.toLowerCase() === clean(placeName).toLowerCase()) return false;
  return true;
}

function suggestFromVision(response, placeName = "") {
  const res = response || {};
  const labels = (res.labelAnnotations || [])
    .map((l) => ({ text: clean(l.description), score: Number(l.score) || 0 }))
    .filter((l) => l.text && !isGeneric(l.text))
    .sort((a, b) => b.score - a.score);

  const guesses = ((res.webDetection && res.webDetection.bestGuessLabels) || [])
    .map((g) => clean(g.label))
    .filter((g) => usableGuess(g, placeName));

  let name = null;
  if (guesses.length > 0) name = guesses[0];
  else {
    const top = labels.find((l) => l.score >= NAME_MIN_SCORE);
    if (top) name = top.text;
  }
  name = name ? capitalize(name).slice(0, 60) : null;

  const nameKey = name ? name.toLowerCase() : "";
  const seen = new Set();
  const tags = [];
  for (const l of labels) {
    if (l.score < TAG_MIN_SCORE || tags.length >= MAX_TAGS) continue;
    const tag = l.text.toLowerCase().slice(0, 40);
    if (tag === nameKey || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }

  const fullText = clean(
    (res.fullTextAnnotation && res.fullTextAnnotation.text) ||
      (res.textAnnotations && res.textAnnotations[0] && res.textAnnotations[0].description),
  );
  let description = "";
  if (fullText.length >= 3 && /[a-z]{2}/i.test(fullText)) {
    const text = fullText.length > MAX_NOTE ? `${fullText.slice(0, MAX_NOTE - 1).trim()}…` : fullText;
    description = `Text on it: “${text}”`;
  }

  return { name, description, tags };
}

module.exports = { suggestFromVision, usableGuess };
