import test from "node:test";
import assert from "node:assert/strict";
import { loadAppRuntime } from "./helpers/load-app.mjs";

test("openArtifact renders clickable verifiable source links for all 42 cards in EN and ZH", () => {
  const { app, elements } = loadAppRuntime();
  const sheet = elements.get("sheet");

  for (const lang of ["en", "zh"]) {
    app.lang = lang;
    for (const c of app.CONCEPTS) {
      for (const a of c.artifacts) {
        app.openArtifact(a.id, { conceptId: c.id });
        const links = app.SRC[a.id].links;
        assert.ok(sheet.innerHTML.includes('class="src-links"'), `${a.id} (${lang}) missing .src-links`);
        for (const lk of links) {
          const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          assert.ok(
            sheet.innerHTML.includes(`href="${esc(lk.url)}"`),
            `${a.id} (${lang}) missing rendered href ${lk.url}`
          );
          assert.ok(
            sheet.innerHTML.includes(esc(lk.label[lang])),
            `${a.id} (${lang}) missing rendered label ${lk.label[lang]}`
          );
        }
      }
    }
  }
});

test("importFile handler imports valid and partial backups, and protects existing progress on abnormal files", () => {
  const { app, storage, toasts, triggerImport, flushReaders } = loadAppRuntime({
    initialProgress: { disease: { dug: { d1: "superseded" } } }
  });
  assert.equal(app.countStoredRecords(app.progress), 1);

  // 1. Corrupt JSON must NOT wipe existing progress
  triggerImport({ text: "{broken json" });
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.equal(toasts.at(-1), "Invalid progress file");

  // 2. Oversized file (> 1 MB) rejected before reading
  triggerImport({ text: "{}", size: 1_500_000 });
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.equal(toasts.at(-1), "File too large (max 1 MB)");

  // 3. FileReader error shows error toast and preserves progress
  triggerImport({ text: "{}", failRead: true });
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.equal(toasts.at(-1), "Invalid progress file");

  // 4. Empty valid backup must NOT wipe existing non-empty progress
  triggerImport({ text: JSON.stringify({ app: "strata-wenjue", version: 1, progress: {} }) });
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.equal(toasts.at(-1), "Backup has 0 records — current progress kept");

  // 5. Foreign envelope without app:"strata-wenjue" rejected
  triggerImport({ text: JSON.stringify({ progress: { disease: { dug: { d1: "load" } } } }) });
  assert.equal(app.progress.disease.dug.d1, "superseded");
  assert.equal(toasts.at(-1), "Invalid progress file");

  // 6. Partially corrupt backup imports valid subset and reports skipped count
  triggerImport({
    text: `\uFEFF${JSON.stringify({
      app: "strata-wenjue",
      version: 1,
      progress: {
        atom: { dug: { a1: "partial", a2: "INVALID", a99: "load" } },
        unknownSite: { dug: { x1: "load" } }
      }
    })}`
  });
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.deepEqual(JSON.parse(storage.get("strata-progress")), { atom: { dug: { a1: "partial" } } });
  assert.equal(toasts.at(-1), "Imported 1 records (3 invalid skipped)");

  // 7. Async race: entering demo mode before FileReader completes blocks import
  triggerImport({
    text: JSON.stringify({ app: "strata-wenjue", version: 1, progress: { mind: { dug: { m1: "superseded" } } } }),
    asyncRead: true
  });
  app.demo = { step: 0, prog: {} };
  flushReaders();
  assert.equal(app.countStoredRecords(app.progress), 1);
  assert.deepEqual(JSON.parse(storage.get("strata-progress")), { atom: { dug: { a1: "partial" } } });
  app.demo = null;
});

test("importFile handler exits stale Finale screen when imported progress no longer completes current site", () => {
  const { app, elements, triggerImport } = loadAppRuntime();
  const mind = app.CONCEPTS.find(c => c.id === "mind");
  const fullMind = Object.fromEntries(mind.artifacts.map(a => [a.id, a.answer]));

  app.progress = { mind: { dug: fullMind } };
  app.openConcept("mind");
  app.openFinale(false);
  assert.equal(elements.get("finale").classList.contains("hidden"), false);

  // Import incomplete progress for mind -> should leave Finale and show dig view
  triggerImport({
    text: JSON.stringify({
      app: "strata-wenjue",
      version: 1,
      progress: { mind: { dug: { m1: "superseded" } } }
    })
  });
  assert.equal(elements.get("finale").classList.contains("hidden"), true);
  assert.equal(elements.get("dig").classList.contains("hidden"), false);
});

test("openAlbum disables import and reset in demo mode and renders unearthed items as buttons", () => {
  const { app, elements } = loadAppRuntime({
    initialProgress: { disease: { dug: { d1: "superseded" } } }
  });
  const sheet = elements.get("sheet");

  app.openAlbum();
  assert.ok(sheet.innerHTML.includes('<button class="album-item" data-album-concept="disease" data-album-art="d1"'));
  assert.ok(!sheet.innerHTML.includes('id="importProgBtn" disabled'));

  app.demo = { step: 0, prog: { disease: { dug: { d1: "superseded" } } } };
  app.openAlbum();
  assert.ok(sheet.innerHTML.includes('id="importProgBtn" disabled'));
  assert.ok(sheet.innerHTML.includes('id="resetProgBtn" class="btn-danger" disabled'));
});
