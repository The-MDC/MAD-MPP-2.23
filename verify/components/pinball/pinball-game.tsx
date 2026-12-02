"use client";

/**
 * GAFFE-O-MATIC, the MADHAT'r roast pinball (MASTER Workstream P).
 *
 * The screen: a canvas, a HUD, keyboard and touch controls, the MADHAT'r's captions,
 * settings (heat, no-roast mode, reduced flashing) and the game-over card. The game
 * itself is lib/pinball/engine.ts, stepped at a fixed rate; this file only draws it,
 * feeds it input and records that input so the server can replay the run.
 *
 * Guardrails carried into the UI (design Part 2 §6 and Part 3 §9): roasts never touch
 * a score; a no-roast mode; captions for every line; reduced flashing; a visible
 * session clock and a "you've played a while" note; earnings are never flashed and
 * never put on the share card; GamBits are labelled "not wages" and the earn switch is the platform's.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  BALL_R,
  BALLS_PER_GAME,
  DT,
  FLIPPER_THICKNESS,
  MAX_GAFFES,
  createGame,
  drainEvents,
  flipperSegment,
  step,
  type GameState,
  type Missions,
  type PinballEvent,
  type TickInput,
  type Verdict,
} from "@/lib/pinball/engine";
import { CAST, PLAYFIELD, TABLES, TABLE_ORDER, type TableDef, type TableId } from "@/lib/pinball/tables";
import { dailyTable, type DailyTable } from "@/lib/pinball/daily";
import { InputRecorder } from "@/lib/pinball/replay";
import { HEATS, roastEventFor, roastFor, roastPriority, type Heat, type RoastEvent } from "@/lib/pinball/roasts";
import { TRADE_IN_LOT, TRADE_IN_LOT_USD } from "@/lib/pinball/earn";

const W = PLAYFIELD.width;
const H = PLAYFIELD.height;
const RED = "#f5242a";
const GOLD = "#d69d41";
const GLOVE = "#ffd23f";
const PINK = "#ff4fa3";
const CYAN = "#5ad7ff";
const INK = "#0a0a0f";
const REMINDER_SECONDS = 45 * 60;
const ROAST_GAP_MS = 2200;
const CAPTION_MS = 3800;

interface Settings {
  heat: Heat;
  roasts: boolean;
  reduceFlash: boolean;
}

const DEFAULT_SETTINGS: Settings = { heat: "mild", roasts: true, reduceFlash: false };

interface Hud {
  score: number;
  ballNumber: number;
  ballsLeft: number;
  multiplier: number;
  gaffes: number;
  phase: GameState["phase"];
  charge: number;
  chaosLeft: number;
  ballSaveLeft: number;
  escapeLeft: number;
  tilted: boolean;
  missions: Missions;
  balls: number;
}

interface GameOverInfo {
  score: number;
  verdict: Verdict;
  roast: string | null;
  best: number;
  newBest: boolean;
}

interface ServerResult {
  state: "idle" | "sending" | "verified" | "mismatch" | "rejected" | "error";
  score?: number;
  reason?: string;
}

interface Run {
  runId: string | null;
  mode: "practice" | "recorded";
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or blocked storage: settings just do not persist */
  }
}

function readBest(tableId: TableId): number {
  try {
    return Number(window.localStorage.getItem(`mg.pinball.best.${tableId}`) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function writeBest(tableId: TableId, score: number): void {
  try {
    window.localStorage.setItem(`mg.pinball.best.${tableId}`, String(score));
  } catch {
    /* ignore */
  }
}

const fmt = (n: number) => n.toLocaleString("en-US");
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function hudOf(s: GameState): Hud {
  return {
    score: s.score,
    ballNumber: s.ballNumber,
    ballsLeft: s.ballsLeft,
    multiplier: s.multiplier,
    gaffes: s.gaffes,
    phase: s.phase,
    charge: s.charge,
    chaosLeft: Math.max(0, s.chaosUntil - s.t),
    ballSaveLeft: Math.max(0, s.ballSaveUntil - s.t),
    escapeLeft: Math.max(0, s.escapeUntil - s.t),
    tilted: s.tilted,
    missions: { ...s.missions },
    balls: s.balls.length + s.pendingBalls,
  };
}

/* ── Drawing ─────────────────────────────────────────────────────────────── */

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, lit: boolean, flash: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r + 3 : (r + 3) * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = flash ? "#fff" : lit ? GOLD : "rgba(214,157,65,0.25)";
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawScale(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, label: string, lit: boolean, next: boolean, flash: boolean) {
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = flash ? "#fff" : lit ? CYAN : "rgba(90,215,255,0.18)";
  ctx.fill();
  ctx.strokeStyle = next ? "#fff" : CYAN;
  ctx.lineWidth = next ? 2.5 : 1.5;
  ctx.stroke();
  ctx.fillStyle = lit || flash ? INK : CYAN;
  ctx.font = "bold 10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 0.5);
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, flash: boolean) {
  const s = r / 10;
  ctx.beginPath();
  ctx.moveTo(x, y + 9 * s);
  ctx.bezierCurveTo(x - 14 * s, y - 1 * s, x - 7 * s, y - 12 * s, x, y - 5 * s);
  ctx.bezierCurveTo(x + 7 * s, y - 12 * s, x + 14 * s, y - 1 * s, x, y + 9 * s);
  ctx.fillStyle = flash ? "#fff" : PINK;
  ctx.fill();
  // the crack
  ctx.beginPath();
  ctx.moveTo(x, y - 5 * s);
  ctx.lineTo(x - 2 * s, y);
  ctx.lineTo(x + 2 * s, y + 3 * s);
  ctx.lineTo(x, y + 8 * s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawBumper(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, flash: boolean, chaos: boolean) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  g.addColorStop(0, flash ? "#fff" : "#ff8a8d");
  g.addColorStop(1, chaos ? "#ff0040" : RED);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = flash ? "#fff" : GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Senator Windbag's angry brows
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y - r * 0.3);
  ctx.lineTo(x - r * 0.12, y - r * 0.12);
  ctx.moveTo(x + r * 0.5, y - r * 0.3);
  ctx.lineTo(x + r * 0.12, y - r * 0.12);
  ctx.stroke();
}

function drawBust(ctx: CanvasRenderingContext2D) {
  // The MADHAT'r bust looming over the Top-Hat Tavern: red head, top hat, neon band.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(186, 420, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111";
  ctx.fillRect(126, 236, 120, 100);
  ctx.fillRect(100, 330, 172, 16);
  ctx.fillStyle = PINK;
  ctx.fillRect(126, 306, 120, 10);
  ctx.restore();
}

function draw(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  flashes: Map<string, number>,
  lightShowUntil: number,
  settings: Settings,
) {
  const t = s.table;
  const now = s.t;
  const flash = (id: string) => (flashes.get(id) ?? -1) > now;
  const show = !settings.reduceFlash && lightShowUntil > now;
  const chaos = s.chaosUntil > now;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#14101c");
  bg.addColorStop(1, INK);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (t.tutorial) drawBust(ctx);

  if (chaos) {
    ctx.strokeStyle = settings.reduceFlash ? "rgba(245,36,42,0.6)" : `rgba(245,36,42,${0.4 + 0.4 * Math.abs(Math.sin(now * 8))})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }

  // Multiplier lanes (Chad Leverage).
  for (const sn of t.sensors) {
    if (sn.kind !== "lane") continue;
    const lit = s.lanesLit[sn.id] || show;
    ctx.fillStyle = lit ? "rgba(214,157,65,0.85)" : "rgba(214,157,65,0.12)";
    ctx.fillRect(sn.x, sn.y, sn.w, sn.h);
    ctx.fillStyle = lit ? INK : GOLD;
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sn.label ?? "", sn.x + sn.w / 2, sn.y + sn.h / 2);
  }

  // Trapdoor.
  if (t.trapdoor) {
    const td = t.trapdoor;
    ctx.beginPath();
    ctx.arc(td.x, td.y, td.r, 0, Math.PI * 2);
    ctx.fillStyle = s.trapdoorOpen ? "#000" : "rgba(255,255,255,0.04)";
    ctx.fill();
    ctx.strokeStyle = s.trapdoorOpen ? RED : "rgba(255,255,255,0.2)";
    ctx.lineWidth = s.trapdoorOpen ? 3 : 1;
    ctx.setLineDash(s.trapdoorOpen ? [] : [4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Walls and slingshots.
  ctx.lineCap = "round";
  for (const w of t.walls) {
    ctx.beginPath();
    ctx.moveTo(w.a.x, w.a.y);
    ctx.lineTo(w.b.x, w.b.y);
    ctx.strokeStyle = w.kick ? RED : w.oneWay ? "rgba(214,157,65,0.5)" : GOLD;
    ctx.lineWidth = w.kick ? 4 : 3;
    ctx.stroke();
  }

  for (const b of t.bumpers) drawBumper(ctx, b.x, b.y, b.r, flash(b.id) || show, chaos);

  for (const tg of t.targets) {
    const f = flash(tg.id);
    if (tg.kind === "star") drawStar(ctx, tg.x, tg.y, tg.r, !!s.starsLit[tg.id] || show, f);
    else if (tg.kind === "scale") drawScale(ctx, tg.x, tg.y, tg.r, tg.label ?? "", (tg.order ?? 0) <= s.seqProgress, tg.order === s.seqProgress + 1, f);
    else if (tg.kind === "heart") drawHeart(ctx, tg.x, tg.y, tg.r, f);
    else {
      const lit = tg.kind === "rug" ? !!s.rugLit[tg.id] : s.escapeUntil > now;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.r + 2, 0, Math.PI * 2);
      ctx.fillStyle = f ? "#fff" : lit ? RED : "rgba(245,36,42,0.2)";
      ctx.fill();
      ctx.strokeStyle = RED;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = lit || f ? "#fff" : RED;
      ctx.font = `bold ${tg.kind === "exit" ? 8 : 10}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tg.label ?? "", tg.x, tg.y + 0.5);
    }
  }

  // Flippers: the MADHAT'r's yellow gloves.
  for (const f of s.flippers) {
    const seg = flipperSegment(f);
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.strokeStyle = s.tilted ? "#666" : GLOVE;
    ctx.lineWidth = FLIPPER_THICKNESS * 2;
    ctx.stroke();
  }

  // Plunger and its charge.
  const p = t.plunger;
  const compress = s.phase === "ready" ? s.charge * 12 : 0;
  ctx.fillStyle = "#888";
  ctx.fillRect(p.x - 8, p.y + BALL_R + compress, 16, 704 - (p.y + BALL_R + compress));
  if (s.phase === "ready") {
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(t.laneX + 4, 420, 6, 240);
    ctx.fillStyle = s.charge >= 0.15 ? GLOVE : "#777";
    ctx.fillRect(t.laneX + 4, 660 - 240 * s.charge, 6, 240 * s.charge);
  }

  // Balls.
  for (const b of s.balls) {
    if (b.underworldUntil > 0) continue;
    const g = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, BALL_R);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, chaos ? "#ff9aa0" : "#9aa3b2");
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  if (s.tilted) {
    ctx.fillStyle = "rgba(10,10,15,0.55)";
    ctx.fillRect(0, 300, W, 90);
    ctx.fillStyle = RED;
    ctx.font = "900 54px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TILT", W / 2, 345);
  }
}

/* ── Component ───────────────────────────────────────────────────────────── */

const MISSION_LABELS: Array<[keyof Missions, string]> = [
  ["group", "Light all three stars"],
  ["sequence", "Scales in order: 1, 2, 3"],
  ["multiball", "Start a multiball"],
  ["x8", "Reach multiplier x8"],
];

const btn: CSSProperties = {
  flex: 1,
  minHeight: 56,
  border: `1px solid ${GOLD}`,
  borderRadius: 12,
  background: "rgba(214,157,65,0.12)",
  color: "#f4efe6",
  fontWeight: 900,
  fontSize: 13,
  letterSpacing: 0.5,
  touchAction: "none",
  userSelect: "none",
};

export default function PinballGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tableId, setTableId] = useState<TableId>("lounge");
  const [daily, setDaily] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [hud, setHud] = useState<Hud>(() => hudOf(createGame("lounge")));
  const [caption, setCaption] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState<GameOverInfo | null>(null);
  const [server, setServer] = useState<ServerResult>({ state: "idle" });
  const [run, setRun] = useState<Run>({ runId: null, mode: "practice" });
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [reminder, setReminder] = useState(false);
  const [best, setBest] = useState(0);
  // Date-dependent, so set on the client only (no server/client mismatch around midnight UTC).
  const [today, setToday] = useState<DailyTable | null>(null);

  const gameRef = useRef<GameState>(createGame("lounge"));
  const recorderRef = useRef(new InputRecorder());
  const keysRef = useRef({ left: false, right: false, launch: false });
  const nudgeRef = useRef<-1 | 0 | 1 | null>(null);
  const pausedRef = useRef(false);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  const flashesRef = useRef(new Map<string, number>());
  const lightShowRef = useRef(0);
  const roastRef = useRef<{ line: string | null; at: number; priority: number }>({ line: null, at: 0, priority: 0 });
  const captionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstGameRef = useRef(true);
  const sessionRef = useRef({ seconds: 0, reminded: false });
  const runRef = useRef<Run>({ runId: null, mode: "practice" });
  const gameOverRef = useRef<(s: GameState) => void>(() => {});

  /* settings, and today's table */
  useEffect(() => {
    const s = readJson<Settings>("mg.pinball.settings", DEFAULT_SETTINGS);
    settingsRef.current = s;
    setSettings(s);
    setToday(dailyTable());
  }, []);

  const updateSettings = (patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    writeJson("mg.pinball.settings", next);
  };

  const say = useCallback((event: RoastEvent, force = false) => {
    const st = settingsRef.current;
    if (!st.roasts) return;
    const pr = roastPriority(event);
    const nowMs = performance.now();
    const r = roastRef.current;
    if (!force && nowMs - r.at < ROAST_GAP_MS && pr <= r.priority) return;
    const line = roastFor(event, st.heat, r.line);
    if (!line) return;
    roastRef.current = { line, at: nowMs, priority: pr };
    setCaption(line);
    if (captionTimer.current) clearTimeout(captionTimer.current);
    captionTimer.current = setTimeout(() => setCaption(null), CAPTION_MS);
  }, []);

  /* starting a game: a recorded run when signed in, practice otherwise */
  const startGame = useCallback(
    async (id: TableId, isDaily: boolean) => {
      const chosen = isDaily ? dailyTable().tableId : id;
      gameRef.current = createGame(chosen);
      recorderRef.current = new InputRecorder();
      flashesRef.current.clear();
      lightShowRef.current = 0;
      nudgeRef.current = null;
      setGameOver(null);
      setServer({ state: "idle" });
      setHud(hudOf(gameRef.current));
      setBest(readBest(chosen));
      runRef.current = { runId: null, mode: "practice" };
      setRun(runRef.current);
      try {
        const res = await fetch("/api/v1/pinball/runs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(isDaily ? { daily: true } : { tableId: chosen }),
        });
        const json = (await res.json().catch(() => null)) as { success?: boolean; runId?: string } | null;
        if (res.ok && json?.success && json.runId && gameRef.current.table.id === chosen) {
          runRef.current = { runId: json.runId, mode: "recorded" };
          setRun(runRef.current);
        }
      } catch {
        /* offline or signed out: practice */
      }
    },
    [],
  );

  useEffect(() => {
    void startGame(tableId, daily);
  }, [tableId, daily, startGame]);

  /* game over: verdict card, personal best, server verification (re-bound every render so it sees current state) */
  useEffect(() => {
  gameOverRef.current = (s: GameState) => {
    const verdict = s.verdict ?? "NGMI";
    const prior = readBest(s.table.id);
    const newBest = s.score > prior;
    if (newBest) writeBest(s.table.id, s.score);
    const ev = roastEventFor({ type: "GAME_OVER", t: s.t, detail: verdict });
    const line = ev && settingsRef.current.roasts ? roastFor(ev, settingsRef.current.heat, roastRef.current.line) : null;
    setGameOver({ score: s.score, verdict, roast: line, best: Math.max(prior, s.score), newBest });
    setBest(Math.max(prior, s.score));
    if (newBest && prior > 0) say("PERSONAL_BEST", true);
    else if (line) {
      setCaption(line);
      roastRef.current = { line, at: performance.now(), priority: 5 };
    }
    if (daily && s.table.id === dailyTable().tableId) say("DAILY_DONE", true);

    const r = runRef.current;
    if (r.mode === "recorded" && r.runId) {
      setServer({ state: "sending" });
      fetch(`/api/v1/pinball/runs/${r.runId}/finish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ log: recorderRef.current.toLog(), ticks: s.tick, claimedScore: s.score }),
      })
        .then(async (res) => {
          const json = (await res.json().catch(() => null)) as { success?: boolean; score?: number; reason?: string } | null;
          if (res.ok && json?.success && typeof json.score === "number") {
            setServer({ state: json.score === s.score ? "verified" : "mismatch", score: json.score });
          } else if (res.status === 409) {
            setServer({ state: "rejected", reason: json?.reason });
          } else {
            setServer({ state: "error" });
          }
        })
        .catch(() => setServer({ state: "error" }));
    }
  };
  });

  /* events from the engine: flashes, the light show, roasts */
  const handleEvents = useCallback(
    (s: GameState, events: PinballEvent[]) => {
      for (const e of events) {
        if (e.id) flashesRef.current.set(e.id, s.t + 0.15);
        if (e.type === "GROUP_COMPLETE" || e.type === "SEQUENCE_COMPLETE" || e.type === "MULTIPLIER") lightShowRef.current = s.t + 0.8;
        if (e.type === "LAUNCH" && firstGameRef.current) {
          firstGameRef.current = false;
          say("FIRST_GAME", true);
          continue;
        }
        if (e.type === "GAME_OVER") {
          gameOverRef.current(s);
          continue;
        }
        const r = roastEventFor(e);
        if (r) say(r);
      }
    },
    [say],
  );

  /* the loop: fixed ticks, recorded input, one draw per frame */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    let last: number | null = null;
    let acc = 0;
    let hudAt = 0;
    const paint = () => draw(ctx, gameRef.current, flashesRef.current, lightShowRef.current, settingsRef.current);
    paint(); // paint once synchronously: never depend on rAF alone for the first frame

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = gameRef.current;
      if (pausedRef.current || s.phase === "gameOver") {
        last = now;
        paint();
        return;
      }
      acc += Math.min(0.1, last === null ? 0 : (now - last) / 1000);
      last = now;
      let ticks = 0;
      while (acc >= DT && ticks < 24) {
        const input: TickInput = { ...keysRef.current, nudge: nudgeRef.current };
        nudgeRef.current = null;
        recorderRef.current.record(s.tick, input);
        step(s, input);
        if (s.phase === "playing") sessionRef.current.seconds += DT;
        handleEvents(s, drainEvents(s));
        acc -= DT;
        ticks++;
      }
      if (ticks === 24) acc = 0; // a stalled tab does not fast-forward the game
      paint();
      if (now - hudAt > 100) {
        hudAt = now;
        setHud(hudOf(s));
        setSessionSeconds(Math.floor(sessionRef.current.seconds));
        if (!sessionRef.current.reminded && sessionRef.current.seconds >= REMINDER_SECONDS) {
          sessionRef.current.reminded = true;
          setReminder(true);
        }
      }
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      if (document.hidden) {
        pausedRef.current = true;
        setPaused(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [handleEvents]);

  /* keyboard */
  useEffect(() => {
    const isField = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    const set = (e: KeyboardEvent, down: boolean) => {
      if (isField(e.target)) return;
      const k = keysRef.current;
      switch (e.code) {
        case "ArrowLeft":
        case "KeyA":
        case "KeyZ":
        case "ShiftLeft":
          k.left = down;
          break;
        case "ArrowRight":
        case "KeyD":
        case "KeyM":
        case "Slash":
        case "ShiftRight":
          k.right = down;
          break;
        case "Space":
        case "ArrowDown":
        case "Enter":
          k.launch = down;
          break;
        case "ArrowUp":
        case "KeyW":
        case "KeyN":
          if (down && !e.repeat) nudgeRef.current = 0;
          break;
        case "KeyQ":
          if (down && !e.repeat) nudgeRef.current = -1;
          break;
        case "KeyE":
          if (down && !e.repeat) nudgeRef.current = 1;
          break;
        case "KeyP":
        case "Escape":
          if (down && !e.repeat) {
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          }
          break;
        case "KeyR":
          if (down && !e.repeat && gameRef.current.phase === "gameOver") void startGame(tableId, daily);
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [startGame, tableId, daily]);

  /* touch buttons */
  const hold = (key: "left" | "right" | "launch") => ({
    onPointerDown: (e: ReactPointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      keysRef.current[key] = true;
    },
    onPointerUp: () => {
      keysRef.current[key] = false;
    },
    onPointerCancel: () => {
      keysRef.current[key] = false;
    },
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
  });

  const togglePause = () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  };

  const share = async () => {
    if (!gameOver) return;
    const table = TABLES[gameRef.current.table.id].name;
    const text = `GAFFE-O-MATIC · ${table}: ${gameOver.verdict} (${fmt(gameOver.score)})${gameOver.roast ? ` · "${gameOver.roast}"` : ""}`;
    try {
      await navigator.clipboard.writeText(text);
      setCaption("Copied. Go brag. Responsibly.");
    } catch {
      setCaption(text);
    }
  };

  const table: TableDef = TABLES[daily && today ? today.tableId : tableId];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 980, margin: "0 auto", color: "#f4efe6" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 900, letterSpacing: -0.5 }}>
            GAFFE-O-MATIC <span style={{ color: RED }}>·</span> <span style={{ color: GOLD }}>the MADHAT&apos;r roast pinball</span>
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, opacity: 0.75 }}>
            You flip. He roasts. Every gaffe gets a one-liner; every great shot gets praise he visibly regrets.
          </p>
        </div>
        <div style={{ fontSize: 12, opacity: 0.8 }} aria-label="Session clock">
          Played this session: <strong>{clock(sessionSeconds)}</strong>
        </div>
      </header>

      {reminder && (
        <div role="status" style={{ border: `1px solid ${GOLD}`, borderRadius: 10, padding: "10px 12px", fontSize: 13, background: "rgba(214,157,65,0.1)" }}>
          You&apos;ve played a while. The MADHAT&apos;r will be here when you get back: stretch, drink some water.{" "}
          <button type="button" onClick={() => setReminder(false)} style={{ marginLeft: 8, color: GOLD, background: "none", border: 0, fontWeight: 900, cursor: "pointer" }}>
            Got it
          </button>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        {/* The table */}
        <div style={{ flex: "1 1 320px", maxWidth: 460, margin: "0 auto", width: "100%" }}>
          <div style={{ position: "relative" }}>
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`${table.name} pinball table. Score ${fmt(hud.score)}, ball ${hud.ballNumber} of ${BALLS_PER_GAME}, multiplier ${hud.multiplier}.`}
              style={{ width: "100%", height: "auto", aspectRatio: `${W} / ${H}`, display: "block", borderRadius: 18, border: `1px solid rgba(214,157,65,0.4)`, background: INK, touchAction: "none" }}
            />
            {paused && hud.phase !== "gameOver" && (
              <button
                type="button"
                onClick={togglePause}
                style={{ position: "absolute", inset: 0, background: "rgba(10,10,15,0.7)", color: "#fff", border: 0, borderRadius: 18, fontSize: 22, fontWeight: 900, cursor: "pointer" }}
              >
                Paused · tap or press P to resume
              </button>
            )}
            {gameOver && (
              <div
                role="dialog"
                aria-label="Game over"
                style={{ position: "absolute", left: 16, right: 16, top: "22%", background: "rgba(10,10,15,0.94)", border: `1px solid ${GOLD}`, borderRadius: 16, padding: 18, textAlign: "center" }}
              >
                <div style={{ fontSize: 12, letterSpacing: 2, textTransform: "uppercase", opacity: 0.7 }}>Verdict</div>
                <div style={{ fontSize: 40, fontWeight: 900, color: gameOver.verdict === "NGMI" ? PINK : GOLD }}>{gameOver.verdict}</div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>{fmt(gameOver.score)}</div>
                {gameOver.roast && <p style={{ fontSize: 14, fontStyle: "italic", margin: "10px 0" }}>&ldquo;{gameOver.roast}&rdquo;</p>}
                <div style={{ fontSize: 12, opacity: 0.8 }}>
                  {gameOver.newBest ? "New personal best on this table." : `Personal best: ${fmt(gameOver.best)}`}
                </div>
                <div style={{ fontSize: 12, marginTop: 6, opacity: 0.85 }}>
                  {server.state === "sending" && "Server replaying your run..."}
                  {server.state === "verified" && "Score verified by the server's replay."}
                  {server.state === "mismatch" && `The server's replay scored ${fmt(server.score ?? 0)}. That is the score that counts.`}
                  {server.state === "rejected" && `Run not counted (${server.reason ?? "rejected"}).`}
                  {server.state === "error" && "Could not reach the server; this run was not recorded."}
                  {server.state === "idle" && run.mode === "practice" && "Practice run: sign in to have runs recorded."}
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 12 }}>
                  <button type="button" className="mg-btn-gold" onClick={() => void startGame(tableId, daily)} style={{ padding: "8px 16px" }}>
                    Play again (R)
                  </button>
                  <button type="button" className="mg-btn-ghost" onClick={() => void share()} style={{ padding: "8px 16px" }}>
                    Copy verdict
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Touch controls */}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" aria-label="Left flipper" style={btn} {...hold("left")}>
              ◀ FLIP
            </button>
            <button type="button" aria-label="Nudge the table" style={{ ...btn, flex: 0.7 }} onPointerDown={(e) => { e.preventDefault(); nudgeRef.current = 0; }}>
              NUDGE
            </button>
            <button type="button" aria-label="Plunger: hold to charge, release to launch" style={{ ...btn, flex: 0.9, borderColor: RED }} {...hold("launch")}>
              LAUNCH
            </button>
            <button type="button" aria-label="Right flipper" style={btn} {...hold("right")}>
              FLIP ▶
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button type="button" style={{ ...btn, minHeight: 36, fontSize: 12 }} onClick={togglePause}>
              {paused ? "Resume" : "Pause"}
            </button>
          </div>
        </div>

        {/* HUD and settings */}
        <aside style={{ flex: "1 1 260px", display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div
            aria-live="polite"
            style={{ minHeight: 64, border: `1px solid ${RED}`, borderRadius: 12, padding: "10px 12px", background: "rgba(245,36,42,0.08)", fontSize: 15, fontWeight: 700 }}
          >
            <div style={{ fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: RED, marginBottom: 4 }}>The MADHAT&apos;r</div>
            {settings.roasts ? caption ?? "..." : "Roasts are off. The MADHAT'r is sulking quietly."}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 13 }}>
            <Stat label="Score" value={fmt(hud.score)} big />
            <Stat label="Multiplier" value={`x${hud.multiplier}`} big />
            <Stat label="Ball" value={hud.phase === "gameOver" ? "over" : `${hud.ballNumber} of ${BALLS_PER_GAME}`} />
            <Stat label="Best here" value={fmt(best)} />
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.7 }}>Gaffe meter</div>
              <div style={{ display: "flex", gap: 6, marginTop: 4 }} aria-label={`${hud.gaffes} of ${MAX_GAFFES} gaffes`}>
                {Array.from({ length: MAX_GAFFES }, (_, i) => (
                  <span key={i} style={{ flex: 1, height: 10, borderRadius: 5, background: i < hud.gaffes ? PINK : "rgba(255,255,255,0.12)" }} />
                ))}
              </div>
              <div style={{ fontSize: 11, opacity: 0.7, marginTop: 4 }}>Three gaffes buy one Redemption Round: x2 and a 10-second ball save, once a game.</div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 12 }}>
            {hud.chaosLeft > 0 && <Badge color={RED}>{CAST.chaos}: {Math.ceil(hud.chaosLeft)}s</Badge>}
            {hud.ballSaveLeft > 0 && <Badge color={CYAN}>Ball save: {Math.ceil(hud.ballSaveLeft)}s</Badge>}
            {hud.escapeLeft > 0 && <Badge color={RED}>Escape the rug: hit EXIT, {Math.ceil(hud.escapeLeft)}s</Badge>}
            {hud.balls > 1 && <Badge color={GOLD}>Multiball x{hud.balls}</Badge>}
            {hud.tilted && <Badge color={PINK}>TILT: {CAST.tilt} is slow-clapping</Badge>}
            {hud.phase === "ready" && <Badge color={GLOVE}>Hold LAUNCH (space) to charge, release to fire</Badge>}
          </div>

          <div>
            <div style={{ fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.7, marginBottom: 4 }}>Missions this ball</div>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 13, display: "grid", gap: 3 }}>
              {MISSION_LABELS.map(([k, label]) => (
                <li key={k} style={{ opacity: hud.missions[k] ? 1 : 0.6 }}>
                  {hud.missions[k] ? "✓" : "○"} {label}
                </li>
              ))}
            </ul>
          </div>

          <fieldset style={{ border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12, padding: 10, display: "grid", gap: 8, fontSize: 13 }}>
            <legend style={{ fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.8 }}>Table and settings</legend>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              Table
              <select value={tableId} disabled={daily} onChange={(e) => setTableId(e.target.value as TableId)}>
                {TABLE_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {TABLES[id].name}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              {today ? `Table of the Day (${TABLES[today.tableId].name}, ${today.dateKey})` : "Table of the Day"}
              <input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              Roast heat
              <select value={settings.heat} onChange={(e) => updateSettings({ heat: e.target.value as Heat })} disabled={!settings.roasts}>
                {HEATS.map((h) => (
                  <option key={h} value={h}>
                    {h[0].toUpperCase() + h.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              Roasts on
              <input type="checkbox" checked={settings.roasts} onChange={(e) => updateSettings({ roasts: e.target.checked })} />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              Reduce flashing
              <input type="checkbox" checked={settings.reduceFlash} onChange={(e) => updateSettings({ reduceFlash: e.target.checked })} />
            </label>
            <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>{table.blurb}</p>
          </fieldset>

          {table.tutorial && (
            <div style={{ border: `1px dashed ${GOLD}`, borderRadius: 12, padding: 10, fontSize: 13 }}>
              <strong>Top-Hat Tavern: how to play</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 3 }}>
                <li>Hold space (or LAUNCH) to charge the plunger; release to fire.</li>
                <li>Left and right arrows (or A and D) flip.</li>
                <li>Up arrow nudges. Three nudges in two seconds is a TILT.</li>
                <li>Roll through N, G and U to double the multiplier (up to x32; it resets each ball).</li>
                <li>Light all three stars for a multiball. Hit the scales in order 1, 2, 3 for a sequence.</li>
                <li>Cracked hearts are gaffes. So is draining in the first 10 seconds.</li>
              </ul>
            </div>
          )}

          <details style={{ fontSize: 12, opacity: 0.85 }}>
            <summary style={{ cursor: "pointer", fontWeight: 800 }}>The cast, the rules, and GamBits</summary>
            <ul style={{ paddingLeft: 18, display: "grid", gap: 3 }}>
              <li>
                <strong>{CAST.bumpers}</strong>: the bumpers. <strong>{CAST.multiplier}</strong>: the N-G-U lanes.{" "}
                <strong>{CAST.lightShow}</strong>: the light show. <strong>{CAST.drain}</strong>: the outlanes.{" "}
                <strong>{CAST.tilt}</strong>: tilt. <strong>{CAST.chaos}</strong>: chaos mode. All fictional.
              </li>
              <li>Scoring: bumper 500, target 100, set 2,500, sequence 25,000 x completions this ball (up to x5), underworld 10,000, escape 25,000, loop 1,000, trick shot 5,000. Every award is times the multiplier.</li>
              <li>Honest physics: the ball is never steered and drains are never rigged. The roasts never change your score.</li>
              <li>
                <strong>GamBits.</strong> Finished games earn GamBits when the platform has earning switched on (your
                balance is on <a href="/gambits" style={{ color: GOLD }}>your GamBits page</a>): {fmt(TRADE_IN_LOT)} GamBits swap for ${TRADE_IN_LOT_USD} worth of
                $MADx. GamBits are not wages, cannot be transferred, and $MADx has a price that can fall.
              </li>
              <li>Keys: arrows or A/D flip, space launches, up/W/N nudges (Q and E nudge sideways), P pauses, R restarts after a game.</li>
            </ul>
          </details>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div style={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, padding: "6px 10px" }}>
      <div style={{ fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: big ? 22 : 15, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}

function Badge({ color, children }: { color: string; children: ReactNode }) {
  return <span style={{ border: `1px solid ${color}`, color, borderRadius: 999, padding: "3px 9px", fontWeight: 800 }}>{children}</span>;
}
