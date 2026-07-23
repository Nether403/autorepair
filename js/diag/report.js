/**
 * Reproducible bug reports: snapshots, reproduction steps, timestamps, export.
 */

const REPORTS_KEY = "diag_bug_reports_v1";
const MAX_REPORTS = 10;

/** @typedef {'enemy_oob'|'door_unreachable'|'item_dupe'} BugType */

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * @param {{
 *   world: object,
 *   inventory: object,
 *   getActions: () => object[],
 *   ui: object,
 *   message: (text: string, level?: string) => void,
 * }} ctx
 */
export function createReporter({ world, inventory, getActions, ui, message }) {
  /** @type {object[]} */
  let reports = loadJson(REPORTS_KEY, []);
  if (!Array.isArray(reports)) reports = [];

  function saveReports() {
    try {
      localStorage.setItem(REPORTS_KEY, JSON.stringify(reports.slice(-MAX_REPORTS)));
    } catch {
      /* ignore quota */
    }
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
    return getActions().map((a, idx) => {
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

  function getLatestReport() {
    return reports.length ? reports[reports.length - 1] : null;
  }

  function getReports() {
    return reports.slice();
  }

  /**
   * Session bundle suitable for download / teaching review.
   */
  function exportReportJSON(extra = {}) {
    return {
      exportedAt: new Date().toISOString(),
      latestReport: getLatestReport(),
      reports: getReports(),
      actionLog: getActions(),
      ...extra,
    };
  }

  /**
   * Trigger a browser download of the session JSON bundle.
   * @returns {string|null} filename when download started
   */
  function downloadReport() {
    const bundle = exportReportJSON();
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
    message(`Exported ${filename}`, "ok");
    return filename;
  }

  // Hydrate latest report into UI
  if (reports.length) {
    ui.renderBugReport(reports[reports.length - 1]);
  }

  return {
    snapshotState,
    buildReproductionSteps,
    generateBugReport,
    getLatestReport,
    getReports,
    exportReportJSON,
    downloadReport,
  };
}
