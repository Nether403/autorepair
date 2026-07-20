/**
 * Sequenced teaching demo: auto-triggers each lab bug with on-screen captions.
 */

/**
 * @param {{
 *   world: object,
 *   inventory: object,
 *   diagnostics: object,
 *   ui: {
 *     setCaption: (text: string) => void,
 *     setDemoRunning: (running: boolean) => void,
 *     renderInventory: (items: object[]) => void,
 *     pushMessage: (text: string, level?: string) => void,
 *   },
 *   golden?: object|null,
 * }} deps
 */
export function createDemoMode({ world, inventory, diagnostics, ui, golden = null }) {
  /** @type {'idle'|'running'|'done'} */
  let status = "idle";
  let cancelled = false;
  /** @type {ReturnType<typeof setTimeout>|null} */
  let timer = null;

  function sleep(ms) {
    return new Promise((resolve) => {
      timer = setTimeout(resolve, ms);
    });
  }

  function caption(text) {
    ui.setCaption(text);
    diagnostics.logAction("demo_step", { caption: text });
  }

  function stopTimers() {
    if (timer != null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  async function waitForFlag(bugType, timeoutMs = 2000) {
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      if (cancelled) return false;
      diagnostics.detectAndRecover();
      if (diagnostics.getActiveBug() === bugType) return true;
      await sleep(50);
    }
    return diagnostics.getActiveBug() === bugType;
  }

  async function run() {
    if (status === "running") return;
    status = "running";
    cancelled = false;
    ui.setDemoRunning(true);
    diagnostics.setAutoRecoverEnabled(false);
    ui.pushMessage("Demo mode started — walking through detect → report → recover", "ok");

    try {
      // --- enemy_oob ---
      caption("Detect: enemy outside map bounds");
      world.spawnEnemyBuggy(diagnostics);
      diagnostics.detectAndRecover();
      await waitForFlag("enemy_oob");
      if (cancelled) return;

      caption("Report: snapshot + reproduction steps");
      await sleep(900);
      if (cancelled) return;

      caption("Recover: clamp enemies inside bounds");
      diagnostics.attemptRepair();
      await sleep(700);
      if (cancelled) return;

      // --- door_unreachable ---
      caption("Detect: door interaction target unreachable");
      world.breakDoorPath(diagnostics);
      diagnostics.detectAndRecover();
      await waitForFlag("door_unreachable");
      if (cancelled) return;

      caption("Report: unreachable door captured in snapshot");
      await sleep(900);
      if (cancelled) return;

      caption("Recover: restore door to reachable home");
      diagnostics.attemptRepair();
      await sleep(700);
      if (cancelled) return;

      // --- item_dupe ---
      caption("Detect: inventory item duplication on pickup");
      const ground = world.items[0];
      if (ground) {
        inventory.add(ground);
        world.removeItem(ground);
        ui.renderInventory(inventory.list());
        diagnostics.logAction("demo_force_dupe", { itemId: ground.id, name: ground.name });
      }
      diagnostics.detectAndRecover();
      await waitForFlag("item_dupe");
      if (cancelled) return;

      caption("Report: duplicate ids listed in state snapshot");
      await sleep(900);
      if (cancelled) return;

      caption("Recover: dedupe inventory");
      diagnostics.attemptRepair();
      await sleep(700);
      if (cancelled) return;

      // --- clean assert ---
      const clean = diagnostics.assertClean();
      if (golden) {
        diagnostics.compareToGolden(golden);
      }
      if (clean.ok) {
        caption("Lab complete — state is clean");
        ui.pushMessage("Demo finished: assertClean PASS", "ok");
      } else {
        caption(`Lab incomplete — still flagged: ${clean.failures.join(", ")}`);
        ui.pushMessage("Demo finished: assertClean FAIL", "error");
      }
      status = "done";
    } finally {
      stopTimers();
      diagnostics.setAutoRecoverEnabled(true);
      ui.setDemoRunning(false);
      if (cancelled) {
        status = "idle";
        caption("");
        ui.pushMessage("Demo stopped", "warn");
      }
    }
  }

  function stop() {
    if (status !== "running") return;
    cancelled = true;
    stopTimers();
  }

  return {
    run,
    stop,
    getStatus: () => status,
    isRunning: () => status === "running",
  };
}
