"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createGame,
  update,
  GameState,
  InputState,
  TILE,
  TANK_SIZE,
  BASE_POS,
  WIDTH,
  HEIGHT,
} from "@/lib/game";

const COLORS = {
  ground: "#1a1a2e",
  grid: "#22223a",
  brick: "#b5432f",
  brickLine: "#e0765c",
  steel: "#8d99ae",
  steelLine: "#c8d1de",
  grass: "#2d6a4f",
  player: "#e6c34a",
  playerBarrel: "#fff3b0",
  enemy: "#e05c5c",
  enemyBarrel: "#ffb3b3",
  bullet: "#fff",
  base: "#7ef0b0",
};

function drawTank(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: string,
  body: string,
  barrel: string
) {
  const s = TANK_SIZE;
  const cx = x + s / 2;
  const cy = y + s / 2;
  ctx.save();
  ctx.translate(cx, cy);
  const angle =
    dir === "up" ? 0 : dir === "right" ? Math.PI / 2 : dir === "down" ? Math.PI : -Math.PI / 2;
  ctx.rotate(angle);

  // 履带
  ctx.fillStyle = "#333";
  ctx.fillRect(-s / 2, -s / 2, s * 0.22, s);
  ctx.fillRect(s / 2 - s * 0.22, -s / 2, s * 0.22, s);
  ctx.fillStyle = "#555";
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(-s / 2, -s / 2 + i * (s / 5) + 2, s * 0.22, 2);
    ctx.fillRect(s / 2 - s * 0.22, -s / 2 + i * (s / 5) + 2, s * 0.22, 2);
  }
  // 车身
  ctx.fillStyle = body;
  ctx.fillRect(-s / 2 + s * 0.24, -s / 2 + s * 0.08, s * 0.52, s * 0.84);
  // 炮塔
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  // 炮管
  ctx.fillStyle = barrel;
  ctx.fillRect(-s * 0.06, -s / 2 - s * 0.14, s * 0.12, s * 0.42);
  ctx.restore();
}

function drawBase(ctx: CanvasRenderingContext2D, alive: boolean) {
  const x = BASE_POS.x;
  const y = BASE_POS.y;
  ctx.fillStyle = alive ? COLORS.base : "#444";
  ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
  ctx.strokeStyle = "#0b3d2c";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
  if (alive) {
    ctx.fillStyle = "#0b3d2c";
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function render(ctx: CanvasRenderingContext2D, state: GameState) {
  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 网格
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let i = 1; i < WIDTH / TILE; i++) {
    ctx.beginPath();
    ctx.moveTo(i * TILE, 0);
    ctx.lineTo(i * TILE, HEIGHT);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * TILE);
    ctx.lineTo(WIDTH, i * TILE);
    ctx.stroke();
  }

  // 地图
  for (let r = 0; r < state.tiles.length; r++)
    for (let c = 0; c < state.tiles[r].length; c++) {
      const t = state.tiles[r][c];
      const x = c * TILE;
      const y = r * TILE;
      if (t === 1) {
        ctx.fillStyle = COLORS.brick;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = COLORS.brickLine;
        for (let i = 0; i < 4; i++) {
          const off = i % 2 === 0 ? 0 : TILE / 4;
          ctx.fillRect(x + off, y + i * (TILE / 4), TILE / 2, 1);
          ctx.fillRect(x + off + TILE / 2, y + i * (TILE / 4), TILE / 2, 1);
        }
      } else if (t === 2) {
        ctx.fillStyle = COLORS.steel;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = COLORS.steelLine;
        ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
      } else if (t === 3) {
        ctx.fillStyle = COLORS.grass;
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(x + Math.random() * TILE, y + Math.random() * TILE, 2, 5);
        }
      }
    }

  drawBase(ctx, state.baseAlive);

  // 敌人
  for (const e of state.enemies)
    drawTank(ctx, e.x, e.y, e.dir, COLORS.enemy, COLORS.enemyBarrel);

  // 玩家
  const p = state.player;
  drawTank(ctx, p.x, p.y, p.dir, COLORS.player, COLORS.playerBarrel);

  // 子弹
  ctx.fillStyle = COLORS.bullet;
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x + 3, b.y + 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(createGame(1));
  const inputRef = useRef<InputState>({
    up: false,
    down: false,
    left: false,
    right: false,
    fire: false,
  });
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(0);

  const [hud, setHud] = useState({
    score: 0,
    lives: 3,
    level: 1,
    status: "playing" as GameState["status"],
    kills: 0,
    total: stateRef.current.totalEnemies,
  });

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setHud({
      score: s.score,
      lives: s.lives,
      level: s.level,
      status: s.status,
      kills: s.kills,
      total: s.totalEnemies,
    });
  }, []);

  const start = useCallback((level: number) => {
    stateRef.current = createGame(level);
    lastRef.current = 0;
    syncHud();
  }, [syncHud]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    ctx.scale(dpr, dpr);

    const loop = (t: number) => {
      const dt = lastRef.current ? Math.min(t - lastRef.current, 50) : 16.67;
      lastRef.current = t;
      update(stateRef.current, inputRef.current, dt);
      render(ctx, stateRef.current);
      syncHud();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [syncHud]);

  useEffect(() => {
    const keyMap: Record<string, keyof InputState> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
      " ": "fire",
    };
    const down = (e: KeyboardEvent) => {
      const k = keyMap[e.key] ?? keyMap[e.key.toLowerCase()];
      if (k) {
        inputRef.current[k] = true;
        e.preventDefault();
      }
      if (e.key === "p" || e.key === "P") {
        const s = stateRef.current;
        if (s.status === "playing") s.status = "paused";
        else if (s.status === "paused") s.status = "playing";
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = keyMap[e.key] ?? keyMap[e.key.toLowerCase()];
      if (k) {
        inputRef.current[k] = false;
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  const statusText: Record<string, string> = {
    playing: "进行中",
    paused: "已暂停",
    won: "胜利！",
    lost: "失败",
  };

  return (
    <div className="game-wrap">
      <div className="hud">
        <div>
          <span className="label">得分</span>
          <span className="value">{hud.score}</span>
        </div>
        <div>
          <span className="label">生步</span>
          <span className="value">{"❤".repeat(Math.max(hud.lives, 0))}</span>
        </div>
        <div>
          <span className="label">关卡</span>
          <span className="value">{hud.level}</span>
        </div>
        <div>
          <span className="label">击毁</span>
          <span className="value">
            {hud.kills}/{hud.total}
          </span>
        </div>
        <div>
          <span className="label">状态</span>
          <span className={`value status ${hud.status}`}>{statusText[hud.status]}</span>
        </div>
      </div>

      <div className="canvas-box">
        <canvas
          ref={canvasRef}
          style={{ width: WIDTH, height: HEIGHT }}
          className="canvas"
        />
        {hud.status === "paused" && (
          <div className="overlay">
            <h2>已暂停</h2>
            <p>按 P 继续</p>
          </div>
        )}
        {(hud.status === "won" || hud.status === "lost") && (
          <div className="overlay">
            <h2>{hud.status === "won" ? "🎉 胜利！" : "💥 基地被摧毁"}</h2>
            <p>最终得分：{hud.score}</p>
            <div className="buttons">
              <button onClick={() => start(hud.level)}>重玩本关</button>
              {hud.status === "won" && (
                <button className="primary" onClick={() => start(hud.level + 1)}>
                  下一关 →
                </button>
              )}
              <button onClick={() => start(1)}>重新开始</button>
            </div>
          </div>
        )}
      </div>

      <div className="controls">
        <span>
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> / 方向键 移动
        </span>
        <span>
          <kbd>空格</kbd> 开火
        </span>
        <span>
          <kbd>P</kbd> 暂停
        </span>
      </div>
    </div>
  );
}
