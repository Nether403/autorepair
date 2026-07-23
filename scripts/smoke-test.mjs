/**
 * Smoke: modules load and world boots without a real DOM canvas.
 * Run: node scripts/smoke-test.mjs
 */
import { createInventory } from "../js/inventory.js";
import { createWorld } from "../js/world.js";
import { createDiagnostics } from "../js/diagnostics.js";
import { createDetector } from "../js/diag/detect.js";
import { createActionLog } from "../js/diag/action-log.js";
import { createReporter } from "../js/diag/report.js";
import { createMetrics } from "../js/diag/metrics.js";
import { createCleanAssert, normalizeSnapshot } from "../js/diag/assert-clean.js";
import { createDemoMode } from "../js/demo-mode.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

class FakeCtx {
  clearRect() {}
  fillRect() {}
  strokeRect() {}
  beginPath() {}
  moveTo() {}
  lineTo() {}
  stroke() {}
  arc() {}
  fill() {}
  fillText() {}
  closePath() {}
  set fillStyle(_) {}
  set strokeStyle(_) {}
  set lineWidth(_) {}
  set font(_) {}
}

const canvas = {
  width: 640,
  height: 480,
  getContext() {
    return new FakeCtx();
  },
};

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

if (typeof performance === "undefined") {
  globalThis.performance = { now: () => Date.now() };
}

const ui = {
  renderActionLog() {},
  renderBugReport() {},
  setActiveFlag() {},
  pushMessage() {},
  renderInventory() {},
  renderMetrics() {},
  setCaption() {},
  setDemoRunning() {},
};

const inventory = createInventory();
const world = createWorld(canvas);
const diagnostics = createDiagnostics({ world, inventory, ui });

assert(world.enemies.length >= 2, "enemies exist");
assert(world.doors.length === 1, "one door");
assert(diagnostics.getActiveBug() === null, "no active bug at start");
assert(typeof diagnostics.assertClean === "function", "assertClean present");
assert(typeof diagnostics.exportReportJSON === "function", "export present");
assert(typeof diagnostics.compareToGolden === "function", "golden present");

const detect = createDetector({ world, inventory });
assert(detect.findActiveBug() === null, "detector clean");

const actionLog = createActionLog();
actionLog.logAction("smoke", { ok: true });
assert(actionLog.getActions().length >= 1, "action log works");

const reporter = createReporter({
  world,
  inventory,
  getActions: () => actionLog.getActions(),
  ui,
  message: () => {},
});
assert(reporter.snapshotState().player, "snapshot has player");

const metrics = createMetrics({ world, inventory, ui });
metrics.recordFrameTiming(1, 1);
metrics.refreshMetrics();

const clean = createCleanAssert({
  detect,
  snapshotState: () => reporter.snapshotState(),
});
assert(clean.assertClean().ok === true, "clean assert");
assert(normalizeSnapshot(reporter.snapshotState()).playerPresent === true, "normalize");

const demo = createDemoMode({ world, inventory, diagnostics, ui, golden: null });
assert(demo.getStatus() === "idle", "demo idle");
assert(typeof demo.run === "function", "demo run");

world.draw();
world.update(0.016, diagnostics);

console.log("smoke-test: OK");
