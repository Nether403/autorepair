/**
 * Integration checks for world bugs + diagnostics detect/recover.
 * Run: node scripts/integration-test.mjs
 */
import { createInventory } from "../js/inventory.js";
import { createWorld } from "../js/world.js";
import { createDiagnostics } from "../js/diagnostics.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Minimal canvas + localStorage stubs for Node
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

const messages = [];
const ui = {
  renderActionLog() {},
  renderBugReport() {},
  setActiveFlag() {},
  pushMessage(text, level) {
    messages.push({ text, level });
  },
  renderInventory() {},
  renderMetrics() {},
};

const inventory = createInventory();
const world = createWorld(canvas);
const diagnostics = createDiagnostics({ world, inventory, ui });

// 1) Enemy OOB
world.spawnEnemyBuggy(diagnostics);
diagnostics.detectAndRecover();
assert(diagnostics.getActiveBug() === "enemy_oob", "should flag enemy_oob");
assert(diagnostics.getLatestReport()?.bugType === "enemy_oob", "report for oob");
assert(
  diagnostics.getLatestReport()?.reproductionSteps?.length >= 1,
  "report has steps"
);
assert(diagnostics.getLatestReport()?.stateSnapshot?.enemies, "report has snapshot");
assert(diagnostics.getLatestReport()?.timestampISO, "report has timestamp");
assert(diagnostics.attemptRepair() === true, "repair oob");
assert(diagnostics.getActiveBug() === null, "flag cleared after repair");
assert(
  world.enemies.every(
    (e) =>
      e.x >= world.mapBounds.minX &&
      e.x <= world.mapBounds.maxX &&
      e.y >= world.mapBounds.minY &&
      e.y <= world.mapBounds.maxY
  ),
  "enemies inside bounds after repair"
);

// 2) Unreachable door
world.breakDoorPath(diagnostics);
diagnostics.detectAndRecover();
assert(diagnostics.getActiveBug() === "door_unreachable", "should flag door");
assert(world.isDoorReachable(world.doors[0]) === false, "door unreachable");
diagnostics.attemptRepair();
assert(world.isDoorReachable(world.doors[0]) === true, "door restored");
assert(diagnostics.getActiveBug() === null, "door flag cleared");

// 3) Item duplication
const item = world.items[0];
inventory.add(item);
world.removeItem(item);
diagnostics.detectAndRecover();
assert(diagnostics.getActiveBug() === "item_dupe", "should flag item_dupe");
diagnostics.attemptRepair();
assert(inventory.hasDuplicates() === false, "inventory deduped");
assert(diagnostics.getActiveBug() === null, "dupe flag cleared");

// Action log persistence + cap
const actions = diagnostics.getActions();
assert(actions.length <= 20, "actions <= 20");
assert(actions.some((a) => a.type === "spawn_enemy"), "logged spawn");
assert(actions.some((a) => a.type === "attempt_repair"), "logged repair");
assert(store.has("diag_action_log_v1"), "actions persisted");
assert(store.has("diag_bug_reports_v1"), "reports persisted");

console.log("integration-test: OK");
