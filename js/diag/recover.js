/**
 * Corrective recovery for the three predefined lab failures.
 */

/** @typedef {'enemy_oob'|'door_unreachable'|'item_dupe'} BugType */

/**
 * @param {{
 *   world: object,
 *   inventory: object,
 *   ui: object,
 *   logAction: (type: string, params?: object) => void,
 *   message: (text: string, level?: string) => void,
 * }} ctx
 */
export function createRecoverer({ world, inventory, ui, logAction, message }) {
  /**
   * @param {BugType} bugType
   * @param {'auto_recover'|'attempt_repair'} source
   */
  function recover(bugType, source) {
    let detail = "";

    if (bugType === "enemy_oob") {
      const fixed = world.clampEnemiesInsideBounds();
      detail = `clamped ${fixed} enemy(ies) inside map`;
    } else if (bugType === "door_unreachable") {
      const fixed = world.restoreDoors();
      detail = `restored ${fixed} door(s) to reachable positions`;
    } else if (bugType === "item_dupe") {
      const before = inventory.count();
      inventory.dedupe();
      detail = `deduped inventory ${before} → ${inventory.count()}`;
      ui.renderInventory(inventory.list());
    } else {
      message("nothing to repair", "warn");
      return false;
    }

    logAction(source, { bugType, detail });
    message(`${source}: ${bugType} — ${detail}`, "ok");
    return true;
  }

  return { recover };
}
