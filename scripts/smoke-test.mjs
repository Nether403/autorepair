/**
 * Headless smoke checks for inventory bug + recovery and action-log cap.
 * Run: node scripts/smoke-test.mjs
 */
import { createInventory } from "../js/inventory.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const inv = createInventory();
inv.add({ id: "item_1_keycard", name: "Keycard" });
assert(inv.count() === 2, "deliberate dupe should add twice");
assert(inv.hasDuplicates() === true, "hasDuplicates should be true");
assert(inv.duplicateIds().includes("item_1_keycard"), "duplicate id listed");
inv.dedupe();
assert(inv.count() === 1, "dedupe should leave one");
assert(inv.hasDuplicates() === false, "no duplicates after dedupe");

// Action ring buffer logic (mirrors diagnostics)
const MAX = 20;
let actions = [];
function logAction(type, params = {}) {
  actions.push({ t: Date.now(), type, params });
  if (actions.length > MAX) actions = actions.slice(-MAX);
}
for (let i = 0; i < 25; i++) logAction("move", { i });
assert(actions.length === 20, "action log capped at 20");
assert(actions[0].params.i === 5, "oldest retained is index 5");
assert(actions[19].params.i === 24, "newest is index 24");

console.log("smoke-test: OK");
