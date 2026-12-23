import test from "node:test";
import assert from "node:assert/strict";
import { loadAppData } from "./helpers/load-app.mjs";

const { MAX_IMPORT_BYTES, isPlainObject, sanitizeProgress, parseProgressImport } = loadAppData();

test("isPlainObject accepts plain and null-prototype objects across realms and rejects built-ins", () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject(Object.create(null)), true);
  assert.equal(isPlainObject(null), false);
  assert.equal(isPlainObject(undefined), false);
  assert.equal(isPlainObject([]), false);
  assert.equal(isPlainObject(new Date()), false);
  assert.equal(isPlainObject(new Map()), false);
  assert.equal(isPlainObject(/abc/), false);
  assert.equal(isPlainObject("text"), false);
  assert.equal(isPlainObject(42), false);
  class Custom {}
  assert.equal(isPlainObject(new Custom()), false);
});

test("sanitizeProgress rejects non-object inputs", () => {
  for (const input of [null, undefined, "", "{}", 0, 123, true, false, [], [1, 2], new Date()]) {
    const res = sanitizeProgress(input);
    assert.equal(res.ok, false);
    assert.equal(res.reason, "invalid_type");
    assert.equal(res.count, 0);
  }
});

test("sanitizeProgress strictly validates Strata backup envelopes and rejects foreign/spoofed envelopes", () => {
  const invalidEnvelopes = [
    { app: "strata-wenjue" },
    { app: "strata-wenjue", version: 1 },
    { app: "strata-wenjue", version: 1, progress: null },
    { app: "strata-wenjue", version: 1, progress: "corrupt" },
    { app: "strata-wenjue", version: 1, progress: [] },
    { app: "other-app", version: 1, progress: {} },
    { app: "strata-wenjue", version: 2, progress: {} },
    { app: "strata-wenjue", version: 0, progress: {} },
    { app: "strata-wenjue", version: 1.5, progress: {} },
    { app: "strata-wenjue", version: "1", progress: {} },
    // Foreign JSON that happens to contain progress/version/exportedAt without app:"strata-wenjue"
    { progress: {} },
    { version: 1, progress: {} },
    { exportedAt: "2026-01-01T00:00:00Z", progress: {} },
    { progress: { disease: { dug: { d1: "superseded" } } } }
  ];

  for (const env of invalidEnvelopes) {
    const res = sanitizeProgress(env);
    assert.equal(res.ok, false, `Expected failure for ${JSON.stringify(env)}`);
    assert.equal(res.reason, "invalid_envelope");
    assert.equal(res.count, 0);
  }
});

test("sanitizeProgress rejects non-empty payloads whose entries are all invalid", () => {
  const allBad = [
    { foo: "bar" },
    { disease: null },
    { disease: "bad" },
    { disease: { dug: null } },
    { disease: { dug: [] } },
    { disease: { dug: { d1: "INVALID", d2: 99, fake1: "load" } } },
    { app: "strata-wenjue", version: 1, progress: { disease: { dug: { d1: "NOPE" } } } },
    { app: "strata-wenjue", version: 1, progress: { unknown: { dug: { x1: "load" } } } }
  ];
  for (const payload of allBad) {
    const res = sanitizeProgress(payload);
    assert.equal(res.ok, false, `Expected rejection for ${JSON.stringify(payload)}`);
    assert.equal(res.reason, "no_valid_records");
    assert.ok(res.skipped > 0);
  }
});

test("sanitizeProgress distinguishes valid empty backups from corrupt data", () => {
  for (const empty of [
    {},
    { app: "strata-wenjue", version: 1, progress: {} },
    { app: "strata-wenjue", version: 1, progress: { disease: { dug: {} } } },
    { disease: { dug: {} } }
  ]) {
    const res = sanitizeProgress(empty);
    assert.equal(res.ok, true);
    assert.equal(res.reason, "empty");
    assert.equal(res.count, 0);
    assert.equal(res.skipped, 0);
  }
});

test("sanitizeProgress salvages valid records from partially corrupt backups and counts skipped items", () => {
  const res = sanitizeProgress({
    app: "strata-wenjue",
    version: 1,
    exportedAt: "2026-12-23T00:00:00.000Z",
    lang: "zh",
    progress: {
      disease: { dug: { d1: "superseded", d2: "partial", d3: "bad_class", d99: "load", d4: 123 } },
      atom: { dug: { a1: "partial" } },
      mind: "corrupted-site",
      earth: { dug: ["not", "an", "object"] },
      bogusSite: { dug: { z1: "load" } }
    }
  });
  assert.equal(res.ok, true);
  assert.equal(res.reason, "ok");
  assert.equal(res.count, 3);
  assert.equal(res.skipped, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(res.data)), {
    disease: { dug: { d1: "superseded", d2: "partial" } },
    atom: { dug: { a1: "partial" } }
  });
});

test("sanitizeProgress defends against prototype pollution keys", () => {
  const payload = JSON.parse(
    '{"__proto__":{"polluted":true},"constructor":{"prototype":{"pwned":true}},"disease":{"dug":{"__proto__":"load","constructor":"load","toString":"load","valueOf":"load","d1":"superseded"}}}'
  );
  const res = sanitizeProgress(payload);
  assert.equal(res.ok, true);
  assert.equal(res.count, 1);
  assert.equal(res.skipped, 6);
  assert.equal(({}).polluted, undefined);
  assert.equal(({}).pwned, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(res.data)), {
    disease: { dug: { d1: "superseded" } }
  });
});

test("parseProgressImport handles BOM, empty files, malformed JSON, oversized strings, and round-trips", () => {
  assert.equal(parseProgressImport(null).reason, "invalid_type");
  assert.equal(parseProgressImport("").reason, "empty_file");
  assert.equal(parseProgressImport("   \n\t  ").reason, "empty_file");
  assert.equal(parseProgressImport("\uFEFF   ").reason, "empty_file");
  assert.equal(parseProgressImport("{not valid json").reason, "invalid_json");
  assert.equal(parseProgressImport("x".repeat(MAX_IMPORT_BYTES + 1)).reason, "too_large");

  const validEnvelope = JSON.stringify({
    app: "strata-wenjue",
    version: 1,
    exportedAt: "2026-12-23T12:00:00.000Z",
    lang: "en",
    progress: {
      infinity: { dug: { i1: "partial", i6: "load" } }
    }
  });

  // UTF-8 BOM prefixed valid export
  const bomRes = parseProgressImport(`\uFEFF  ${validEnvelope}\n`);
  assert.equal(bomRes.ok, true);
  assert.equal(bomRes.reason, "ok");
  assert.equal(bomRes.count, 2);
  assert.equal(bomRes.skipped, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(bomRes.data)), {
    infinity: { dug: { i1: "partial", i6: "load" } }
  });
});
