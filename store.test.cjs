const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = file => readFileSync(join(__dirname, file), "utf8");
const game = { id: "one", name: "Example", cat: "Logic", url: "https://example.org/play" };

// Run the real page scripts with one possible pick and no browser profile or network.
function page(file, mode, saved = new Map()) {
  const elements = new Map();
  function querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, {
      style: {}, classList: { add() {}, remove() {} },
      addEventListener(type, fn) { this[type] = fn; },
    });
    return elements.get(selector);
  }
  const storage = {
    getItem(key) { return saved.get(key) ?? null; },
    setItem(key, value) {
      if (mode === "full") throw new DOMException("Full", "QuotaExceededError");
      saved.set(key, value);
    },
  };
  let tick;
  const context = vm.createContext({
    GAMES: [game], CATEGORIES: [game.cat], URL, URLSearchParams,
    document: { querySelector, addEventListener() {} }, location: { search: "" },
    get localStorage() {
      if (mode === "blocked") throw new DOMException("Blocked", "SecurityError");
      return storage;
    },
    addEventListener() {}, setTimeout(fn) { fn(); }, clearTimeout() {},
    setInterval(fn) { tick = fn; }, clearInterval() { tick = null; },
  });
  context.window = context;
  vm.runInContext(source("store.js"), context);
  const script = source(file).match(/<script>([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script, context);
  return { context, $: querySelector, countdown() { for (let i = 0; i < 3; i++) tick?.(); } };
}

for (const mode of ["full", "blocked", "working"]) {
  for (const action of ["manual", "automatic"]) {
    test(`${action} launch with ${mode} storage`, () => {
      const saved = new Map();
      const { context, $, countdown } = page("random.html", mode, saved);
      if (action === "manual") {
        $("#optAuto").change({ target: { checked: false } });
        countdown();
        assert.equal(context.location.href, undefined);
        $("#goBtn").click({ preventDefault() {} });
      } else countdown();
      assert.equal(context.location.href, game.url);
      assert.ok(context.Store.get().played.includes(game.id));
      if (mode === "working") {
        assert.deepEqual(JSON.parse(saved.get("daily-puzzles:v1")).played, [game.id]);
        if (action === "manual") assert.equal(saved.get("daily-puzzles:auto-open"), "0");
      } else assert.equal(saved.size, 0);
    });
  }

  test(`dashboard links and played marks with ${mode} storage`, () => {
    const { $ } = page("index.html", mode);
    assert.ok($("#list").innerHTML.includes(game.url));
    const card = { dataset: { id: game.id } };
    $("#list").click({ target: { closest: s => s === ".card" ? card : null } });
    assert.match($("#progressText").textContent, /1 \/ 1/);
    $("#hidePlayed").change({ target: { checked: true } });
    assert.ok(!$("#list").innerHTML.includes(game.url));
    assert.equal($("#storageNotice").hidden, mode === "working");
  });
}

test("a full store preserves saved preferences, favorites and the explicit auto-open opt-out", () => {
  const saved = new Map([
    ["daily-puzzles:auto-open", "0"],
    ["daily-puzzles:ui", '{"favOnly":true}'],
    ["daily-puzzles:v1", '{"favorites":["one"]}'],
  ]);
  const before = new Map(saved);
  const { context, $, countdown } = page("random.html", "full", saved);
  countdown();
  assert.equal(context.location.href, undefined);
  assert.equal($("#optAuto").checked, false);
  $("#goBtn").click({ preventDefault() {} });
  assert.equal(context.location.href, game.url);
  assert.ok(context.Store.get().favorites.includes(game.id));
  assert.equal(page("index.html", "full", saved).$("#favOnly").checked, true);
  assert.deepEqual(saved, before);
});
