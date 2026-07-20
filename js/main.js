import { createInventory } from "./inventory.js";
import { createWorld } from "./world.js";
import { createDiagnostics } from "./diagnostics.js";
import { createDemoMode } from "./demo-mode.js";

function $(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

function createUI() {
  const actionLogEl = $("action-log");
  const bugReportEl = $("bug-report");
  const flagEl = $("active-flag");
  const messagesEl = $("console-messages");
  const inventoryListEl = $("inventory-list");
  const captionEl = $("demo-caption");
  const demoBtn = $("btn-demo");
  const stopDemoBtn = $("btn-stop-demo");
  const bugButtons = [
    $("btn-spawn-oob"),
    $("btn-break-door"),
    $("btn-attempt-repair"),
  ];

  return {
    renderActionLog(actions) {
      actionLogEl.innerHTML = "";
      if (!actions.length) {
        const li = document.createElement("li");
        li.textContent = "(empty)";
        actionLogEl.appendChild(li);
        return;
      }
      for (const a of [...actions].reverse()) {
        const li = document.createElement("li");
        const t = new Date(a.t).toLocaleTimeString();
        li.textContent = `${t} ${a.type} ${JSON.stringify(a.params)}`;
        actionLogEl.appendChild(li);
      }
    },

    renderBugReport(report) {
      bugReportEl.textContent = JSON.stringify(report, null, 2);
    },

    setActiveFlag(bugType, active) {
      if (!active || !bugType) {
        flagEl.className = "flag-clear";
        flagEl.textContent = "No active flags";
        return;
      }
      flagEl.className = "flag-active";
      flagEl.textContent = `FLAGGED: ${bugType}`;
    },

    pushMessage(text, level = "info") {
      const li = document.createElement("li");
      li.textContent = text;
      if (level === "warn") li.className = "msg-warn";
      if (level === "error") li.className = "msg-error";
      if (level === "ok") li.className = "msg-ok";
      messagesEl.prepend(li);
      while (messagesEl.children.length > 40) {
        messagesEl.removeChild(messagesEl.lastChild);
      }
    },

    renderInventory(items) {
      inventoryListEl.innerHTML = "";
      if (!items.length) {
        const li = document.createElement("li");
        li.textContent = "(empty — walk to yellow items, press E)";
        inventoryListEl.appendChild(li);
        return;
      }
      for (const item of items) {
        const li = document.createElement("li");
        li.textContent = `${item.name} (${item.id})`;
        inventoryListEl.appendChild(li);
      }
    },

    renderMetrics({ entities, fps, memory, loop }) {
      $("metric-entities").textContent = entities;
      $("metric-fps").textContent = fps;
      $("metric-memory").textContent = memory;
      $("metric-loop").textContent = loop;
    },

    setCaption(text) {
      captionEl.textContent = text || "";
      captionEl.classList.toggle("visible", !!text);
    },

    setDemoRunning(running) {
      demoBtn.disabled = running;
      stopDemoBtn.disabled = !running;
      for (const btn of bugButtons) {
        btn.disabled = running;
      }
    },
  };
}

async function loadGolden() {
  try {
    const res = await fetch("./fixtures/golden-clean-state.json");
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function boot() {
  const canvas = /** @type {HTMLCanvasElement} */ ($("game"));
  const ui = createUI();
  const inventory = createInventory();
  const world = createWorld(canvas);
  const diagnostics = createDiagnostics({ world, inventory, ui });
  const golden = await loadGolden();

  const demo = createDemoMode({
    world,
    inventory,
    diagnostics,
    ui,
    golden,
  });

  world.bindInput();
  ui.renderInventory(inventory.list());
  ui.pushMessage(
    "Diagnostics Lab online. Run demo, or trigger a bug manually.",
    "ok"
  );

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && demo.isRunning()) {
      demo.stop();
      return;
    }
    if (e.code !== "KeyE") return;
    if (demo.isRunning()) return;
    const result = world.tryInteract(diagnostics);
    if (result.type === "pickup") {
      inventory.add(result.item);
      world.removeItem(result.item);
      ui.renderInventory(inventory.list());
      ui.pushMessage(
        `Picked up ${result.item.name} (duplicated on pickup — deliberate bug).`,
        "warn"
      );
    } else if (result.type === "toggle_door") {
      ui.pushMessage(`Door ${result.door.open ? "opened" : "closed"}.`, "info");
    }
  });

  $("btn-demo").addEventListener("click", () => {
    demo.run();
  });
  $("btn-stop-demo").addEventListener("click", () => {
    demo.stop();
  });

  $("btn-spawn-oob").addEventListener("click", () => {
    world.spawnEnemyBuggy(diagnostics);
    ui.pushMessage("Spawned enemy outside map bounds (deliberate bug).", "warn");
  });

  $("btn-break-door").addEventListener("click", () => {
    world.breakDoorPath(diagnostics);
    ui.pushMessage("Door moved into wall — unreachable (deliberate bug).", "warn");
  });

  $("btn-attempt-repair").addEventListener("click", () => {
    diagnostics.attemptRepair();
  });

  $("btn-export-report").addEventListener("click", () => {
    diagnostics.downloadReport();
  });

  $("btn-assert-clean").addEventListener("click", () => {
    diagnostics.assertClean();
  });

  $("btn-compare-golden").addEventListener("click", () => {
    if (!golden) {
      ui.pushMessage("Golden fixture not loaded", "error");
      return;
    }
    diagnostics.compareToGolden(golden);
  });

  // Expose for Playwright / teaching inspection
  window.__diagnosticsLab = { world, inventory, diagnostics, demo, golden };

  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    const t0 = performance.now();
    world.update(dt, diagnostics);
    diagnostics.detectAndRecover();
    const t1 = performance.now();
    world.draw();
    const t2 = performance.now();

    diagnostics.recordFrameTiming(t1 - t0, t2 - t1);
    diagnostics.refreshMetrics();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
