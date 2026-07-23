# Diagnostics Console — 2D Game Prototype

Minimal top-down HTML5 Canvas prototype that embeds a diagnostics console for detecting, reporting, and recovering from three deliberate non-crashing bugs.

## Run

Serve the folder over HTTP (ES modules require a server):

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`.

## Controls

| Input | Action |
|-------|--------|
| WASD / Arrow keys | Move player |
| E | Interact (pickup item or toggle door) |
| **Spawn enemy (buggy OOB)** | Deliberate bug: enemy outside map |
| **Break door path** | Deliberate bug: door moved into wall |
| **attempt repair** | Run corrective logic for the active bug |

## Deliberate bugs (exactly three)

1. **`enemy_oob`** — Enemies spawn outside map bounds (red enemy off-map).
2. **`door_unreachable`** — Door interaction target becomes unreachable (moved into a wall).
3. **`item_dupe`** — Inventory appends each picked-up item twice.

## Diagnostics features

- Real-time invalid-state detection with immediate **FLAGGED** display
- Reproducible bug reports (state snapshot, reproduction steps from action log, ISO timestamp)
- Persistent last **20** player actions with parameters (`localStorage`)
- Automatic recovery after a short grace period for OOB entities, unreachable doors, and item duplication
- Live metrics: entity counts, FPS, memory, main-loop timing
- **attempt repair** button applies the same corrective logic for the currently active bug

## Auto-recovery vs attempt repair

After a bug is flagged, auto-recovery runs ~2.5s later if the invalid state remains. Click **attempt repair** anytime while a flag is active for an immediate fix.
