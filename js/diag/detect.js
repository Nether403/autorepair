/**
 * Real-time invalid-state detection for the three lab bugs.
 */

/** @typedef {'enemy_oob'|'door_unreachable'|'item_dupe'} BugType */

/**
 * @param {{ world: object, inventory: object }} ctx
 */
export function createDetector({ world, inventory }) {
  function detectOOB() {
    return world.enemies.some(
      (e) =>
        e.x < world.mapBounds.minX ||
        e.y < world.mapBounds.minY ||
        e.x > world.mapBounds.maxX ||
        e.y > world.mapBounds.maxY
    );
  }

  function detectUnreachableDoor() {
    return world.doors.some((d) => !world.isDoorReachable(d));
  }

  function detectItemDupe() {
    return inventory.hasDuplicates();
  }

  /**
   * Priority: OOB → unreachable door → item dupe (matches original console).
   * @returns {BugType|null}
   */
  function findActiveBug() {
    if (detectOOB()) return "enemy_oob";
    if (detectUnreachableDoor()) return "door_unreachable";
    if (detectItemDupe()) return "item_dupe";
    return null;
  }

  return {
    detectOOB,
    detectUnreachableDoor,
    detectItemDupe,
    findActiveBug,
  };
}
