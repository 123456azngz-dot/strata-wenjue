import test from "node:test";
import assert from "node:assert/strict";
import { loadAppData, loadAppRuntime } from "./helpers/load-app.mjs";

const { CONCEPTS, SRC, LESSON } = loadAppData();
const allArtifacts = CONCEPTS.flatMap(c => c.artifacts);
const byId = new Map(allArtifacts.map(a => [a.id, a]));

const ALLOWED_DOMAINS = new Set([
  "archive.org",
  "arxiv.org",
  "classics.mit.edu",
  "doi.org",
  "gallica.bnf.fr",
  "library.si.edu",
  "plato.stanford.edu",
  "pmc.ncbi.nlm.nih.gov",
  "press.uchicago.edu",
  "psychclassics.yorku.ca",
  "pubmed.ncbi.nlm.nih.gov",
  "pubs.geoscienceworld.org",
  "www.cambridge.org",
  "www.gutenberg.org",
  "www.jameslindlibrary.org",
  "www.manchesterhive.com",
  "www.rki.de"
]);

test("all 42 artifacts have complete bilingual SRC entries with authoritative HTTPS links", () => {
  assert.equal(allArtifacts.length, 42);
  assert.equal(Object.keys(SRC).length, 42);

  let totalLinks = 0;
  for (const a of allArtifacts) {
    const src = SRC[a.id];
    assert.ok(src, `Missing SRC for ${a.id}`);
    assert.ok(src.en.trim().length >= 20, `SRC.${a.id}.en too short`);
    assert.ok(src.zh.trim().length >= 12, `SRC.${a.id}.zh too short`);
    assert.ok(Array.isArray(src.links) && src.links.length >= 1, `SRC.${a.id} needs >= 1 link`);

    const seen = new Set();
    for (const lk of src.links) {
      assert.ok(lk.label?.en?.trim().length >= 3, `SRC.${a.id} link missing en label`);
      assert.ok(lk.label?.zh?.trim().length >= 2, `SRC.${a.id} link missing zh label`);
      const u = new URL(lk.url);
      assert.equal(u.protocol, "https:", `SRC.${a.id} must use https: ${lk.url}`);
      assert.ok(
        ALLOWED_DOMAINS.has(u.hostname),
        `SRC.${a.id} uses unverified domain ${u.hostname}: ${lk.url}`
      );
      if (u.hostname === "doi.org") {
        assert.match(u.pathname, /^\/10\.\d{4,9}\/\S+$/, `Invalid DOI syntax in ${a.id}: ${lk.url}`);
      }
      assert.ok(!seen.has(lk.url), `Duplicate link in SRC.${a.id}: ${lk.url}`);
      seen.add(lk.url);
      totalLinks++;
    }
  }
  assert.ok(totalLinks >= 75, `Expected broad clickable coverage (>=75 links), got ${totalLinks}`);
});

test("historical accuracy regression checks across audited cards", () => {
  // d2: Hippocrates Nature of Man cited & no stray Chinese space
  assert.ok(SRC.d2.en.includes("Nature of Man"), "d2 should cite Hippocrates, Nature of Man");
  assert.ok(!byId.get("d2").argument.zh.includes("。 "), "d2 Chinese argument has stray space");

  // d4, d5, d9, i4: debunked citations never reappear
  const allSrcText = Object.values(SRC).map(s => `${s.en} ${s.zh}`).join("\n");
  for (const bad of [
    "Bull. Hist. Med. 75",
    "Lancet 340",
    "Nat. Rev. Microbiol. 2 (2004)",
    "Math. Intelligencer 36",
    "第欧根尼·拉尔修"
  ]) {
    assert.ok(!allSrcText.includes(bad), `Debunked citation reappeared: ${bad}`);
  }

  // a8: Chinese claim distinguishes orbitals from planetary tracks (no "轨道——不是轨道")
  assert.ok(!byId.get("a8").claim.zh.includes("——轨道——不是轨道"), "a8 Chinese claim contradicts itself");

  // e4: SRC aligns with Hutton, Playfair, and Lyell
  assert.ok(SRC.e4.en.includes("Hutton") && SRC.e4.en.includes("Lyell"), "e4 SRC should match Hutton & Lyell");

  // e5: Separates Rutherford's 1904 Royal Institution remark from 1905 helium dating (no "room laugh" myth)
  assert.ok(!byId.get("e5").argument.en.includes("heard the room laugh"), "e5 should not conflate 1904/1905 anecdote");
  assert.ok(byId.get("e5").argument.en.includes("1904") && byId.get("e5").argument.en.includes("1905"));

  // e6: Patterson's 5 meteorites + deep-ocean sediment isochron (not "海水")
  assert.ok(!byId.get("e6").argument.zh.includes("海水"), "e6 Chinese should say 深海沉积物, not 海水");
  assert.ok(byId.get("e6").argument.en.includes("five meteorites"));

  // l3: Mendel rediscovery (1900) to DNA (1953) is 40 to 90 years after 1859
  assert.ok(!byId.get("l3").verdict.en.includes("sixty to ninety"), "l3 timeline should reflect 1900 rediscovery");
  assert.ok(byId.get("l3").verdict.en.includes("forty to ninety"));

  // i1: Correct part-whole logic (no larger than proper parts, NOT "bigger than any part")
  assert.ok(!byId.get("i1").argument.en.includes("bigger than any part"), "i1 has inverted part-whole logic");
  assert.ok(!byId.get("i1").argument.zh.includes("比它自己的任何部分都大"), "i1 ZH has inverted part-whole logic");

  // i3: Aligns with Dauben (1979) — no "cost Cantor his sanity" myth
  assert.ok(!byId.get("i3").verdict.en.includes("cost Cantor his sanity"), "i3 contradicts Dauben (1979)");

  // i6: Gödel's theorem includes effectively axiomatised hypothesis
  assert.ok(byId.get("i6").claim.en.includes("effectively axiomatised"), "i6 should state effectively axiomatised");
  assert.ok(byId.get("i6").claim.zh.includes("有效公理化"), "i6 ZH should state 有效公理化");
});

test("every LESSON entry matches an artifact and has balanced EN/ZH takeaways", () => {
  assert.equal(Object.keys(LESSON).length, 42);
  for (const a of allArtifacts) {
    assert.ok(LESSON[a.id]?.en?.trim().length >= 20, `LESSON.${a.id}.en too short`);
    assert.ok(LESSON[a.id]?.zh?.trim().length >= 8, `LESSON.${a.id}.zh too short`);
  }
});

test("srcLinksHTML escapes special HTML characters and renders safe external links", () => {
  const { app } = loadAppRuntime();
  const out = app.srcLinksHTML({
    links: [{ label: { en: 'A & "B" <tag>', zh: "测试" }, url: 'https://doi.org/10.1000/"bad"<x>' }]
  });
  assert.ok(out.includes('target="_blank" rel="noopener noreferrer"'));
  assert.ok(out.includes("A &amp; &quot;B&quot; &lt;tag&gt;"));
  assert.ok(!out.includes("<tag>"));
  assert.ok(!out.includes("<x>"));
  assert.equal(app.srcLinksHTML(null), "");
  assert.equal(app.srcLinksHTML({ links: [] }), "");
});
