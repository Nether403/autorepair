/**
 * Diagnostics facade: composes detect / recover / report / action-log / metrics / assert-clean.
 */

import { createActionLog } from "./action-log.js";
import { createDetector } from "./detect.js";
import { createRecoverer } from "./recover.js";
import { createReporter } from "./report.js";
import { createMetrics } from "./metrics.js";
import { createCleanAssert } from "./assert-clean.js";

const AUTO_RECOVER_GRACE_MS = 2500;

/** @typedef {'enemy_oob'|'door_unreachable'|'item_dupe'} BugType */

export function createDiagnostics({ world, inventory, ui }) {
  function message(text, level = "info") {
    ui.pushMessage(text, level);
  }

  const actionLog = createActionLog({
    onChange: (actions) => ui.renderActionLog(actions),
  });

  const detect = createDetector({ world, inventory });

  const reporter = createReporter({
    world,
    inventory,
    getActions: () => actionLog.getActions(),
    ui,
    message,
  });

  const recoverer = createRecoverer({
    world,
    inventory,
    ui,
    logAction: (type, params) => actionLog.logAction(type, params),
    message,
  });

  const metrics = createMetrics({ world, inventory, ui });

  const cleanAssert = createCleanAssert({
    detect,
    snapshotState: () => reporter.snapshotState(),
    message,
  });

  /** @type {BugType|null} */
  let activeBug = null;
  /** @type {number|null} */
  let firstFlaggedAt = null;
  let autoRecoverEnabled = true;

  function flagBug(bugType) {
    if (activeBug === bugType) return;
    activeBug = bugType;
    firstFlaggedAt = performance.now();
    ui.setActiveFlag(bugType, true);
    message(`FLAGGED: invalid state — ${bugType}`, "error");
    reporter.generateBugReport(bugType);
  }

  function clearFlag() {
    activeBug = null;
    firstFlaggedAt = null;
    ui.setActiveFlag(null, false);
  }

  /**
   * Real-time detection — called every frame.
   * Immediate flagging; auto-recovery after grace period.
   */
  function detectAndRecover() {
    const found = detect.findActiveBug();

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
    const ok = recoverer.recover(bugType, source);
    if (ok) clearFlag();
    return ok;
  }

  function attemptRepair() {
    actionLog.logAction("attempt_repair", { activeBug });
    if (!activeBug) {
      message("nothing to repair", "warn");
      return false;
    }
    return recover(activeBug, "attempt_repair");
  }

  function setAutoRecoverEnabled(enabled) {
    autoRecoverEnabled = !!enabled;
  }

  return {
    logAction: (type, params) => actionLog.logAction(type, params),
    detectAndRecover,
    attemptRepair,
    recordFrameTiming: (u, r) => metrics.recordFrameTiming(u, r),
    refreshMetrics: () => metrics.refreshMetrics(),
    getActiveBug: () => activeBug,
    getActions: () => actionLog.getActions(),
    getLatestReport: () => reporter.getLatestReport(),
    exportReportJSON: (extra) =>
      reporter.exportReportJSON({
        metrics: metrics.snapshot(),
        clean: cleanAssert.assertClean(),
        ...extra,
      }),
    downloadReport: () => {
      const bundle = reporter.exportReportJSON({
        metrics: metrics.snapshot(),
        clean: cleanAssert.assertClean(),
      });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `diag-report-${stamp}.json`;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      ui.pushMessage(`Exported ${filename}`, "ok");
      return filename;
    },
    assertClean: () => cleanAssert.assertClean(),
    compareToGolden: (golden, snap) => cleanAssert.compareToGolden(golden, snap),
    snapshotState: () => reporter.snapshotState(),
    setAutoRecoverEnabled,
    clearFlag,
  };
}
