/**
 * Live metrics: entity counts, FPS, memory, main-loop timing.
 */

/**
 * @param {{ world: object, inventory: object, ui: object }} ctx
 */
export function createMetrics({ world, inventory, ui }) {
  const fpsSamples = [];
  let lastFrameTs = performance.now();
  let frameDtMs = 0;
  let updateMs = 0;
  let renderMs = 0;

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

  function snapshot() {
    return {
      entities: entityCounts(),
      fps: getFps(),
      memory: getMemoryLabel(),
      frameDtMs,
      updateMs,
      renderMs,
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

  return {
    recordFrameTiming,
    refreshMetrics,
    getFps,
    entityCounts,
    snapshot,
  };
}
