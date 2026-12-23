/**
 * Shared test loader for Strata 问掘 (zero dependencies).
 * Extracts the inline <script> from index.html and provides:
 * - loadAppData(): isolated vm context for data & pure helpers
 * - loadAppRuntime(): minimal DOM + FileReader stub to exercise full runtime handlers
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..", "..");
export const HTML_PATH = path.join(ROOT_DIR, "index.html");

export function readIndexHtml() {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("index.html must contain an inline <script> block");
  return { html, scriptSrc: match[1] };
}

export function loadAppData() {
  const { html, scriptSrc } = readIndexHtml();
  const cutIdx = scriptSrc.indexOf("/* ============ ICONS ============");
  if (cutIdx <= 0) throw new Error("Could not locate ICONS boundary in index.html");
  const dataSrc = scriptSrc.slice(0, cutIdx);

  const storage = new Map();
  const sandbox = {
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: k => { storage.delete(k); }
    },
    document: { getElementById: () => null },
    window: { scrollTo: () => {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `${dataSrc}\n;globalThis.__EXPORTS = { RARITY, CLASS, CONCEPTS, SRC, LESSON, I18N, MAX_IMPORT_BYTES, isPlainObject, sanitizeProgress, parseProgressImport };`,
    sandbox
  );
  return { html, scriptSrc, ...sandbox.__EXPORTS };
}

function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach(c => set.add(c)),
    remove: (...cls) => cls.forEach(c => set.delete(c)),
    contains: c => set.has(c),
    toggle: (c, force) => {
      const next = force === undefined ? !set.has(c) : !!force;
      if (next) set.add(c);
      else set.delete(c);
      return next;
    },
    toString: () => [...set].join(" ")
  };
}

function makeElement(tag, id = "", hidden = false) {
  const listeners = new Map();
  const attrs = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    innerHTML: "",
    textContent: "",
    value: "",
    disabled: false,
    inert: false,
    scrollTop: 0,
    offsetParent: {},
    isConnected: true,
    dataset: {},
    style: {},
    className: "",
    classList: makeClassList(hidden ? ["hidden"] : []),
    children: [],
    onclick: null,
    focus() {},
    click() { if (typeof this.onclick === "function") this.onclick(); },
    scrollIntoView() {},
    remove() { this._removed = true; },
    appendChild(child) { this.children.push(child); return child; },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(type, eventObj = {}) {
      const list = listeners.get(type) || [];
      for (const fn of list) fn(eventObj);
    },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    getContext() {
      return new Proxy({}, {
        get(_, prop) {
          if (prop === "measureText") return () => ({ width: 50 });
          if (prop === "createLinearGradient" || prop === "createRadialGradient") {
            return () => ({ addColorStop() {} });
          }
          return () => {};
        }
      });
    },
    toBlob(cb) { cb(new Blob([""])); }
  };
  return el;
}

export function loadAppRuntime({ initialProgress = null, initialLang = "en", onboarded = "1" } = {}) {
  const { html, scriptSrc } = readIndexHtml();
  const storage = new Map();
  if (initialLang) storage.set("strata-lang", initialLang);
  if (onboarded) storage.set("strata-onboarded", onboarded);
  if (initialProgress !== null) {
    storage.set("strata-progress", typeof initialProgress === "string" ? initialProgress : JSON.stringify(initialProgress));
  }

  const elements = new Map();
  const ensureEl = (id, hidden = false) => {
    if (!elements.has(id)) elements.set(id, makeElement("div", id, hidden));
    return elements.get(id);
  };

  // Pre-seed known IDs from index.html
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    const hidden = ["dig", "finale", "modal", "demoBar", "finaleBtn"].includes(id);
    ensureEl(id, hidden);
  }

  const toasts = [];
  const docListeners = new Map();
  const body = makeElement("body", "body", false);
  body.appendChild = child => {
    body.children.push(child);
    if (child.className === "toast") toasts.push(child.textContent);
    return child;
  };

  let pendingReaders = [];
  class MockFileReader {
    constructor() {
      this.result = null;
      this.onload = null;
      this.onerror = null;
    }
    readAsText(file) {
      if (file._failRead) {
        if (typeof this.onerror === "function") this.onerror(new Error("read error"));
        return;
      }
      if (file._async) {
        pendingReaders.push(() => {
          this.result = file._text;
          if (typeof this.onload === "function") this.onload();
        });
        return;
      }
      this.result = file._text;
      if (typeof this.onload === "function") this.onload();
    }
  }

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    FileReader: MockFileReader,
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => "blob:mock", revokeObjectURL: () => {} },
    navigator: {},
    requestAnimationFrame: fn => fn(),
    setTimeout: () => 0,
    clearTimeout: () => {},
    getComputedStyle: () => ({ position: "static" }),
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: k => { storage.delete(k); }
    },
    window: { scrollTo: () => {} },
    document: {
      documentElement: { lang: "en" },
      body,
      activeElement: null,
      getElementById: id => ensureEl(id),
      createElement: tag => makeElement(tag),
      querySelectorAll: () => [],
      querySelector: () => null,
      addEventListener: (type, fn) => {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      }
    }
  };
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);
  vm.runInContext(
    `${scriptSrc}
;globalThis.__APP = {
  get progress() { return progress; },
  set progress(v) { progress = v; },
  get lang() { return lang; },
  set lang(v) { lang = v; },
  get demo() { return demo; },
  set demo(v) { demo = v; },
  get current() { return current; },
  set current(v) { current = v; },
  get modalState() { return modalState; },
  CONCEPTS, SRC, CLASS, I18N,
  srcLinksHTML, openConcept, openArtifact, classify, openAlbum, openFinale,
  sanitizeProgress, parseProgressImport, resetAllProgress, startDemo, endDemo, countStoredRecords
};`,
    sandbox
  );

  return {
    app: sandbox.__APP,
    elements,
    storage,
    toasts,
    flushReaders: () => {
      const copy = pendingReaders;
      pendingReaders = [];
      for (const fn of copy) fn();
    },
    triggerImport: ({ text = "", size = null, failRead = false, asyncRead = false } = {}) => {
      const input = elements.get("importFile");
      const file = {
        size: size === null ? Buffer.byteLength(text, "utf8") : size,
        _text: text,
        _failRead: failRead,
        _async: asyncRead
      };
      input.dispatchEvent("change", { target: { files: [file], value: "backup.json" } });
    }
  };
}
