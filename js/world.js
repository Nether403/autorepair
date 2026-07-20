/**
 * Top-down lab world: map, player, enemies, doors, ground items.
 * Visual polish is diagnostic-serving (distinct silhouettes, door tween, chase).
 */

const TILE = 32;
const MAP_COLS = 20;
const MAP_ROWS = 15;
const DOOR_TWEEN_MS = 280;
const CHASE_SPEED = 55;

export function createWorld(canvas) {
  const ctx = canvas.getContext("2d");
  const mapW = MAP_COLS * TILE;
  const mapH = MAP_ROWS * TILE;

  const mapBounds = {
    minX: TILE,
    minY: TILE,
    maxX: mapW - TILE * 2,
    maxY: mapH - TILE * 2,
  };

  /** Solid wall cells: border + a mid wall with a door gap */
  const walls = new Set();
  for (let x = 0; x < MAP_COLS; x++) {
    walls.add(key(x, 0));
    walls.add(key(x, MAP_ROWS - 1));
  }
  for (let y = 0; y < MAP_ROWS; y++) {
    walls.add(key(0, y));
    walls.add(key(MAP_COLS - 1, y));
  }
  // Interior divider with gap at (10, 7) for the door
  for (let y = 1; y < MAP_ROWS - 1; y++) {
    if (y === 7) continue;
    walls.add(key(10, y));
  }

  const player = {
    x: TILE * 3,
    y: TILE * 7,
    w: 20,
    h: 20,
    speed: 140,
  };

  let enemySeq = 0;
  /** @type {{ id: string, x: number, y: number, vx: number, vy: number, w: number, h: number }[]} */
  const enemies = [
    makeEnemy(TILE * 14, TILE * 4),
    makeEnemy(TILE * 16, TILE * 10),
  ];

  const doorHome = { x: TILE * 10 + 6, y: TILE * 7 + 6 };
  /**
   * @type {{
   *   id: string, x: number, y: number, homeX: number, homeY: number,
   *   open: boolean, w: number, h: number,
   *   drawX: number, drawY: number,
   *   tweenFromX: number, tweenFromY: number,
   *   tweenToX: number, tweenToY: number,
   *   tweenStart: number, tweenMs: number,
   *   slideOpen: number,
   * }[]}
   */
  const doors = [
    {
      id: "door_main",
      x: doorHome.x,
      y: doorHome.y,
      homeX: doorHome.x,
      homeY: doorHome.y,
      open: false,
      w: 20,
      h: 20,
      drawX: doorHome.x,
      drawY: doorHome.y,
      tweenFromX: doorHome.x,
      tweenFromY: doorHome.y,
      tweenToX: doorHome.x,
      tweenToY: doorHome.y,
      tweenStart: 0,
      tweenMs: 0,
      slideOpen: 0,
    },
  ];

  let itemSeq = 0;
  /** @type {{ id: string, name: string, x: number, y: number, w: number, h: number }[]} */
  const items = [
    makeItem("Keycard", TILE * 5, TILE * 4),
    makeItem("Battery", TILE * 7, TILE * 11),
  ];

  const keys = Object.create(null);
  let moveAccumLog = 0;

  function key(cx, cy) {
    return `${cx},${cy}`;
  }

  function makeEnemy(x, y) {
    enemySeq += 1;
    const angle = Math.random() * Math.PI * 2;
    return {
      id: `enemy_${enemySeq}`,
      x,
      y,
      vx: Math.cos(angle) * 40,
      vy: Math.sin(angle) * 40,
      w: 18,
      h: 18,
    };
  }

  function makeItem(name, x, y) {
    itemSeq += 1;
    return {
      id: `item_${itemSeq}_${name.toLowerCase()}`,
      name,
      x,
      y,
      w: 14,
      h: 14,
    };
  }

  function startDoorTween(door, toX, toY) {
    door.tweenFromX = door.drawX;
    door.tweenFromY = door.drawY;
    door.tweenToX = toX;
    door.tweenToY = toY;
    door.tweenStart = performance.now();
    door.tweenMs = DOOR_TWEEN_MS;
  }

  function updateDoorTweens() {
    const now = performance.now();
    for (const d of doors) {
      if (d.tweenMs > 0) {
        const t = Math.min(1, (now - d.tweenStart) / d.tweenMs);
        const ease = t * (2 - t);
        d.drawX = d.tweenFromX + (d.tweenToX - d.tweenFromX) * ease;
        d.drawY = d.tweenFromY + (d.tweenToY - d.tweenFromY) * ease;
        if (t >= 1) d.tweenMs = 0;
      } else {
        d.drawX = d.x;
        d.drawY = d.y;
      }
      const targetSlide = d.open ? 1 : 0;
      d.slideOpen += (targetSlide - d.slideOpen) * 0.18;
      if (Math.abs(d.slideOpen - targetSlide) < 0.01) d.slideOpen = targetSlide;
    }
  }

  function cellBlocked(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= MAP_COLS || cy >= MAP_ROWS) return true;
    return walls.has(key(cx, cy));
  }

  function rectBlocked(x, y, w, h) {
    const points = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
      [x + w / 2, y + h / 2],
    ];
    for (const [px, py] of points) {
      const cx = Math.floor(px / TILE);
      const cy = Math.floor(py / TILE);
      if (cellBlocked(cx, cy)) return true;
    }
    // Closed door blocks passage at its cell
    for (const d of doors) {
      if (d.open) continue;
      if (rectsOverlap(x, y, w, h, d.x, d.y, d.w, d.h)) return true;
    }
    return false;
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function dist(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return Math.hypot(dx, dy);
  }

  /**
   * Flood-fill walkability from player to door interact point.
   * Door is unreachable if we cannot path to an adjacent walkable cell
   * within interact range of the door center.
   */
  function isDoorReachable(door) {
    const doorCx = Math.floor((door.x + door.w / 2) / TILE);
    const doorCy = Math.floor((door.y + door.h / 2) / TILE);

    // If door itself sits inside a permanent wall cell (not the intentional gap), unreachable
    if (walls.has(key(doorCx, doorCy))) {
      return false;
    }

    const startCx = Math.floor((player.x + player.w / 2) / TILE);
    const startCy = Math.floor((player.y + player.h / 2) / TILE);
    const goalCells = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = doorCx + dx;
        const cy = doorCy + dy;
        if (!cellBlocked(cx, cy) || (cx === doorCx && cy === doorCy)) {
          goalCells.push(key(cx, cy));
        }
      }
    }

    const visited = new Set();
    const queue = [[startCx, startCy]];
    visited.add(key(startCx, startCy));

    while (queue.length) {
      const [cx, cy] = queue.shift();
      const k = key(cx, cy);
      if (goalCells.includes(k)) {
        return true;
      }
      const neighbors = [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ];
      for (const [nx, ny] of neighbors) {
        const nk = key(nx, ny);
        if (visited.has(nk)) continue;
        const isDoorCell = nx === doorCx && ny === doorCy;
        if (cellBlocked(nx, ny) && !isDoorCell) continue;
        visited.add(nk);
        queue.push([nx, ny]);
      }
    }
    return false;
  }

  /** Binds movement keys only; interact (E) is owned by main.js. */
  function bindInput() {
    window.addEventListener("keydown", (e) => {
      keys[e.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      keys[e.code] = false;
    });
  }

  function tryInteract(diagnostics) {
    // Pickup nearest item
    let nearestItem = null;
    let nearestDist = 36;
    for (const item of items) {
      const d = dist(
        player.x + player.w / 2,
        player.y + player.h / 2,
        item.x + item.w / 2,
        item.y + item.h / 2
      );
      if (d < nearestDist) {
        nearestDist = d;
        nearestItem = item;
      }
    }
    if (nearestItem) {
      diagnostics.logAction("pickup", {
        itemId: nearestItem.id,
        name: nearestItem.name,
        x: nearestItem.x,
        y: nearestItem.y,
      });
      return { type: "pickup", item: nearestItem };
    }

    // Toggle nearest door
    for (const door of doors) {
      const d = dist(
        player.x + player.w / 2,
        player.y + player.h / 2,
        door.x + door.w / 2,
        door.y + door.h / 2
      );
      if (d < 40 && worldIsDoorInteractable(door)) {
        door.open = !door.open;
        diagnostics.logAction("toggle_door", {
          doorId: door.id,
          open: door.open,
          x: door.x,
          y: door.y,
        });
        return { type: "toggle_door", door };
      }
    }

    diagnostics.logAction("interact", { result: "none" });
    return { type: "none" };
  }

  function worldIsDoorInteractable(door) {
    return !walls.has(
      key(
        Math.floor((door.x + door.w / 2) / TILE),
        Math.floor((door.y + door.h / 2) / TILE)
      )
    );
  }

  function isEnemyInside(e) {
    return (
      e.x >= mapBounds.minX &&
      e.x <= mapBounds.maxX &&
      e.y >= mapBounds.minY &&
      e.y <= mapBounds.maxY
    );
  }

  function update(dt, diagnostics) {
    let dx = 0;
    let dy = 0;
    if (keys.KeyW || keys.ArrowUp) dy -= 1;
    if (keys.KeyS || keys.ArrowDown) dy += 1;
    if (keys.KeyA || keys.ArrowLeft) dx -= 1;
    if (keys.KeyD || keys.ArrowRight) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy) || 1;
      const mx = (dx / len) * player.speed * dt;
      const my = (dy / len) * player.speed * dt;
      const nx = player.x + mx;
      const ny = player.y + my;
      if (!rectBlocked(nx, player.y, player.w, player.h)) player.x = nx;
      if (!rectBlocked(player.x, ny, player.w, player.h)) player.y = ny;

      moveAccumLog += dt;
      if (moveAccumLog >= 0.35) {
        moveAccumLog = 0;
        diagnostics.logAction("move", {
          x: Math.round(player.x),
          y: Math.round(player.y),
          dx: Math.sign(dx),
          dy: Math.sign(dy),
        });
      }
    }

    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;

    for (const e of enemies) {
      const inside = isEnemyInside(e);

      // Soft chase when in-bounds — contrast with OOB drift for diagnostics
      if (inside) {
        const ex = e.x + e.w / 2;
        const ey = e.y + e.h / 2;
        const toPlayerX = px - ex;
        const toPlayerY = py - ey;
        const len = Math.hypot(toPlayerX, toPlayerY) || 1;
        e.vx = (toPlayerX / len) * CHASE_SPEED;
        e.vy = (toPlayerY / len) * CHASE_SPEED;
      }

      let nx = e.x + e.vx * dt;
      let ny = e.y + e.vy * dt;
      // Only bounce if currently inside bounds (OOB enemies keep drifting — deliberate)
      if (inside) {
        if (rectBlocked(nx, e.y, e.w, e.h) || nx < mapBounds.minX || nx > mapBounds.maxX) {
          e.vx *= -1;
          nx = e.x;
        }
        if (rectBlocked(e.x, ny, e.w, e.h) || ny < mapBounds.minY || ny > mapBounds.maxY) {
          e.vy *= -1;
          ny = e.y;
        }
      }
      e.x = nx;
      e.y = ny;
    }

    updateDoorTweens();
  }

  function drawPlayerSprite(x, y, w, h) {
    // Distinct silhouette: body + head + shoulder accent
    ctx.fillStyle = "#3a9bc7";
    ctx.fillRect(x + 4, y + 8, w - 8, h - 8);
    ctx.fillStyle = "#5eb8e8";
    ctx.fillRect(x + 5, y + 2, w - 10, 8);
    ctx.fillStyle = "#e8f4fa";
    ctx.fillRect(x + 7, y + 4, 3, 3);
    ctx.fillRect(x + w - 10, y + 4, 3, 3);
    ctx.fillStyle = "#2a6f8f";
    ctx.fillRect(x + 2, y + 12, 4, 6);
    ctx.fillRect(x + w - 6, y + 12, 4, 6);
  }

  function drawEnemySprite(x, y, w, h, oob) {
    ctx.fillStyle = oob ? "#e85d5d" : "#d45d7a";
    // Diamond-ish body so chase / OOB reads differently from player box
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = oob ? "#ffd0d0" : "#2a1018";
    ctx.fillRect(x + w / 2 - 3, y + h / 2 - 2, 2, 2);
    ctx.fillRect(x + w / 2 + 1, y + h / 2 - 2, 2, 2);
    if (oob) {
      ctx.strokeStyle = "#ffaaaa";
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }
  }

  function drawDoorSprite(d) {
    const slide = d.slideOpen * 10;
    const x = d.drawX - slide;
    const y = d.drawY;
    ctx.fillStyle = d.open ? "#4db6a0" : "#c47b4a";
    ctx.fillRect(x, y, d.w, d.h);
    // Frame + handle so restore tween is readable
    ctx.strokeStyle = "#f0d6b0";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, d.w, d.h);
    ctx.fillStyle = "#2a2018";
    ctx.fillRect(x + d.w - 6, y + d.h / 2 - 2, 3, 4);
    if (d.x !== d.homeX || d.y !== d.homeY) {
      ctx.strokeStyle = "#e85d5d";
      ctx.strokeRect(x - 1, y - 1, d.w + 2, d.h + 2);
    }
  }

  function drawItemSprite(item) {
    const cx = item.x + item.w / 2;
    const cy = item.y + item.h / 2;
    ctx.fillStyle = "#e0b45a";
    ctx.beginPath();
    ctx.arc(cx, cy, item.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2210";
    ctx.fillRect(cx - 2, cy - 4, 4, 8);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Floor
    ctx.fillStyle = "#2d3b45";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grid
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= MAP_COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * TILE, 0);
      ctx.lineTo(x * TILE, mapH);
      ctx.stroke();
    }
    for (let y = 0; y <= MAP_ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * TILE);
      ctx.lineTo(mapW, y * TILE);
      ctx.stroke();
    }

    // Walls
    ctx.fillStyle = "#1a2229";
    for (const w of walls) {
      const [cx, cy] = w.split(",").map(Number);
      ctx.fillRect(cx * TILE, cy * TILE, TILE, TILE);
    }

    for (const d of doors) {
      drawDoorSprite(d);
    }

    for (const item of items) {
      drawItemSprite(item);
    }

    for (const e of enemies) {
      drawEnemySprite(e.x, e.y, e.w, e.h, !isEnemyInside(e));
    }

    drawPlayerSprite(player.x, player.y, player.w, player.h);

    // Legend
    ctx.fillStyle = "rgba(232,238,242,0.7)";
    ctx.font = "11px monospace";
    ctx.fillText("Player", 8, 14);
    ctx.fillStyle = "#5eb8e8";
    ctx.fillRect(52, 5, 10, 10);
  }

  /**
   * DELIBERATE BUG (enemy_oob): enemies spawning outside map bounds.
   */
  function spawnEnemyBuggy(diagnostics) {
    // DELIBERATE BUG: enemies spawning outside map bounds
    const x = mapBounds.maxX + TILE * 2 + Math.random() * 40;
    const y = -TILE + Math.random() * 20;
    const enemy = makeEnemy(x, y);
    enemies.push(enemy);
    diagnostics.logAction("spawn_enemy", {
      enemyId: enemy.id,
      x: Math.round(enemy.x),
      y: Math.round(enemy.y),
      buggy: true,
    });
    return enemy;
  }

  /**
   * DELIBERATE BUG (door_unreachable): move door into a wall cell.
   */
  function breakDoorPath(diagnostics) {
    const door = doors[0];
    // DELIBERATE BUG: doors becoming unreachable
    door.x = TILE * 0 + 6;
    door.y = TILE * 0 + 6;
    door.open = false;
    startDoorTween(door, door.x, door.y);
    diagnostics.logAction("break_door", {
      doorId: door.id,
      x: door.x,
      y: door.y,
    });
    return door;
  }

  function clampEnemiesInsideBounds() {
    let fixed = 0;
    for (const e of enemies) {
      const beforeX = e.x;
      const beforeY = e.y;
      e.x = Math.min(mapBounds.maxX, Math.max(mapBounds.minX, e.x));
      e.y = Math.min(mapBounds.maxY, Math.max(mapBounds.minY, e.y));
      // Prefer a known-good interior cell if still in a wall
      if (rectBlocked(e.x, e.y, e.w, e.h)) {
        e.x = TILE * 14;
        e.y = TILE * 8;
      }
      if (e.x !== beforeX || e.y !== beforeY) fixed += 1;
    }
    return fixed;
  }

  function restoreDoors() {
    let fixed = 0;
    for (const d of doors) {
      if (d.x !== d.homeX || d.y !== d.homeY || !isDoorReachable(d)) {
        d.x = d.homeX;
        d.y = d.homeY;
        startDoorTween(d, d.homeX, d.homeY);
        fixed += 1;
      }
    }
    return fixed;
  }

  function removeItem(item) {
    const idx = items.indexOf(item);
    if (idx >= 0) items.splice(idx, 1);
  }

  return {
    player,
    enemies,
    doors,
    items,
    mapBounds,
    bindInput,
    update,
    draw,
    tryInteract,
    spawnEnemyBuggy,
    breakDoorPath,
    clampEnemiesInsideBounds,
    restoreDoors,
    isDoorReachable,
    removeItem,
  };
}
