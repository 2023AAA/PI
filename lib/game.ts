// 坦克大战核心逻辑（与渲染无关）

export type Dir = "up" | "down" | "left" | "right";

export const TILE = 32; // 一格像素
export const COLS = 13; // 横向格数
export const ROWS = 13; // 纵向格数
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const TANK_SIZE = 28;

export type TileType = 0 | 1 | 2 | 3; // 0 空地 1 砖墙 2 钢墙 3 草地(可通行)

const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: "player" | "enemy";
  dead?: boolean;
}

export interface Tank {
  x: number;
  y: number;
  dir: Dir;
  hp: number;
  cooldown: number;
  type: "player" | "enemy";
  dead?: boolean;
  // 敌人 AI
  aiTimer?: number;
  aiDir?: Dir;
  speed: number;
}

export interface GameState {
  tiles: TileType[][];
  player: Tank;
  enemies: Tank[];
  bullets: Bullet[];
  score: number;
  lives: number;
  level: number;
  status: "playing" | "paused" | "won" | "lost";
  spawnTimer: number;
  maxEnemies: number;
  totalEnemies: number;
  spawnedEnemies: number;
  kills: number;
  baseAlive: boolean;
}

export const BASE_POS = { x: 6 * TILE, y: 12 * TILE };

function makeTiles(level: number): TileType[][] {
  const tiles: TileType[][] = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => 0 as TileType)
  );

  // 边界内随机性由关卡决定：生成砖墙图案
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const seed = (r * 17 + c * 31 + level * 101) % 11;
      if (seed < 3 && r > 0 && r < ROWS - 1 && c > 0 && c < COLS - 1) {
        tiles[r][c] = 1;
      }
    }
  }

  // 固定对称图案，避免出生点被堵
  const pattern: [number, number, TileType][] = [
    [2, 3, 1], [2, 9, 1], [3, 3, 2], [3, 9, 2],
    [4, 4, 1], [4, 8, 1], [5, 5, 1], [5, 7, 1],
    [6, 2, 1], [6, 10, 1], [7, 5, 1], [7, 7, 1],
    [8, 4, 2], [8, 8, 2], [9, 3, 1], [9, 9, 1],
    [4, 6, 3], [8, 6, 3], [10, 6, 1],
  ];
  for (const [r, c, t] of pattern) tiles[r][c] = t;

  // 清理出生区域
  const clear = (r: number, c: number) => {
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) tiles[rr][cc] = 0;
      }
  };
  clear(12, 4); // 玩家
  clear(0, 0); clear(0, 6); clear(0, 12); // 敌人出生点
  clear(11, 5); clear(11, 6); clear(11, 7); // 基地周围

  return tiles;
}

function makePlayer(): Tank {
  return {
    x: 4 * TILE + 2,
    y: 12 * TILE + 2,
    dir: "up",
    hp: 1,
    cooldown: 0,
    type: "player",
    speed: 2.0,
  };
}

const ENEMY_SPAWNS = [
  { x: 0, y: 0 },
  { x: 6 * TILE + 2, y: 0 },
  { x: 12 * TILE + 2, y: 0 },
];

function makeEnemy(idx: number): Tank {
  const s = ENEMY_SPAWNS[idx % ENEMY_SPAWNS.length];
  return {
    x: s.x,
    y: s.y,
    dir: "down",
    hp: 1,
    cooldown: Math.random() * 60,
    type: "enemy",
    aiTimer: 0,
    aiDir: "down",
    speed: 1.2,
  };
}

export function createGame(level = 1): GameState {
  return {
    tiles: makeTiles(level),
    player: makePlayer(),
    enemies: [],
    bullets: [],
    score: 0,
    lives: 3,
    level,
    status: "playing",
    spawnTimer: 0,
    maxEnemies: Math.min(3 + Math.floor(level / 2), 6),
    totalEnemies: 8 + level * 2,
    spawnedEnemies: 0,
    kills: 0,
    baseAlive: true,
  };
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

function rect(
  x: number,
  y: number,
  w = TANK_SIZE,
  h = TANK_SIZE
) {
  return { x, y, w, h };
}

function overlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
) {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

function hitsWall(tiles: TileType[][], x: number, y: number) {
  const box = rect(x, y);
  if (box.x < 0 || box.y < 0 || box.x + box.w > WIDTH || box.y + box.h > HEIGHT)
    return true;
  const c0 = Math.floor(box.x / TILE);
  const c1 = Math.floor((box.x + box.w - 1) / TILE);
  const r0 = Math.floor(box.y / TILE);
  const r1 = Math.floor((box.y + box.h - 1) / TILE);
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const t = tiles[r]?.[c];
      if (t === 1 || t === 2) return true;
    }
  // 基地
  if (overlap(box, rect(BASE_POS.x + 2, BASE_POS.y + 2, TILE - 4, TILE - 4)))
    return true;
  return false;
}

function tankHitsTank(a: Tank, x: number, y: number, others: Tank[]) {
  const box = rect(x, y);
  return others.some((o) => !o.dead && o !== a && overlap(box, rect(o.x, o.y)));
}

function tryMove(
  state: GameState,
  tank: Tank,
  dir: Dir,
  dist: number
) {
  tank.dir = dir;
  const v = DIR_VEC[dir];
  const nx = tank.x + v.x * dist;
  const ny = tank.y + v.y * dist;
  const others = [state.player, ...state.enemies];
  if (!hitsWall(state.tiles, nx, ny) && !tankHitsTank(tank, nx, ny, others)) {
    tank.x = nx;
    tank.y = ny;
  }
}

function fire(state: GameState, tank: Tank) {
  const v = DIR_VEC[tank.dir];
  const cx = tank.x + TANK_SIZE / 2 + v.x * (TANK_SIZE / 2 + 4);
  const cy = tank.y + TANK_SIZE / 2 + v.y * (TANK_SIZE / 2 + 4);
  state.bullets.push({
    x: cx - 3,
    y: cy - 3,
    vx: v.x * 5,
    vy: v.y * 5,
    owner: tank.type,
  });
}

function pickAiDir(state: GameState, e: Tank): Dir {
  // 简单 AI：朝玩家/基地方向偏好，随机扰动
  const targetX = Math.random() < 0.6 ? BASE_POS.x : state.player.x;
  const targetY = Math.random() < 0.6 ? BASE_POS.y : state.player.y;
  const dx = targetX - e.x;
  const dy = targetY - e.y;
  const opts: Dir[] = [];
  if (Math.abs(dx) > Math.abs(dy)) {
    opts.push(dx > 0 ? "right" : "left", dy > 0 ? "down" : "up");
  } else {
    opts.push(dy > 0 ? "down" : "up", dx > 0 ? "right" : "left");
  }
  opts.push("up", "down", "left", "right");
  // 挑选第一个可行方向
  for (const d of opts) {
    const v = DIR_VEC[d];
    const nx = e.x + v.x * 4;
    const ny = e.y + v.y * 4;
    const others = [state.player, ...state.enemies];
    if (!hitsWall(state.tiles, nx, ny) && !tankHitsTank(e, nx, ny, others))
      return d;
  }
  return opts[0];
}

export function update(state: GameState, input: InputState, dt: number) {
  if (state.status !== "playing") return;
  const steps = Math.max(1, Math.round(dt / 16.67));

  for (let step = 0; step < steps; step++) {
    // 玩家移动
    const p = state.player;
    if (!p.dead) {
      if (input.up) tryMove(state, p, "up", p.speed);
      else if (input.down) tryMove(state, p, "down", p.speed);
      else if (input.left) tryMove(state, p, "left", p.speed);
      else if (input.right) tryMove(state, p, "right", p.speed);

      p.cooldown = Math.max(0, p.cooldown - 1);
      if (input.fire && p.cooldown === 0) {
        fire(state, p);
        p.cooldown = 18;
      }
    }

    // 敌人 AI
    for (const e of state.enemies) {
      if (e.dead) continue;
      e.aiTimer = (e.aiTimer ?? 0) - 1;
      if (e.aiTimer <= 0 || e.dir !== e.aiDir) {
        e.aiDir = pickAiDir(state, e);
        e.aiTimer = 30 + Math.floor(Math.random() * 60);
      }
      tryMove(state, e, e.aiDir!, e.speed);
      e.cooldown = Math.max(0, e.cooldown - 1);
      if (e.cooldown === 0 && Math.random() < 0.04) {
        fire(state, e);
        e.cooldown = 50 + Math.floor(Math.random() * 40);
      }
    }

    // 子弹移动与碰撞
    for (const b of state.bullets) {
      if (b.dead) continue;
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < 0 || b.y < 0 || b.x > WIDTH || b.y > HEIGHT) {
        b.dead = true;
        continue;
      }
      // 墙
      const c = Math.floor((b.x + 3) / TILE);
      const r = Math.floor((b.y + 3) / TILE);
      const t = state.tiles[r]?.[c];
      if (t === 1) {
        state.tiles[r][c] = 0;
        b.dead = true;
        continue;
      }
      if (t === 2) {
        b.dead = true;
        continue;
      }
      // 基地
      if (
        overlap(
          rect(b.x, b.y, 6, 6),
          rect(BASE_POS.x + 2, BASE_POS.y + 2, TILE - 4, TILE - 4)
        )
      ) {
        state.baseAlive = false;
        b.dead = true;
        state.status = "lost";
        return;
      }
      // 坦克
      if (b.owner === "player") {
        for (const e of state.enemies) {
          if (!e.dead && overlap(rect(b.x, b.y, 6, 6), rect(e.x, e.y))) {
            e.dead = true;
            b.dead = true;
            state.score += 100;
            state.kills++;
            break;
          }
        }
      } else {
        const pl = state.player;
        if (!pl.dead && overlap(rect(b.x, b.y, 6, 6), rect(pl.x, pl.y))) {
          b.dead = true;
          state.lives -= 1;
          if (state.lives <= 0) {
            state.status = "lost";
            return;
          }
          // 重生
          pl.x = 4 * TILE + 2;
          pl.y = 12 * TILE + 2;
          pl.dir = "up";
        }
      }
    }
    state.bullets = state.bullets.filter((b) => !b.dead);

    // 子弹互撞
    for (let i = 0; i < state.bullets.length; i++)
      for (let j = i + 1; j < state.bullets.length; j++) {
        const a = state.bullets[i], c2 = state.bullets[j];
        if (a.owner !== c2.owner && overlap(rect(a.x, a.y, 6, 6), rect(c2.x, c2.y, 6, 6))) {
          a.dead = true;
          c2.dead = true;
        }
      }
    state.bullets = state.bullets.filter((b) => !b.dead);

    // 敌人刷新
    state.enemies = state.enemies.filter((e) => !e.dead);
    state.spawnTimer--;
    if (
      state.spawnTimer <= 0 &&
      state.enemies.length < state.maxEnemies &&
      state.spawnedEnemies < state.totalEnemies
    ) {
      state.enemies.push(makeEnemy(state.spawnedEnemies));
      state.spawnedEnemies++;
      state.spawnTimer = 120;
    }

    // 胜利判定
    if (
      state.spawnedEnemies >= state.totalEnemies &&
      state.enemies.length === 0
    ) {
      state.status = "won";
      return;
    }
  }
}
