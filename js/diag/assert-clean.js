/**
 * Clean-state assertion and golden-state snapshot compare for the teaching lab.
 */

/**
 * Structural invariants of a "clean" lab state — positions that chase/clamp
 * may move are reduced to in-bounds / at-home flags so golden compare is stable.
 * @param {object} snap — raw snapshot from reporter.snapshotState()
 */
export function normalizeSnapshot(snap) {
  const bounds = snap.mapBounds;
  const enemiesInBounds = (snap.enemies || []).every(
    (e) =>
      e.x >= bounds.minX &&
      e.y >= bounds.minY &&
      e.x <= bounds.maxX &&
      e.y <= bounds.maxY
  );
  const doors = (snap.doors || [])
    .map((d) => ({
      id: d.id,
      atHome: d.x === d.homeX && d.y === d.homeY,
      open: !!d.open,
    }))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const inv = snap.inventory || [];
  const invIds = inv.map((i) => i.id);
  const uniqueIds = new Set(invIds);

  return {
    mapBounds: { ...bounds },
    playerPresent: !!snap.player,
    enemyCount: (snap.enemies || []).length,
    enemiesInBounds,
    doors,
    groundItemNames: (snap.items || [])
      .map((i) => i.name)
      .sort((a, b) => a.localeCompare(b)),
    inventoryNames: inv.map((i) => i.name).sort((a, b) => a.localeCompare(b)),
    inventoryUnique: uniqueIds.size === invIds.length,
  };
}

/**
 * Structural deep equality for plain JSON values.
 */
export function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === "object") {
    const ak = Object.keys(a).sort();
    const bk = Object.keys(b).sort();
    if (ak.length !== bk.length) return false;
    if (!ak.every((k, i) => k === bk[i])) return false;
    return ak.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

/**
 * @param {{
 *   detect: { detectOOB: () => boolean, detectUnreachableDoor: () => boolean, detectItemDupe: () => boolean },
 *   snapshotState: () => object,
 *   message?: (text: string, level?: string) => void,
 * }} ctx
 */
export function createCleanAssert({ detect, snapshotState, message }) {
  /**
   * @returns {{ ok: boolean, failures: string[] }}
   */
  function assertClean() {
    /** @type {string[]} */
    const failures = [];
    if (detect.detectOOB()) failures.push("enemy_oob");
    if (detect.detectUnreachableDoor()) failures.push("door_unreachable");
    if (detect.detectItemDupe()) failures.push("item_dupe");
    const ok = failures.length === 0;
    if (message) {
      if (ok) message("assertClean: PASS — no invalid states", "ok");
      else message(`assertClean: FAIL — ${failures.join(", ")}`, "error");
    }
    return { ok, failures };
  }

  /**
   * Compare current (or provided) snapshot to a golden normalized fixture.
   * Golden may omit `enemyCount` / inventory / ground items when those are
   * session-dependent; missing keys on golden are skipped.
   * @param {object} goldenNormalized
   * @param {object} [rawSnapshot]
   * @returns {{ ok: boolean, expected: object, actual: object, diffs: string[] }}
   */
  function compareToGolden(goldenNormalized, rawSnapshot) {
    const actualFull = normalizeSnapshot(rawSnapshot ?? snapshotState());
    /** @type {string[]} */
    const diffs = [];

    for (const key of Object.keys(goldenNormalized)) {
      if (!deepEqual(actualFull[key], goldenNormalized[key])) {
        diffs.push(key);
      }
    }

    const ok = diffs.length === 0;
    if (message) {
      if (ok) message("golden compare: PASS", "ok");
      else message(`golden compare: FAIL — ${diffs.join(", ")}`, "error");
    }
    return { ok, expected: goldenNormalized, actual: actualFull, diffs };
  }

  return { assertClean, compareToGolden, normalizeSnapshot };
}
