/**
 * Diagnostics console: action log, invalid-state detection, bug reports,
 * automatic recovery, and live metrics helpers.
 */

const ACTION_LOG_KEY = "diag_action_log_v1";
const REPORTS_KEY = "diag_bug_reports_v1";
const MAX_ACTIONS = 20;
const MAX_REPORTS = 10;
const AUTO_RECOVER_GRACE_MS = 2500;

/** @typedef {'enemy_oob'|'door_unreachable'|'item_dupe'} BugType */

export function createDiagnostics({ world, inventory, ui }) {
  /** @type {{ t: number, type: string, params: Record<string, unknown> }[]} */
  let actions = loadJson(ACTION_LOG_KEY, []);
  if (!Array.isArray(actions)) actions = [];
  actions = actions.slice(-MAX_ACTIONS);

  /** @type {object[]} */
  let reports = loadJson(REPORTS_KEY, []);
  if (!Array.isArray(reports)) reports = [];

  /** @type {BugType|null} */
  let activeBug = null;
  /** @type {number|null} */
  let firstFlaggedAt = null;
  let autoRecoverEnabled = true;

  const fpsSamples = [];
  let lastFrameTs = performance.now();
  let frameDtMs = 0;
  let updateMs = 0;
  let renderMs = 0;

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function saveActions() {
    try {
      localStorage.setItem(ACTION_LOG_KEY, JSON.stringify(actions));
    } catch {
      /* ignore quota */
    }
  }

  function saveReports() {
    try {
      localStorage.setItem(REPORTS_KEY, JSON.stringify(reports.slice(-MAX_REPORTS)));
    } catch {
      /* ignore quota */
    }
  }

  function message(text, level = "info") {
    ui.pushMessage(text, level);
  }

  function logAction(type, params = {}) {
    const entry = {
      t: Date.now(),
      type,
      params: { ...params },
    };
    actions.push(entry);
    if (actions.length > MAX_ACTIONS) {
      actions = actions.slice(-MAX_ACTIONS);
    }
    saveActions();
    ui.renderActionLog(actions);
    return entry;
  }

  function snapshotState() {
    return {
      player: { ...world.player },
      enemies: world.enemies.map((e) => ({ id: e.id, x: e.x, y: e.y })),
      doors: world.doors.map((d) => ({
        id: d.id,
        x: d.x,
        y: d.y,
        open: d.open,
        homeX: d.homeX,
        homeY: d.homeY,
      })),
      items: world.items.map((i) => ({ id: i.id, name: i.name, x: i.x, y: i.y })),
      inventory: inventory.snapshot(),
      mapBounds: { ...world.mapBounds },
    };
  }

  function buildReproductionSteps() {
    return actions.map((a, idx) => {
      const time = new Date(a.t).toISOString();
      const params = JSON.stringify(a.params);
      return `${idx + 1}. [${time}] ${a.type} ${params}`;
    });
  }

  /**
   * @param {BugType} bugType
   */
  function generateBugReport(bugType) {
    const report = {
      id: `report_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      bugType,
      timestampISO: new Date().toISOString(),
      reproductionSteps: buildReproductionSteps(),
      stateSnapshot: snapshotState(),
    };
    reports.push(report);
    if (reports.length > MAX_REPORTS) {
      reports = reports.slice(-MAX_REPORTS);
    }
    saveReports();
    ui.renderBugReport(report);
    message(`Bug report generated for ${bugType}`, "warn");
    return report;
  }

  function flagBug(bugType) {
    if (activeBug === bugType) return;
    activeBug = bugType;
    firstFlaggedAt = performance.now();
    ui.setActiveFlag(bugType, true);
    message(`FLAGGED: invalid state — ${bugType}`, "error");
    generateBugReport(bugType);
  }

  function clearFlag() {
    activeBug = null;
    firstFlaggedAt = null;
    ui.setActiveFlag(null, false);
  }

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
   * Real-time detection — called every frame.
   * Immediate flagging; auto-recovery after grace period.
   */
  function detectAndRecover() {
    /** @type {BugType|null} */
    let found = null;
    if (detectOOB()) found = "enemy_oob";
    else if (detectUnreachableDoor()) found = "door_unreachable";
    else if (detectItemDupe()) found = "item_dupe";

    if (found) {
      if (activeBug !== found) {
        flagBug(found);
      }
      if (
        autoRecoverEnabled &&
        firstFlaggedAt != null &&
        performance.now() - firstFlaggedAt >= AUTO_RECOVER_GRACE_MS
      ) {
        recover(found, "auto_recover");
      }
    } else if (activeBug) {
      clearFlag();
    }
  }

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
    clearFlag();
    // Re-check immediately; should be clean
    if (detectOOB() || detectUnreachableDoor() || detectItemDupe()) {
      // Another issue may still exist; detection next frame will flag it
    }
    return true;
  }

  function attemptRepair() {
    logAction("attempt_repair", { activeBug });
    if (!activeBug) {
      message("nothing to repair", "warn");
      return false;
    }
    return recover(activeBug, "attempt_repair");
  }

  function recordFrameTiming(updateDurationMs, renderDurationMs) {
    const now = performance.now();
    frameDtMs = now - lastFrameTs;
    lastFrameTs = now;
    updateMs = updateDurationMs;
    renderMs = renderDurationMs;

    if (frameDtMs > 0) {
      fpsSamples.push(1000 / frameDtMs);
      if (fpsSamples.length > 30) fpsSamples.shift();
    }
  }

  function getFps() {
    if (!fpsSamples.length) return 0;
    return fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
  }

  function getMemoryLabel() {
    const mem = performance.memory;
    if (mem && typeof mem.usedJSHeapSize === "number") {
      const mb = mem.usedJSHeapSize / (1024 * 1024);
      return `${mb.toFixed(1)} MB`;
    }
    return "n/a (browser)";
  }

  function entityCounts() {
    return {
      player: 1,
      enemies: world.enemies.length,
      doors: world.doors.length,
      items: world.items.length,
      inventory: inventory.count(),
      total:
        1 +
        world.enemies.length +
        world.doors.length +
        world.items.length,
    };
  }

  function refreshMetrics() {
    const counts = entityCounts();
    ui.renderMetrics({
      entities: `P1 E${counts.enemies} D${counts.doors} I${counts.items} (total ${counts.total})`,
      fps: getFps().toFixed(1),
      memory: getMemoryLabel(),
      loop: `dt ${frameDtMs.toFixed(2)}ms · upd ${updateMs.toFixed(2)}ms · rnd ${renderMs.toFixed(2)}ms`,
    });
  }

  // Initial UI hydrate from persisted actions / last report
  ui.renderActionLog(actions);
  if (reports.length) {
    ui.renderBugReport(reports[reports.length - 1]);
  }

  return {
    logAction,
    detectAndRecover,
    attemptRepair,
    recordFrameTiming,
    refreshMetrics,
    getActiveBug: () => activeBug,
    getActions: () => actions.slice(),
    getLatestReport: () => (reports.length ? reports[reports.length - 1] : null),
  };
}
