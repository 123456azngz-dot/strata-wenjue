#!/usr/bin/env node
/**
 * Strata 问掘 — Content Integrity, Citation & Regression Test Suite
 * Zero dependencies; run with: node tests/validate-content.mjs
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(__dirname, "..", "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}\n    ${err.message}`);
  }
}

// Extract inline <script>
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, "index.html must contain an inline <script> block");
const scriptSrc = scriptMatch[1];

// Load data & pure helpers in a lightweight vm sandbox without executing DOM boot
const dataCutIdx = scriptSrc.indexOf("/* ============ ICONS ============");
assert.ok(dataCutIdx > 0, "Could not locate ICONS section boundary in script");
const dataAndStateSrc = scriptSrc.slice(0, dataCutIdx);

// Also extract DEMO_STEPS & startDemo source for inspection
const demoMatch = scriptSrc.match(/const DEMO_STEPS=\[[\s\S]*?\];/);
assert.ok(demoMatch, "Could not locate DEMO_STEPS in script");

// Syntax-check the entire inline script
test("Inline <script> has valid JavaScript syntax", () => {
  new vm.Script(scriptSrc, { filename: "index.html" });
});

// Evaluate data + sanitizeProgress in an isolated sandbox
const sandbox = {
  localStorage: {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
    removeItem(k) { this._m.delete(k); }
  },
  document: { getElementById: () => null },
  window: { scrollTo: () => {} }
};
vm.createContext(sandbox);
vm.runInContext(
  dataAndStateSrc +
    "\n;globalThis.__EXPORTS = { RARITY, CLASS, CONCEPTS, SRC, LESSON, I18N, sanitizeProgress };",
  sandbox
);
const { RARITY, CLASS, CONCEPTS, SRC, LESSON, I18N, sanitizeProgress } = sandbox.__EXPORTS;

const allArtifacts = CONCEPTS.flatMap(c => c.artifacts.map(a => ({ concept: c, artifact: a })));

console.log("\nRunning Strata content integrity & regression tests...\n");

test("Has 6 dig sites and exactly 42 knowledge artifacts", () => {
  assert.equal(CONCEPTS.length, 6, `Expected 6 dig sites, got ${CONCEPTS.length}`);
  assert.equal(allArtifacts.length, 42, `Expected 42 artifacts, got ${allArtifacts.length}`);
  const counts = Array.from(CONCEPTS, c => c.artifacts.length);
  assert.deepEqual(counts, [9, 9, 6, 6, 6, 6], `Unexpected site artifact counts: ${counts}`);
});

test("All concept IDs and artifact IDs are globally unique with sequential plates", () => {
  const conceptIds = new Set();
  const artifactIds = new Set();
  for (const c of CONCEPTS) {
    assert.ok(!conceptIds.has(c.id), `Duplicate concept id: ${c.id}`);
    conceptIds.add(c.id);
    const nums = Array.from(c.artifacts, a => Number(a.id.replace(/\D/g, "")));
    const expected = Array.from(c.artifacts, (_, i) => i + 1);
    assert.deepEqual(nums, expected, `Non-sequential plate numbers in ${c.id}: ${nums}`);
    for (const a of c.artifacts) {
      assert.ok(!artifactIds.has(a.id), `Duplicate artifact id: ${a.id}`);
      artifactIds.add(a.id);
    }
  }
});

test("Every dig site has 4 layers and every layer contains at least 1 artifact", () => {
  for (const c of CONCEPTS) {
    assert.equal(c.layers.length, 4, `${c.id} should have 4 layers`);
    for (let i = 0; i < c.layers.length; i++) {
      assert.ok(c.layers[i].en?.trim(), `${c.id} layer ${i} missing en`);
      assert.ok(c.layers[i].zh?.trim(), `${c.id} layer ${i} missing zh`);
      const arts = c.artifacts.filter(a => a.layer === i);
      assert.ok(arts.length >= 1, `${c.id} layer ${i} has no artifacts`);
    }
    for (const a of c.artifacts) {
      assert.ok(
        Number.isInteger(a.layer) && a.layer >= 0 && a.layer < c.layers.length,
        `${a.id} has invalid layer index: ${a.layer}`
      );
    }
  }
});

test("Every artifact has valid classification, rarity, and complete EN/ZH fields", () => {
  const validClasses = new Set(Object.keys(CLASS));
  const validRarities = new Set(Object.keys(RARITY));
  for (const { artifact: a } of allArtifacts) {
    assert.ok(validClasses.has(a.answer), `${a.id} invalid answer: ${a.answer}`);
    assert.ok(validRarities.has(a.rarity), `${a.id} invalid rarity: ${a.rarity}`);
    assert.equal(a.lesson, undefined, `${a.id} should not carry redundant inline lesson string`);
    for (const field of ["era", "name", "claim", "argument", "verdict"]) {
      assert.ok(a[field]?.en?.trim().length > 3, `${a.id}.${field}.en missing or too short`);
      assert.ok(a[field]?.zh?.trim().length > 1, `${a.id}.${field}.zh missing or too short`);
    }
  }
});

test("1-to-1 referential integrity between all 42 artifacts, SRC, and LESSON", () => {
  const artIds = new Set(allArtifacts.map(x => x.artifact.id));
  const srcIds = new Set(Object.keys(SRC));
  const lessonIds = new Set(Object.keys(LESSON));

  for (const id of artIds) {
    assert.ok(srcIds.has(id), `Missing SRC entry for artifact ${id}`);
    assert.ok(lessonIds.has(id), `Missing LESSON entry for artifact ${id}`);
    assert.ok(SRC[id].en?.trim().length >= 15, `SRC.${id}.en too short`);
    assert.ok(SRC[id].zh?.trim().length >= 10, `SRC.${id}.zh too short`);
    assert.ok(LESSON[id].en?.trim().length >= 15, `LESSON.${id}.en too short`);
    assert.ok(LESSON[id].zh?.trim().length >= 8, `LESSON.${id}.zh too short`);
  }
  for (const id of srcIds) {
    assert.ok(artIds.has(id), `Orphan SRC key: ${id}`);
  }
  for (const id of lessonIds) {
    assert.ok(artIds.has(id), `Orphan LESSON key: ${id}`);
  }
});

test("All 42 citations pass quality and debunked-citation regression checks", () => {
  const forbidden = [
    "Bull. Hist. Med. 75",
    "Lancet 340",
    "Nat. Rev. Microbiol. 2 (2004)",
    "Math. Intelligencer 36",
    "第欧根尼·拉尔修"
  ];
  const citationMarkerRe = /\b(1[5-9]\d{2}|20[0-2]\d)\b|Physics|Faculties|Partium|Anima|DK/;
  for (const [id, src] of Object.entries(SRC)) {
    for (const bad of forbidden) {
      assert.ok(!src.en.includes(bad), `SRC.${id}.en contains debunked reference: ${bad}`);
      assert.ok(!src.zh.includes(bad), `SRC.${id}.zh contains debunked reference: ${bad}`);
    }
    assert.ok(
      citationMarkerRe.test(src.en),
      `SRC.${id}.en lacks recognizable publication year or classical citation: ${src.en}`
    );
  }
});

test("All 42 knowledge cards have clickable, verifiable HTTPS citation links", () => {
  const forbiddenHosts = new Set(["example.com", "example.org", "localhost", "127.0.0.1"]);
  let totalLinks = 0;
  for (const [id, src] of Object.entries(SRC)) {
    assert.ok(Array.isArray(src.links) && src.links.length >= 1, `SRC.${id} must define at least 1 clickable link`);
    const seenUrls = new Set();
    for (const lk of src.links) {
      assert.ok(lk && typeof lk === "object", `SRC.${id} link entry must be an object`);
      assert.ok(lk.label?.en?.trim().length >= 3, `SRC.${id} link missing label.en`);
      assert.ok(lk.label?.zh?.trim().length >= 2, `SRC.${id} link missing label.zh`);
      assert.equal(typeof lk.url, "string", `SRC.${id} link url must be string`);
      let parsed;
      try {
        parsed = new URL(lk.url);
      } catch {
        assert.fail(`SRC.${id} has malformed URL: ${lk.url}`);
      }
      assert.equal(parsed.protocol, "https:", `SRC.${id} URL must use https: ${lk.url}`);
      assert.ok(parsed.hostname.includes("."), `SRC.${id} URL has invalid hostname: ${lk.url}`);
      assert.ok(!forbiddenHosts.has(parsed.hostname), `SRC.${id} uses placeholder host: ${lk.url}`);
      assert.ok(!seenUrls.has(lk.url), `SRC.${id} has duplicate URL: ${lk.url}`);
      seenUrls.add(lk.url);
      totalLinks++;
    }
  }
  assert.ok(totalLinks >= 42, `Expected at least 42 citation links, got ${totalLinks}`);
  assert.ok(scriptSrc.includes("srcLinksHTML(SRC[a.id])"), "openArtifact must render clickable citation links");
  assert.ok(scriptSrc.includes('target="_blank" rel="noopener noreferrer"'), "External citation links must open safely in a new tab");
});

test("No untranslated placeholders or stray English words in Chinese text", () => {
  const badZh = /\b(TODO|TBD|FIXME|grotesque|settle)\b/i;
  for (const { artifact: a } of allArtifacts) {
    for (const f of ["era", "name", "claim", "argument", "verdict"]) {
      assert.ok(!badZh.test(a[f].zh), `Untranslated token in ${a.id}.${f}.zh: ${a[f].zh}`);
    }
  }
  assert.ok(!badZh.test(demoMatch[0]), "Untranslated token in DEMO_STEPS");
});

test("All HTML data-i attributes exist in I18N and all I18N keys support EN and ZH", () => {
  const keys = [...html.matchAll(/data-i="([^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 0, "Expected data-i attributes in HTML");
  for (const k of keys) {
    assert.ok(Object.prototype.hasOwnProperty.call(I18N, k), `Missing I18N key for data-i="${k}"`);
  }
  for (const [k, v] of Object.entries(I18N)) {
    if (typeof v === "function") {
      for (const l of ["en", "zh"]) {
        const res = v.length === 3 ? v(1, 9, l) : v.length === 2 ? v("X", l) : v(l);
        assert.ok(typeof res === "string" && res.trim().length > 0, `I18N.${k}(${l}) returned empty`);
      }
    } else {
      assert.ok(v.en?.trim().length > 0, `I18N.${k}.en missing`);
      assert.ok(v.zh?.trim().length > 0, `I18N.${k}.zh missing`);
    }
  }
});

test("Demo configuration references valid artifacts and does not pre-dig locked layers", () => {
  const disease = CONCEPTS.find(c => c.id === "disease");
  const startDemoMatch = scriptSrc.match(/function startDemo\(\)\{[\s\S]*?dug:\{([^}]*)\}/);
  assert.ok(startDemoMatch, "Could not parse startDemo initial dug map");
  const preDugIds = [...startDemoMatch[1].matchAll(/([a-z]\d+):/g)].map(m => m[1]);
  assert.ok(preDugIds.length > 0, "startDemo should pre-dig layer 0 artifacts");
  const diseaseMap = new Map(disease.artifacts.map(a => [a.id, a]));
  for (const id of preDugIds) {
    assert.ok(diseaseMap.has(id), `startDemo references unknown artifact ${id}`);
    assert.ok(
      diseaseMap.get(id).layer <= 1,
      `startDemo pre-dug artifact ${id} in locked layer ${diseaseMap.get(id).layer}`
    );
  }
});

test("sanitizeProgress rejects non-objects, corrupt envelopes, and all-invalid payloads", () => {
  for (const bad of [null, undefined, "string", 123, true, [], new Date()]) {
    const r = sanitizeProgress(bad);
    assert.equal(r.ok, false, `Should reject ${String(bad)}`);
    assert.equal(r.reason, "invalid_type");
  }

  // Corrupt or spoofed envelopes must not wipe progress
  const badEnvelopes = [
    { app: "strata-wenjue" },
    { app: "strata-wenjue", progress: null },
    { app: "strata-wenjue", progress: "garbage" },
    { app: "strata-wenjue", progress: [] },
    { app: "other-app", version: 1, progress: {} },
    { app: "strata-wenjue", version: 2, progress: {} },
    { app: "strata-wenjue", version: "1", progress: {} },
    { version: 1, progress: 42 }
  ];
  for (const env of badEnvelopes) {
    const r = sanitizeProgress(env);
    assert.equal(r.ok, false, `Should reject envelope ${JSON.stringify(env)}`);
    assert.equal(r.reason, "invalid_envelope");
  }

  // Non-empty payloads with zero valid records must be rejected
  const allInvalid = [
    { foo: "bar" },
    { disease: "not-an-object" },
    { disease: { dug: [] } },
    { disease: { dug: { d1: "INVALID", fake99: "load", d2: 123 } } },
    { app: "strata-wenjue", version: 1, progress: { disease: { dug: { d1: "WRONG" } } } }
  ];
  for (const payload of allInvalid) {
    const r = sanitizeProgress(payload);
    assert.equal(r.ok, false, `Should reject all-invalid payload ${JSON.stringify(payload)}`);
    assert.equal(r.reason, "no_valid_records");
    assert.ok(r.skipped > 0, `Expected skipped > 0 for ${JSON.stringify(payload)}`);
  }
});

test("sanitizeProgress distinguishes empty backups, partial corruption, and prototype-key attacks", () => {
  for (const emptyPayload of [
    {},
    { app: "strata-wenjue", version: 1, progress: {} },
    { disease: { dug: {} } }
  ]) {
    const r = sanitizeProgress(emptyPayload);
    assert.equal(r.ok, true);
    assert.equal(r.count, 0);
    assert.equal(r.skipped, 0);
    assert.equal(r.reason, "empty");
  }

  const partial = sanitizeProgress({
    app: "strata-wenjue",
    version: 1,
    progress: {
      disease: { dug: { d1: "superseded", d2: "invalid_class", fake99: "load", d3: null } },
      atom: "corrupt-site",
      unknownSite: { dug: { x1: "load" } }
    }
  });
  assert.equal(partial.ok, true);
  assert.equal(partial.reason, "ok");
  assert.equal(partial.count, 1);
  assert.equal(partial.skipped, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(partial.data)), { disease: { dug: { d1: "superseded" } } });

  // Prototype pollution / special property keys
  const protoAttack = JSON.parse(
    '{"__proto__":{"polluted":true},"disease":{"dug":{"__proto__":"load","constructor":"load","toString":"load","d1":"superseded"}}}'
  );
  const protoRes = sanitizeProgress(protoAttack);
  assert.equal(protoRes.ok, true);
  assert.equal(protoRes.count, 1);
  assert.equal(protoRes.skipped, 4);
  assert.equal(({}).polluted, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(protoRes.data)), { disease: { dug: { d1: "superseded" } } });

  // Verify #importFile file-level guards exist in index.html
  assert.ok(scriptSrc.includes("MAX_IMPORT_BYTES"), "Import handler must enforce max file size");
  assert.ok(scriptSrc.includes("reader.onerror"), "Import handler must handle FileReader errors");
  assert.ok(scriptSrc.includes("\\uFEFF"), "Import handler must strip UTF-8 BOM");
  assert.ok(scriptSrc.includes("importEmptyKeepToast"), "Import handler must avoid wiping progress on empty backup");
  assert.ok(scriptSrc.includes("importPartialToast"), "Import handler must report skipped invalid records");
  assert.ok(scriptSrc.includes("if(!file||demo)return"), "Import handler must block imports in demo mode");
});

test("Accessibility landmarks and modal dialog semantics are present in HTML", () => {
  const mainCount = (html.match(/<main\b/g) || []).length;
  assert.equal(mainCount, 1, `Expected 1 <main> landmark, found ${mainCount}`);
  assert.ok(html.includes('role="dialog"'), "Modal must have role=dialog");
  assert.ok(html.includes('aria-modal="true"'), "Modal must have aria-modal=true");
  assert.ok(html.includes('aria-labelledby="sheetTitle"'), "Modal must have aria-labelledby=sheetTitle");
  assert.ok(html.includes('id="importFile"'), "Progress import file input must exist");
  assert.ok(html.includes('role="img"'), "Share card canvas must have role=img");
});

console.log(`\nResult: ${passed} passed, ${failed} failed.\n`);
process.exit(failed > 0 ? 1 : 0);
