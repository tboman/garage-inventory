const test = require("node:test");
const assert = require("node:assert/strict");
const { suggestFromVision, usableGuess } = require("../src/visionSuggest");

const labels = (...pairs) => pairs.map(([description, score]) => ({ description, score }));

test("the best guess names the photo, confident labels become tags", () => {
  const out = suggestFromVision({
    labelAnnotations: labels(["Glove", 0.95], ["Textile", 0.93], ["Woolen", 0.82], ["Winter", 0.74], ["Sports gear", 0.6]),
    webDetection: { bestGuessLabels: [{ label: "ski gloves" }] },
  }, "Winter bin");
  assert.deepEqual(out, { name: "Ski gloves", description: "", tags: ["glove", "woolen", "winter"] });
});

test("without a usable guess, the strongest specific label is the name", () => {
  const out = suggestFromVision({
    labelAnnotations: labels(["Rectangle", 0.97], ["Extension cord", 0.88], ["Cable", 0.8]),
    webDetection: { bestGuessLabels: [{ label: "2019" }] },
  });
  assert.equal(out.name, "Extension cord");
  assert.deepEqual(out.tags, ["cable"]);
});

test("printed text goes in the notes, trimmed", () => {
  const out = suggestFromVision({
    labelAnnotations: labels(["Box", 0.9]),
    fullTextAnnotation: { text: "XMAS\nLIGHTS   outdoor" },
  });
  assert.equal(out.description, "Text on it: “XMAS LIGHTS outdoor”");
});

test("nothing recognisable gives no name, so the app keeps \"photo N\"", () => {
  assert.deepEqual(suggestFromVision({ labelAnnotations: labels(["Textile", 0.9], ["Thing", 0.3]) }),
    { name: null, description: "", tags: [] });
  assert.deepEqual(suggestFromVision(undefined), { name: null, description: "", tags: [] });
});

test("a guess that is a colour, a year, a web title or the place itself is ignored", () => {
  assert.equal(usableGuess("blue"), false);
  assert.equal(usableGuess("1998"), false);
  assert.equal(usableGuess("free stock photo of gloves"), false);
  assert.equal(usableGuess("winter bin", "Winter bin"), false);
  assert.equal(usableGuess("makita drill"), true);
});
