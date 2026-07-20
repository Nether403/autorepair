# Diagnostics Lab — Teaching Kit

A short, self-guided lab that teaches **detect → report → recover** with three injectable, non-crashing failures inside a minimal top-down Canvas world.

This is a **teaching kit**, not a game QA platform or engine plugin.

## Lab goals

1. See invalid states flagged in real time
2. Read a reproducible bug report (snapshot, steps, timestamp)
3. Repair with **attempt repair** (or watch auto-recovery)
4. Assert the world is clean and matches a golden fixture
5. Optionally run the sequenced **demo** with on-screen captions

## Run the lab

```bash
npm run demo
# open http://localhost:8080
```

Or: `python3 -m http.server 8080`

## Controls

| Input | Action |
|-------|--------|
| WASD / arrows | Move |
| E | Interact (pickup / toggle door) |
| Esc | Stop demo |
| **Run demo** | Auto-play all three bugs with captions |
| **Spawn enemy (buggy OOB)** | Inject `enemy_oob` |
| **Break door path** | Inject `door_unreachable` |
| **attempt repair** | Recover the active bug |
| **Export report JSON** | Download session reports + action log |
| **Assert clean** | Verify no invalid states remain |
| **Compare golden** | Diff against `fixtures/golden-clean-state.json` |

## The three bugs

| Bug | What breaks | How recovery fixes it |
|-----|-------------|------------------------|
| `enemy_oob` | Enemy spawns outside map bounds | Clamp enemies inside bounds |
| `door_unreachable` | Door moved into a wall | Restore door to home cell |
| `item_dupe` | Pickup appends the item twice | Dedupe inventory by id |

## Module map

| Module | Role |
|--------|------|
| `js/diag/detect.js` | Find invalid states |
| `js/diag/report.js` | Snapshots, reproduction steps, JSON export |
| `js/diag/recover.js` | Corrective actions |
| `js/diag/action-log.js` | Last 20 actions (persisted) |
| `js/diag/metrics.js` | FPS, memory, loop timing |
| `js/diag/assert-clean.js` | `assertClean` + golden compare |
| `js/diag/index.js` | Facade used by the lab UI |
| `js/demo-mode.js` | Captioned auto-demo |

## Tests

```bash
npm install
npm test              # Node smoke + integration
npx playwright install chromium
npm run test:e2e      # Browser UI tests
```

## What this kit is not

- Not a multi-title game QA harness
- Not an engine plugin / SDK
- Not a full game (no progression, combat depth, or levels beyond the lab room)
