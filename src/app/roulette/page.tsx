"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  FastForward,
  Flag,
  ListOrdered,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";

type MapId = "classic" | "windmill" | "pinball";
type GameMode = "rank" | "teams";
type WinMode = "first" | "last" | "custom";
type GameStatus = "ready" | "running" | "finished";
type SpeedMultiplier = 1 | 2 | 4;

interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  r: number;
  color?: string;
  rankOnly?: boolean;
}

interface Pin {
  x: number;
  y: number;
  r: number;
  restitution: number;
  bumper?: boolean;
  flash: number;
}

interface Spinner {
  cx: number;
  cy: number;
  radius: number;
  angle: number;
  speed: number;
  blades: 2 | 4;
  thickness: number;
  color: string;
  kicker?: boolean;
}

interface MovingGate {
  cx: number;
  cy: number;
  halfW: number;
  thickness: number;
  amp: number;
  speed: number;
  phase: number;
  color: string;
}

interface MovingBumper {
  cx: number;
  cy: number;
  r: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
  restitution: number;
  flash: number;
}

interface JumpPad {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  power: number;
  flash: number;
}

interface TeamSlot {
  index: number;
  label: string;
  shortLabel: string;
  color: string;
  x1: number;
  x2: number;
  capacity: number;
  members: Marble[];
  closed: boolean;
  shutterFlash: number;
}

interface MapBlueprint {
  id: MapId;
  emoji: string;
  name: string;
  finishY: number;
  walls: Wall[];
  pins: Omit<Pin, "flash">[];
  spinners: Spinner[];
  movingGates: MovingGate[];
  movingBumpers: Omit<MovingBumper, "flash">[];
  jumpPads: Omit<JumpPad, "flash">[];
}

interface Marble {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  finished: boolean;
  finishOrder: number;
  teamIdx: number | null;
  stuckTimer: number;
  padCooldown: number;
  trail: { x: number; y: number }[];
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rot: number;
  vrot: number;
  life: number;
}

interface RankRow {
  id: number;
  name: string;
  color: string;
  finished: boolean;
  finishOrder: number;
  teamIdx: number | null;
  progress: number;
}

interface TeamSummary {
  index: number;
  label: string;
  shortLabel: string;
  color: string;
  capacity: number;
  closed: boolean;
  members: { id: number; name: string; color: string }[];
}

interface WinnerInfo {
  id: number;
  name: string;
  color: string;
  rank: number;
}

interface SimState {
  status: GameStatus;
  gameMode: GameMode;
  elapsed: number;
  map: MapBlueprint;
  activeWalls: Wall[];
  pins: Pin[];
  spinners: Spinner[];
  movingGates: MovingGate[];
  movingBumpers: MovingBumper[];
  jumpPads: JumpPad[];
  teamSlots: TeamSlot[];
  basketTopY: number;
  basketBottomY: number;
  marbles: Marble[];
  finishedList: Marble[];
  confetti: ConfettiParticle[];
  camX: number;
  camY: number;
  zoom: number;
  timeScale: number;
  winner: WinnerInfo | null;
  winnerZoomTimer: number;
  targetRank: number;
  winMode: WinMode;
  speedMul: SpeedMultiplier;
  shakeFlash: number;
  lastHudSync: number;
}

const WORLD_W = 600;
const WALL_PAD = 18;
const GATE_Y = 235;
const MARBLE_R = 13;
const MAX_MARBLES = 100;
const GRAVITY = 830;
const MAX_SPEED = 1120;
const SUBSTEPS = 6;

const DEFAULT_INPUT = "Kim, Lee, Park, Choi, Jung, Kang, Cho, Yoon";

const TEAM_PALETTE = [
  { label: "Team A", shortLabel: "A", color: "#ef4444" },
  { label: "Team B", shortLabel: "B", color: "#3b82f6" },
  { label: "Team C", shortLabel: "C", color: "#10b981" },
  { label: "Team D", shortLabel: "D", color: "#f59e0b" },
  { label: "Team E", shortLabel: "E", color: "#a855f7" },
  { label: "Team F", shortLabel: "F", color: "#ec4899" },
];

// ======================================================
// Web Audio SFX
// ======================================================
class RouletteSfx {
  private ctx: AudioContext | null = null;
  private lastHitAt = 0;
  private lastSpringAt = 0;

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureCtx();
  }

  playBumper(muted: boolean) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHitAt < 45) return;
    this.lastHitAt = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playSpring(muted: boolean) {
    if (muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastSpringAt < 70) return;
    this.lastSpringAt = nowMs;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playShutterClose(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playFinish(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playFanfare(muted: boolean) {
    if (muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}

// ======================================================
// Map Builders
// ======================================================
function buildMap(id: MapId): MapBlueprint {
  if (id === "windmill") {
    const finishY = 2660;
    const pins: Omit<Pin, "flash">[] = [];
    const walls: Wall[] = [
      { x1: WALL_PAD, y1: 270, x2: 180, y2: 360, r: 7 },
      { x1: WORLD_W - WALL_PAD, y1: 270, x2: 420, y2: 360, r: 7 },
      { x1: WALL_PAD, y1: 1120, x2: 150, y2: 1210, r: 7 },
      { x1: WORLD_W - WALL_PAD, y1: 1120, x2: 450, y2: 1210, r: 7 },
      { x1: WALL_PAD, y1: 2140, x2: 175, y2: 2295, r: 7, color: "#6366f1" },
      { x1: WORLD_W - WALL_PAD, y1: 2140, x2: 425, y2: 2295, r: 7, color: "#6366f1" },
      // Rank mode final narrow funnel (hidden in Teams mode)
      { x1: WALL_PAD, y1: 2475, x2: 268, y2: 2600, r: 8, color: "#818cf8", rankOnly: true },
      { x1: WORLD_W - WALL_PAD, y1: 2475, x2: 332, y2: 2600, r: 8, color: "#818cf8", rankOnly: true },
    ];

    const bumperCoords = [
      [300, 440, 22],
      [120, 620, 20],
      [480, 620, 20],
      [300, 820, 24],
      [110, 1020, 20],
      [490, 1020, 20],
      [300, 1340, 24],
      [130, 1560, 20],
      [470, 1560, 20],
      [300, 1780, 22],
      [185, 2000, 18],
      [415, 2000, 18],
    ];
    for (const [x, y, r] of bumperCoords) {
      pins.push({ x, y, r, restitution: 1.25, bumper: true });
    }

    for (let row = 0; row < 2; row++) {
      const y = 1870 + row * 68;
      const cols = row % 2 === 0 ? 7 : 6;
      const startX = row % 2 === 0 ? 90 : 125;
      for (let c = 0; c < cols; c++) {
        pins.push({ x: startX + c * 70, y, r: 6, restitution: 0.72 });
      }
    }

    const spinners: Spinner[] = [
      { cx: 195, cy: 560, radius: 92, angle: 0.2, speed: 2.4, blades: 4, thickness: 6, color: "#2dd4bf" },
      { cx: 405, cy: 560, radius: 92, angle: 0.8, speed: -2.4, blades: 4, thickness: 6, color: "#2dd4bf" },
      { cx: 300, cy: 960, radius: 118, angle: 0, speed: 2.1, blades: 2, thickness: 7, color: "#f59e0b" },
      { cx: 190, cy: 1410, radius: 95, angle: 0.4, speed: -2.8, blades: 4, thickness: 6, color: "#38bdf8" },
      { cx: 410, cy: 1410, radius: 95, angle: 1.1, speed: 2.8, blades: 4, thickness: 6, color: "#38bdf8" },
      { cx: 300, cy: 1690, radius: 108, angle: 0.3, speed: -2.3, blades: 2, thickness: 7, color: "#ec4899" },
      { cx: 180, cy: 2200, radius: 84, angle: 0.1, speed: -3.6, blades: 4, thickness: 6, color: "#f97316", kicker: true },
      { cx: 420, cy: 2200, radius: 84, angle: 0.9, speed: 3.6, blades: 4, thickness: 6, color: "#f97316", kicker: true },
    ];

    const movingGates: MovingGate[] = [
      { cx: 300, cy: 2350, halfW: 56, thickness: 7, amp: 120, speed: 2.5, phase: 0, color: "#f59e0b" },
      { cx: 300, cy: 2475, halfW: 52, thickness: 7, amp: 95, speed: 3.1, phase: Math.PI, color: "#ef4444" },
    ];

    const movingBumpers: Omit<MovingBumper, "flash">[] = [
      { cx: 300, cy: 2085, r: 22, ampX: 110, ampY: 0, speed: 2.3, phase: 0.4, restitution: 1.35 },
    ];

    const jumpPads: Omit<JumpPad, "flash">[] = [
      { x1: 60, y1: 2435, x2: 145, y2: 2455, nx: 0.25, ny: -0.97, power: 780 },
      { x1: 455, y1: 2455, x2: 540, y2: 2435, nx: -0.25, ny: -0.97, power: 780 },
      { x1: 258, y1: 2270, x2: 342, y2: 2270, nx: 0, ny: -1, power: 680 },
    ];

    return {
      id,
      emoji: "🌀",
      name: "Windmill",
      finishY,
      walls,
      pins,
      spinners,
      movingGates,
      movingBumpers,
      jumpPads,
    };
  }

  if (id === "pinball") {
    const finishY = 2580;
    const pins: Omit<Pin, "flash">[] = [];
    const walls: Wall[] = [
      { x1: WALL_PAD, y1: 360, x2: 145, y2: 455, r: 7 },
      { x1: WORLD_W - WALL_PAD, y1: 360, x2: 455, y2: 455, r: 7 },
      { x1: 300, y1: 680, x2: 215, y2: 790, r: 7, color: "#f59e0b" },
      { x1: 300, y1: 680, x2: 385, y2: 790, r: 7, color: "#f59e0b" },
      { x1: WALL_PAD, y1: 1100, x2: 175, y2: 1230, r: 7 },
      { x1: WORLD_W - WALL_PAD, y1: 1100, x2: 425, y2: 1230, r: 7 },
      { x1: WALL_PAD, y1: 1580, x2: 165, y2: 1695, r: 7 },
      { x1: WORLD_W - WALL_PAD, y1: 1580, x2: 435, y2: 1695, r: 7 },
      { x1: WALL_PAD, y1: 2385, x2: 268, y2: 2520, r: 8, color: "#818cf8", rankOnly: true },
      { x1: WORLD_W - WALL_PAD, y1: 2385, x2: 332, y2: 2520, r: 8, color: "#818cf8", rankOnly: true },
    ];

    const bumpers = [
      [215, 390, 22],
      [385, 390, 22],
      [300, 520, 26],
      [135, 620, 22],
      [465, 620, 22],
      [130, 890, 24],
      [470, 890, 24],
      [300, 960, 26],
      [210, 1080, 20],
      [390, 1080, 20],
      [300, 1340, 26],
      [165, 1450, 24],
      [435, 1450, 24],
      [230, 1800, 22],
      [370, 1800, 22],
      [130, 1980, 24],
      [470, 1980, 24],
    ];
    for (const [x, y, r] of bumpers) {
      pins.push({ x, y, r, restitution: 1.32, bumper: true });
    }

    for (let i = 0; i < 6; i++) {
      pins.push({ x: 95 + i * 82, y: 1280, r: 5.5, restitution: 0.8 });
    }

    const spinners: Spinner[] = [
      { cx: 300, cy: 1180, radius: 82, angle: 0, speed: 3.1, blades: 2, thickness: 6, color: "#ec4899" },
      { cx: 195, cy: 1620, radius: 74, angle: 0.6, speed: -2.9, blades: 2, thickness: 6, color: "#38bdf8" },
      { cx: 405, cy: 1620, radius: 74, angle: 1.2, speed: 2.9, blades: 2, thickness: 6, color: "#38bdf8" },
      { cx: 165, cy: 2210, radius: 78, angle: 0.3, speed: -3.8, blades: 2, thickness: 6, color: "#f97316", kicker: true },
      { cx: 435, cy: 2210, radius: 78, angle: 1.4, speed: 3.8, blades: 2, thickness: 6, color: "#f97316", kicker: true },
    ];

    const movingGates: MovingGate[] = [
      { cx: 300, cy: 2395, halfW: 54, thickness: 7, amp: 92, speed: 2.9, phase: 0.6, color: "#ef4444" },
    ];

    const movingBumpers: Omit<MovingBumper, "flash">[] = [
      { cx: 300, cy: 1960, r: 24, ampX: 130, ampY: 0, speed: 2.4, phase: 0, restitution: 1.4 },
      { cx: 300, cy: 2110, r: 24, ampX: 120, ampY: 18, speed: -2.8, phase: 1.5, restitution: 1.4 },
      { cx: 300, cy: 2275, r: 22, ampX: 95, ampY: 0, speed: 3.2, phase: 2.4, restitution: 1.38 },
    ];

    const jumpPads: Omit<JumpPad, "flash">[] = [
      { x1: 55, y1: 2340, x2: 145, y2: 2365, nx: 0.28, ny: -0.96, power: 820 },
      { x1: 455, y1: 2365, x2: 545, y2: 2340, nx: -0.28, ny: -0.96, power: 820 },
      { x1: 260, y1: 1880, x2: 340, y2: 1880, nx: 0, ny: -1, power: 720 },
    ];

    return {
      id,
      emoji: "⚡",
      name: "Pinball",
      finishY,
      walls,
      pins,
      spinners,
      movingGates,
      movingBumpers,
      jumpPads,
    };
  }

  // Default: Classic
  const finishY = 2620;
  const pins: Omit<Pin, "flash">[] = [];
  const walls: Wall[] = [
    { x1: WALL_PAD, y1: 1270, x2: 430, y2: 1385, r: 7 },
    { x1: WORLD_W - WALL_PAD, y1: 1475, x2: 170, y2: 1590, r: 7 },
    { x1: WALL_PAD, y1: 1680, x2: 425, y2: 1790, r: 7 },
    { x1: WALL_PAD, y1: 2060, x2: 120, y2: 2145, r: 7, color: "#6366f1" },
    { x1: WORLD_W - WALL_PAD, y1: 2060, x2: 480, y2: 2145, r: 7, color: "#6366f1" },
    { x1: WALL_PAD, y1: 2430, x2: 268, y2: 2560, r: 8, color: "#818cf8", rankOnly: true },
    { x1: WORLD_W - WALL_PAD, y1: 2430, x2: 332, y2: 2560, r: 8, color: "#818cf8", rankOnly: true },
  ];

  for (let row = 0; row < 6; row++) {
    const y = 330 + row * 70;
    const even = row % 2 === 0;
    const cols = even ? 7 : 6;
    const startX = even ? 84 : 120;
    for (let c = 0; c < cols; c++) {
      pins.push({ x: startX + c * 72, y, r: 6, restitution: 0.72 });
    }
  }

  pins.push(
    { x: 300, y: 865, r: 22, restitution: 1.25, bumper: true },
    { x: 115, y: 1125, r: 18, restitution: 1.2, bumper: true },
    { x: 485, y: 1125, r: 18, restitution: 1.2, bumper: true },
    { x: 220, y: 1280, r: 6, restitution: 0.75 },
    { x: 380, y: 1485, r: 6, restitution: 0.75 },
    { x: 240, y: 1690, r: 6, restitution: 0.75 },
    { x: 300, y: 1935, r: 24, restitution: 1.28, bumper: true },
    { x: 175, y: 2030, r: 20, restitution: 1.25, bumper: true },
    { x: 425, y: 2030, r: 20, restitution: 1.25, bumper: true }
  );

  const spinners: Spinner[] = [
    { cx: 190, cy: 1005, radius: 92, angle: 0.2, speed: 2.3, blades: 4, thickness: 6, color: "#2dd4bf" },
    { cx: 410, cy: 1005, radius: 92, angle: 0.7, speed: -2.3, blades: 4, thickness: 6, color: "#2dd4bf" },
    { cx: 485, cy: 1385, radius: 66, angle: 0.1, speed: -2.6, blades: 2, thickness: 6, color: "#f59e0b" },
    { cx: 115, cy: 1590, radius: 66, angle: 0.5, speed: 2.6, blades: 2, thickness: 6, color: "#f59e0b" },
    { cx: 180, cy: 2215, radius: 82, angle: 0.2, speed: -3.5, blades: 4, thickness: 6, color: "#f97316", kicker: true },
    { cx: 420, cy: 2215, radius: 82, angle: 1.0, speed: 3.5, blades: 4, thickness: 6, color: "#f97316", kicker: true },
  ];

  const movingGates: MovingGate[] = [
    { cx: 300, cy: 2425, halfW: 54, thickness: 7, amp: 90, speed: 2.7, phase: 0, color: "#ef4444" },
  ];

  const movingBumpers: Omit<MovingBumper, "flash">[] = [
    { cx: 300, cy: 2320, r: 22, ampX: 115, ampY: 0, speed: 2.3, phase: 0.8, restitution: 1.38 },
  ];

  const jumpPads: Omit<JumpPad, "flash">[] = [
    { x1: 62, y1: 2385, x2: 148, y2: 2410, nx: 0.25, ny: -0.97, power: 780 },
    { x1: 452, y1: 2410, x2: 538, y2: 2385, nx: -0.25, ny: -0.97, power: 780 },
  ];

  return {
    id,
    emoji: "🎡",
    name: "Classic",
    finishY,
    walls,
    pins,
    spinners,
    movingGates,
    movingBumpers,
    jumpPads,
  };
}

// ======================================================
// Helpers
// ======================================================
function parseParticipants(raw: string): { name: string; color: string }[] {
  const tokens = raw
    .split(/[\n,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const uniqueNames: string[] = [];
  const entries: { name: string; count: number }[] = [];

  for (const token of tokens) {
    const match = token.match(/^(.+?)\s*[*xX]\s*(\d+)$/);
    if (match) {
      const name = match[1].trim();
      const count = Math.max(1, Math.min(30, parseInt(match[2], 10) || 1));
      if (name) {
        if (!uniqueNames.includes(name)) uniqueNames.push(name);
        entries.push({ name, count });
      }
    } else {
      if (!uniqueNames.includes(token)) uniqueNames.push(token);
      entries.push({ name: token, count: 1 });
    }
  }

  const colorMap = new Map<string, string>();
  uniqueNames.forEach((name, idx) => {
    const hue = Math.round((idx * 137.508) % 360);
    colorMap.set(name, `hsl(${hue}, 82%, 60%)`);
  });

  const list: { name: string; color: string }[] = [];
  for (const item of entries) {
    const color = colorMap.get(item.name) || "#818cf8";
    for (let i = 0; i < item.count; i++) {
      if (list.length >= MAX_MARBLES) break;
      list.push({ name: item.name, color });
    }
    if (list.length >= MAX_MARBLES) break;
  }

  return list;
}

function createMarbles(items: { name: string; color: string }[]): Marble[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const cols = Math.min(12, Math.max(4, Math.ceil(Math.sqrt(shuffled.length * 1.5))));
  const spacingX = Math.min(38, (WORLD_W - WALL_PAD * 2 - 40) / Math.max(1, cols - 1));
  const startX = WORLD_W / 2 - ((cols - 1) * spacingX) / 2;

  return shuffled.map((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      id: idx + 1,
      name: item.name,
      color: item.color,
      x: startX + col * spacingX + (Math.random() - 0.5) * 6,
      y: GATE_Y - 26 - row * 30 + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 35,
      vy: 0,
      r: MARBLE_R,
      finished: false,
      finishOrder: 0,
      teamIdx: null,
      stuckTimer: 0,
      padCooldown: 0,
      trail: [],
    };
  });
}

function createTeamSlots(teamCount: number, totalMarbles: number): TeamSlot[] {
  const count = clamp(teamCount, 2, 6);
  const innerW = WORLD_W - WALL_PAD * 2;
  const slotW = innerW / count;
  const base = Math.floor(totalMarbles / count);
  const rem = totalMarbles % count;

  // 나머지(+1명) 배정할 팀을 매 라운드 공정하게 셔플
  const extraIndices = Array.from({ length: count }, (_, i) => i);
  for (let i = extraIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [extraIndices[i], extraIndices[j]] = [extraIndices[j], extraIndices[i]];
  }
  const extraSet = new Set(extraIndices.slice(0, rem));

  return Array.from({ length: count }, (_, i) => {
    const meta = TEAM_PALETTE[i % TEAM_PALETTE.length];
    const capacity = base + (extraSet.has(i) ? 1 : 0);
    return {
      index: i,
      label: meta.label,
      shortLabel: meta.shortLabel,
      color: meta.color,
      x1: WALL_PAD + i * slotW,
      x2: WALL_PAD + (i + 1) * slotW,
      capacity,
      members: [],
      closed: capacity === 0,
      shutterFlash: 0,
    };
  });
}

function findNearestOpenDir(slots: TeamSlot[], fromIdx: number): number {
  let bestDist = Infinity;
  let dir = fromIdx < slots.length / 2 ? 1 : -1;
  for (const s of slots) {
    if (!s.closed && s.members.length < s.capacity) {
      const d = Math.abs(s.index - fromIdx);
      if (d > 0 && d < bestDist) {
        bestDist = d;
        dir = s.index > fromIdx ? 1 : -1;
      }
    }
  }
  return dir;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function resolveSegmentCollision(
  m: Marble,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  restitution: number,
  motion?: {
    pivot?: { cx: number; cy: number; omega: number };
    linear?: { vx: number; vy: number };
  }
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return false;

  const t = clamp(((m.x - x1) * dx + (m.y - y1) * dy) / lenSq, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;

  const nxRaw = m.x - cx;
  const nyRaw = m.y - cy;
  const distSq = nxRaw * nxRaw + nyRaw * nyRaw;
  const minDist = m.r + thickness;

  if (distSq >= minDist * minDist) return false;

  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = nxRaw / dist;
  const ny = nyRaw / dist;

  m.x += nx * (minDist - dist);
  m.y += ny * (minDist - dist);

  let pvx = motion?.linear?.vx ?? 0;
  let pvy = motion?.linear?.vy ?? 0;
  if (motion?.pivot) {
    pvx += -motion.pivot.omega * (cy - motion.pivot.cy);
    pvy += motion.pivot.omega * (cx - motion.pivot.cx);
  }

  const rvx = m.vx - pvx;
  const rvy = m.vy - pvy;
  const vn = rvx * nx + rvy * ny;

  if (vn < 0) {
    const j = -(1 + restitution) * vn;
    m.vx += j * nx;
    m.vy += j * ny;

    if (motion?.pivot || motion?.linear) {
      const tx = -ny;
      const ty = nx;
      const vt = rvx * tx + rvy * ty;
      m.vx -= vt * 0.14 * tx;
      m.vy -= vt * 0.14 * ty;
    }
  }
  return true;
}

function getRankMedal(rank: number): string {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return `#${rank}`;
}

export default function RoulettePage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sfxRef = useRef<RouletteSfx | null>(null);

  const [inputText, setInputText] = useState(DEFAULT_INPUT);
  const [mapId, setMapId] = useState<MapId>("classic");
  const [gameMode, setGameMode] = useState<GameMode>("rank");
  const [teamCount, setTeamCount] = useState<number>(2);
  const [winMode, setWinMode] = useState<WinMode>("first");
  const [customRank, setCustomRank] = useState<number>(2);
  const [status, setStatus] = useState<GameStatus>("ready");
  const [winner, setWinner] = useState<WinnerInfo | null>(null);
  const [liveRanks, setLiveRanks] = useState<RankRow[]>([]);
  const [finishedRanks, setFinishedRanks] = useState<RankRow[]>([]);
  const [teamSummaries, setTeamSummaries] = useState<TeamSummary[]>([]);
  const [speedMul, setSpeedMul] = useState<SpeedMultiplier>(1);
  const [muted, setMuted] = useState(false);
  const [copiedResult, setCopiedResult] = useState(false);

  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const parsedItems = useMemo(() => parseParticipants(inputText), [inputText]);

  const effectiveTargetRank = useMemo(() => {
    const n = Math.max(1, parsedItems.length);
    if (winMode === "first") return 1;
    if (winMode === "last") return n;
    return clamp(customRank, 1, n);
  }, [parsedItems.length, winMode, customRank]);

  const simRef = useRef<SimState | null>(null);

  const syncHudStates = useCallback((sim: SimState) => {
    const ranked = [...sim.marbles].sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.y - a.y;
    });

    const targetY = sim.gameMode === "teams" ? sim.basketTopY : sim.map.finishY;
    const toRow = (m: Marble): RankRow => ({
      id: m.id,
      name: m.name,
      color: m.color,
      finished: m.finished,
      finishOrder: m.finishOrder,
      teamIdx: m.teamIdx,
      progress: clamp(Math.round(((m.y - GATE_Y) / (targetY - GATE_Y)) * 100), 0, 100),
    });

    setLiveRanks(ranked.map(toRow));
    setFinishedRanks(sim.finishedList.map(toRow));
    if (sim.gameMode === "teams") {
      setTeamSummaries(
        sim.teamSlots.map((s) => ({
          index: s.index,
          label: s.label,
          shortLabel: s.shortLabel,
          color: s.color,
          capacity: s.capacity,
          closed: s.closed,
          members: s.members.map((m) => ({ id: m.id, name: m.name, color: m.color })),
        }))
      );
    } else {
      setTeamSummaries([]);
    }
  }, []);

  const initSimulation = useCallback(
    (
      selectedMapId: MapId,
      items: { name: string; color: string }[],
      selectedGameMode: GameMode,
      selectedTeamCount: number,
      mode: WinMode,
      target: number
    ) => {
      const bp = buildMap(selectedMapId);
      const marbles = createMarbles(items);
      const basketTopY = bp.finishY - 95;
      const basketBottomY = bp.finishY + 150;
      const teamSlots =
        selectedGameMode === "teams"
          ? createTeamSlots(selectedTeamCount, marbles.length)
          : [];

      const activeWalls =
        selectedGameMode === "teams"
          ? bp.walls.filter((w) => !w.rankOnly)
          : bp.walls;

      const pins: Pin[] = bp.pins.map((p) => ({ ...p, flash: 0 }));

      // 팀 바구니 칸막이 상단에 둥근 핀 배치 (칸막이 위에 걸리지 않고 좌우로 튕기게)
      if (selectedGameMode === "teams") {
        for (let i = 1; i < teamSlots.length; i++) {
          pins.push({
            x: teamSlots[i].x1,
            y: basketTopY,
            r: 7,
            restitution: 0.78,
            flash: 0,
          });
        }
      }

      const nextSim: SimState = {
        status: "ready",
        gameMode: selectedGameMode,
        elapsed: 0,
        map: bp,
        activeWalls,
        pins,
        spinners: bp.spinners.map((s) => ({ ...s })),
        movingGates: bp.movingGates.map((g) => ({ ...g })),
        movingBumpers: bp.movingBumpers.map((b) => ({ ...b, flash: 0 })),
        jumpPads: bp.jumpPads.map((j) => ({ ...j, flash: 0 })),
        teamSlots,
        basketTopY,
        basketBottomY,
        marbles,
        finishedList: [],
        confetti: [],
        camX: WORLD_W / 2,
        camY: 260,
        zoom: 1,
        timeScale: 1,
        winner: null,
        winnerZoomTimer: 0,
        targetRank: clamp(target, 1, Math.max(1, marbles.length)),
        winMode: mode,
        speedMul: 1,
        shakeFlash: 0,
        lastHudSync: 0,
      };
      simRef.current = nextSim;
      setStatus("ready");
      setWinner(null);
      setSpeedMul(1);
      setCopiedResult(false);
      syncHudStates(nextSim);
    },
    [syncHudStates]
  );

  useEffect(() => {
    if (status === "ready") {
      initSimulation(mapId, parsedItems, gameMode, teamCount, winMode, effectiveTargetRank);
    }
  }, [mapId, parsedItems, gameMode, teamCount, winMode, effectiveTargetRank, status, initSimulation]);

  useEffect(() => {
    sfxRef.current = new RouletteSfx();
  }, []);

  const handleStart = () => {
    if (parsedItems.length === 0) return;
    sfxRef.current?.unlock();
    if (!simRef.current || simRef.current.status !== "ready") {
      initSimulation(mapId, parsedItems, gameMode, teamCount, winMode, effectiveTargetRank);
    }
    const sim = simRef.current;
    if (!sim) return;

    sim.status = "running";
    sim.targetRank = clamp(effectiveTargetRank, 1, Math.max(1, sim.marbles.length));
    sim.winMode = winMode;
    for (const m of sim.marbles) {
      m.vx = (Math.random() - 0.5) * 100;
      m.vy = 20 + Math.random() * 45;
    }
    setStatus("running");
    setWinner(null);
  };

  const handleReset = () => {
    initSimulation(mapId, parsedItems, gameMode, teamCount, winMode, effectiveTargetRank);
  };

  const handleFinishNow = () => {
    const sim = simRef.current;
    if (!sim || sim.status !== "running") return;

    const remaining = sim.marbles.filter((m) => !m.finished);

    if (sim.gameMode === "teams") {
      // 남은 구슬을 무작위로 빈 자리가 있는 바구니에 배정
      for (let i = remaining.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
      }
      for (const m of remaining) {
        const openSlot = sim.teamSlots.find((s) => s.members.length < s.capacity);
        if (openSlot) {
          m.finished = true;
          m.teamIdx = openSlot.index;
          m.x = (openSlot.x1 + openSlot.x2) / 2 + (Math.random() - 0.5) * 20;
          m.y = sim.basketBottomY - m.r - 12;
          m.vx = 0;
          m.vy = 0;
          openSlot.members.push(m);
          sim.finishedList.push(m);
          m.finishOrder = sim.finishedList.length;
          if (openSlot.members.length >= openSlot.capacity) {
            openSlot.closed = true;
          }
        }
      }
      sfxRef.current?.playFanfare(mutedRef.current);
    } else {
      remaining.sort((a, b) => b.y - a.y);
      for (const m of remaining) {
        m.finished = true;
        sim.finishedList.push(m);
        m.finishOrder = sim.finishedList.length;
      }

      if (!sim.winner && sim.finishedList.length > 0) {
        const idx = clamp(sim.targetRank - 1, 0, sim.finishedList.length - 1);
        const chosen = sim.finishedList[idx];
        sim.winner = {
          id: chosen.id,
          name: chosen.name,
          color: chosen.color,
          rank: chosen.finishOrder,
        };
        setWinner(sim.winner);
      }
    }

    sim.status = "finished";
    setStatus("finished");
    syncHudStates(sim);
  };

  const handleShuffle = () => {
    const tokens = inputText
      .split(/[\n,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (let i = tokens.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tokens[i], tokens[j]] = [tokens[j], tokens[i]];
    }
    setInputText(tokens.join(", "));
    if (status !== "ready") setStatus("ready");
  };

  const handleShake = () => {
    const sim = simRef.current;
    if (!sim || sim.status !== "running") return;
    sim.shakeFlash = 1;
    for (const m of sim.marbles) {
      if (!m.finished) {
        m.vx += (Math.random() - 0.5) * 440;
        m.vy -= 190 + Math.random() * 230;
      }
    }
    sfxRef.current?.playBumper(mutedRef.current);
  };

  const cycleSpeed = () => {
    setSpeedMul((prev) => {
      const next: SpeedMultiplier = prev === 1 ? 2 : prev === 2 ? 4 : 1;
      if (simRef.current) simRef.current.speedMul = next;
      return next;
    });
  };

  const applyPreset = (type: "10" | "20" | "demo") => {
    if (status !== "ready") setStatus("ready");
    if (type === "10") {
      setInputText(Array.from({ length: 10 }, (_, i) => `${i + 1}`).join(", "));
    } else if (type === "20") {
      setInputText(Array.from({ length: 20 }, (_, i) => `${i + 1}`).join(", "));
    } else {
      setInputText(DEFAULT_INPUT);
    }
  };

  const handleCopyResult = async () => {
    const text =
      gameMode === "teams"
        ? teamSummaries
            .map(
              (t) =>
                `[${t.label}] (${t.members.length})\n${t.members
                  .map((m) => m.name)
                  .join(", ")}`
            )
            .join("\n\n")
        : finishedRanks.map((r) => `${r.finishOrder}. ${r.name}`).join("\n");

    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1800);
    } catch {
      window.prompt("Copy Result:", text);
    }
  };

  // ======================================================
  // Main Physics & Canvas Loop
  // ======================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let cssW = container.clientWidth || 600;
    let cssH = container.clientHeight || 720;

    const resize = () => {
      cssW = Math.max(300, container.clientWidth);
      cssH = Math.max(460, container.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const spawnConfetti = (sim: SimState, cx: number, cy: number, count = 95) => {
      const colors = ["#fbbf24", "#34d399", "#60a5fa", "#f472b6", "#a78bfa", "#ffffff"];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 130 + Math.random() * 460;
        sim.confetti.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 170,
          color: colors[i % colors.length],
          size: 5 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          life: 1,
        });
      }
    };

    const stepPhysics = (sim: SimState, rawDt: number) => {
      const {
        map,
        activeWalls,
        marbles,
        pins,
        spinners,
        movingGates,
        movingBumpers,
        jumpPads,
        teamSlots,
        basketTopY,
        basketBottomY,
      } = sim;

      const active = marbles.filter((m) => !m.finished);
      active.sort((a, b) => b.y - a.y);

      const isTeams = sim.gameMode === "teams";
      const isLastMode = !isTeams && sim.winMode === "last" && marbles.length > 1;
      sim.winnerZoomTimer = Math.max(0, sim.winnerZoomTimer - rawDt);

      // Camera target
      let focusMarble: Marble | null = null;
      if (!isTeams && sim.winnerZoomTimer > 0 && sim.winner) {
        focusMarble = marbles.find((m) => m.id === sim.winner?.id) || null;
      } else if (active.length > 0) {
        if (!isTeams && !sim.winner) {
          if (isLastMode) {
            focusMarble = active.length >= 2 ? active[active.length - 2] : active[0];
          } else {
            const neededIdx = Math.max(0, sim.targetRank - sim.finishedList.length - 1);
            focusMarble = active[Math.min(neededIdx, active.length - 1)];
          }
        } else {
          focusMarble = active[0];
        }
      } else if (sim.winner) {
        focusMarble = marbles.find((m) => m.id === sim.winner?.id) || null;
      }

      // Slow motion & Zoom
      let wantSlowMo = false;
      if (sim.status === "running" && focusMarble) {
        if (isTeams) {
          // 팀 모드: 마지막 남은 1명이 바구니 직전일 때만 가볍게 슬로모션
          const distToBasket = basketTopY - focusMarble.y;
          wantSlowMo = active.length === 1 && distToBasket < 160 && distToBasket > -10;
        } else if (!sim.winner) {
          const distToFinish = map.finishY - focusMarble.y;
          if (isLastMode) {
            wantSlowMo = active.length === 2 && distToFinish < 245 && distToFinish > -15;
          } else {
            wantSlowMo = distToFinish < 245 && distToFinish > -15;
          }
        }
      }

      const targetTimeScale =
        sim.status !== "running"
          ? 1
          : wantSlowMo
          ? isTeams
            ? 0.45
            : 0.27
          : sim.speedMul;

      // 팀 모드에서는 모든 바구니와 셔터가 한눈에 보이도록 zoom = 1 유지
      const targetZoom = isTeams
        ? 1
        : sim.status === "finished"
        ? 1.3
        : sim.winnerZoomTimer > 0
        ? 1.48
        : wantSlowMo
        ? 1.6
        : 1;

      sim.timeScale += (targetTimeScale - sim.timeScale) * 0.14;
      sim.zoom += (targetZoom - sim.zoom) * 0.09;
      sim.shakeFlash = Math.max(0, sim.shakeFlash - rawDt * 3);

      // Flash decay
      for (const p of pins) if (p.flash > 0) p.flash = Math.max(0, p.flash - rawDt * 4.5);
      for (const b of movingBumpers) if (b.flash > 0) b.flash = Math.max(0, b.flash - rawDt * 4.5);
      for (const j of jumpPads) if (j.flash > 0) j.flash = Math.max(0, j.flash - rawDt * 3.8);
      for (const s of teamSlots) {
        if (s.shutterFlash > 0) s.shutterFlash = Math.max(0, s.shutterFlash - rawDt * 3.5);
      }

      // Confetti
      for (const c of sim.confetti) {
        c.x += c.vx * rawDt;
        c.y += c.vy * rawDt;
        c.vy += 480 * rawDt;
        c.rot += c.vrot * rawDt;
        c.life = Math.max(0, c.life - rawDt * 0.35);
      }
      if (sim.confetti.length > 0) {
        sim.confetti = sim.confetti.filter((c) => c.life > 0);
      }

      if (sim.status === "running" || sim.status === "finished") {
        const totalStepDt = rawDt * sim.timeScale;
        const steps = sim.speedMul >= 4 ? SUBSTEPS * 2 : SUBSTEPS;
        const dt = totalStepDt / steps;
        let stateChanged = false;

        for (let step = 0; step < steps; step++) {
          sim.elapsed += dt;

          for (const sp of spinners) {
            sp.angle += sp.speed * dt;
          }

          const gateStates = movingGates.map((g) => {
            const gx = g.cx + Math.sin(sim.elapsed * g.speed + g.phase) * g.amp;
            const gvx = Math.cos(sim.elapsed * g.speed + g.phase) * g.amp * g.speed;
            return { g, gx, gvx };
          });

          const bumperStates = movingBumpers.map((b) => {
            const bx = b.cx + Math.sin(sim.elapsed * b.speed + b.phase) * b.ampX;
            const by = b.cy + Math.cos(sim.elapsed * b.speed + b.phase) * b.ampY;
            const bvx = Math.cos(sim.elapsed * b.speed + b.phase) * b.ampX * b.speed;
            const bvy = -Math.sin(sim.elapsed * b.speed + b.phase) * b.ampY * b.speed;
            return { b, bx, by, bvx, bvy };
          });

          for (const m of marbles) {
            if (m.padCooldown > 0) m.padCooldown = Math.max(0, m.padCooldown - dt);

            m.vy += GRAVITY * dt;
            m.vx *= 0.9992;
            m.vy *= 0.9992;

            const spdSq = m.vx * m.vx + m.vy * m.vy;
            if (spdSq > MAX_SPEED * MAX_SPEED) {
              const s = MAX_SPEED / Math.sqrt(spdSq);
              m.vx *= s;
              m.vy *= s;
            }

            m.x += m.vx * dt;
            m.y += m.vy * dt;

            // 팀 배정 완료 구슬: 자기 바구니 안에서만 움직이고 안착
            if (isTeams && m.finished && m.teamIdx !== null) {
              const slot = teamSlots[m.teamIdx];
              const leftBound = slot.x1 + 5 + m.r;
              const rightBound = slot.x2 - 5 - m.r;
              if (m.x < leftBound) {
                m.x = leftBound;
                if (m.vx < 0) m.vx = -m.vx * 0.35;
              } else if (m.x > rightBound) {
                m.x = rightBound;
                if (m.vx > 0) m.vx = -m.vx * 0.35;
              }
              if (m.y < basketTopY + m.r + 8) {
                m.y = basketTopY + m.r + 8;
                if (m.vy < 0) m.vy = -m.vy * 0.25;
              }
              if (m.y > basketBottomY - m.r) {
                m.y = basketBottomY - m.r;
                if (m.vy > 0) m.vy = -m.vy * 0.28;
                m.vx *= 0.92;
              }
              continue;
            }

            // 좌우 외벽 & 천장 & 바닥
            if (m.x < WALL_PAD + m.r) {
              m.x = WALL_PAD + m.r;
              if (m.vx < 0) m.vx = -m.vx * 0.6;
            } else if (m.x > WORLD_W - WALL_PAD - m.r) {
              m.x = WORLD_W - WALL_PAD - m.r;
              if (m.vx > 0) m.vx = -m.vx * 0.6;
            }

            if (m.y < -140 + m.r) {
              m.y = -140 + m.r;
              if (m.vy < 0) m.vy = -m.vy * 0.5;
            }

            const floorY = map.finishY + 150;
            if (m.y > floorY - m.r) {
              m.y = floorY - m.r;
              if (m.vy > 0) m.vy = -m.vy * 0.35;
              m.vx *= 0.94;
            }

            // 정적 벽
            for (const w of activeWalls) {
              resolveSegmentCollision(m, w.x1, w.y1, w.x2, w.y2, w.r, 0.52);
            }

            // 왕복 셔터 게이트
            for (const { g, gx, gvx } of gateStates) {
              const hit = resolveSegmentCollision(
                m,
                gx - g.halfW,
                g.cy,
                gx + g.halfW,
                g.cy,
                g.thickness,
                0.78,
                { linear: { vx: gvx, vy: 0 } }
              );
              if (hit && step === 0) sfxRef.current?.playBumper(mutedRef.current);
            }

            // 점프 패드
            for (const pad of jumpPads) {
              if (m.finished || m.padCooldown > 0) continue;
              const hit = resolveSegmentCollision(m, pad.x1, pad.y1, pad.x2, pad.y2, 7, 0.9);
              if (hit) {
                m.vx = pad.nx * pad.power + (Math.random() - 0.5) * 240;
                m.vy = pad.ny * pad.power - Math.random() * 110;
                m.padCooldown = 0.25;
                pad.flash = 1;
                sfxRef.current?.playSpring(mutedRef.current);
              }
            }

            // 정적 핀 & 범퍼
            for (const p of pins) {
              const dx = m.x - p.x;
              const dy = m.y - p.y;
              const minDist = m.r + p.r;
              const distSq = dx * dx + dy * dy;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const nx = dx / dist;
                const ny = dy / dist;
                m.x += nx * (minDist - dist);
                m.y += ny * (minDist - dist);
                const vn = m.vx * nx + m.vy * ny;
                if (vn < 0) {
                  const j = -(1 + p.restitution) * vn;
                  m.vx += j * nx;
                  m.vy += j * ny;
                  if (p.bumper) {
                    m.vx += nx * 120 + (Math.random() - 0.5) * 35;
                    m.vy += ny * 120;
                    p.flash = 1;
                    if (step === 0) sfxRef.current?.playBumper(mutedRef.current);
                  }
                }
              }
            }

            // 이동 슈퍼 범퍼
            for (const { b, bx, by, bvx, bvy } of bumperStates) {
              const dx = m.x - bx;
              const dy = m.y - by;
              const minDist = m.r + b.r;
              const distSq = dx * dx + dy * dy;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const nx = dx / dist;
                const ny = dy / dist;
                m.x += nx * (minDist - dist);
                m.y += ny * (minDist - dist);
                const rvx = m.vx - bvx;
                const rvy = m.vy - bvy;
                const vn = rvx * nx + rvy * ny;
                if (vn < 0) {
                  const j = -(1 + b.restitution) * vn;
                  m.vx += j * nx + nx * 165 + (Math.random() - 0.5) * 45;
                  m.vy += j * ny + ny * 165;
                  b.flash = 1;
                  if (step === 0) sfxRef.current?.playBumper(mutedRef.current);
                }
              }
            }

            // 회전 날개 & 역회전 킥커
            for (const sp of spinners) {
              const bladePairs = sp.blades === 4 ? 2 : 1;
              for (let b = 0; b < bladePairs; b++) {
                const ang = sp.angle + (b * Math.PI) / 2;
                const cos = Math.cos(ang);
                const sin = Math.sin(ang);
                const hit = resolveSegmentCollision(
                  m,
                  sp.cx - cos * sp.radius,
                  sp.cy - sin * sp.radius,
                  sp.cx + cos * sp.radius,
                  sp.cy + sin * sp.radius,
                  sp.thickness,
                  sp.kicker ? 0.92 : 0.65,
                  { pivot: { cx: sp.cx, cy: sp.cy, omega: sp.speed } }
                );
                if (hit && sp.kicker && step === 0) {
                  sfxRef.current?.playBumper(mutedRef.current);
                }
              }
            }

            // 팀 모드: 바구니 칸막이 + 닫힌 셔터 반발 + 팀 배정 판정
            if (isTeams && !m.finished && m.y > basketTopY - 35) {
              // 바구니 사이 칸막이 충돌
              for (let i = 1; i < teamSlots.length; i++) {
                const divX = teamSlots[i].x1;
                resolveSegmentCollision(m, divX, basketTopY, divX, basketBottomY, 4.5, 0.55);
              }

              // 닫힌 셔터 충돌 -> 열린 바구니 방향으로 강하게 튕겨냄!
              for (const slot of teamSlots) {
                if (!slot.closed) continue;
                const hit = resolveSegmentCollision(
                  m,
                  slot.x1 + 2,
                  basketTopY,
                  slot.x2 - 2,
                  basketTopY,
                  6,
                  0.9
                );
                if (hit) {
                  const dir = findNearestOpenDir(teamSlots, slot.index);
                  m.vx = dir * (230 + Math.random() * 130);
                  m.vy = -Math.max(300, Math.abs(m.vy) * 0.8 + 180);
                  slot.shutterFlash = 1;
                  if (step === 0) sfxRef.current?.playBumper(mutedRef.current);
                }
              }

              // 바구니 진입 체크
              if (m.y >= basketTopY + 18) {
                const slot = teamSlots.find((s) => m.x >= s.x1 && m.x <= s.x2);
                if (slot) {
                  if (!slot.closed && slot.members.length < slot.capacity) {
                    m.finished = true;
                    m.teamIdx = slot.index;
                    slot.members.push(m);
                    sim.finishedList.push(m);
                    m.finishOrder = sim.finishedList.length;
                    stateChanged = true;

                    if (slot.members.length >= slot.capacity) {
                      slot.closed = true;
                      slot.shutterFlash = 1;
                      sfxRef.current?.playShutterClose(mutedRef.current);
                    } else {
                      sfxRef.current?.playFinish(mutedRef.current);
                    }

                    if (sim.finishedList.length >= marbles.length && sim.status === "running") {
                      sim.status = "finished";
                      spawnConfetti(sim, WORLD_W / 2, basketTopY - 40, 120);
                      sfxRef.current?.playFanfare(mutedRef.current);
                      setStatus("finished");
                    }
                  } else {
                    // 동시에 진입해 셔터가 막 닫힌 경우 위로 튕겨냄
                    const dir = findNearestOpenDir(teamSlots, slot.index);
                    m.y = basketTopY - m.r - 6;
                    m.vx = dir * (250 + Math.random() * 110);
                    m.vy = -380;
                    slot.shutterFlash = 1;
                    sfxRef.current?.playBumper(mutedRef.current);
                  }
                }
              }
            }
          }

          // 구슬 <-> 구슬 충돌
          for (let i = 0; i < marbles.length; i++) {
            const a = marbles[i];
            for (let j = i + 1; j < marbles.length; j++) {
              const b = marbles[j];
              // 팀 모드에서는 바구니 안착 구슬과 바깥 구슬이 서로 방해하지 않도록 분리
              if (isTeams && a.finished !== b.finished) continue;
              if (isTeams && a.finished && b.finished && a.teamIdx !== b.teamIdx) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const minDist = a.r + b.r;
              const distSq = dx * dx + dy * dy;
              if (distSq < minDist * minDist) {
                const dist = Math.sqrt(distSq) || 0.0001;
                const nx = dx / dist;
                const ny = dy / dist;
                const overlap = (minDist - dist) * 0.5;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;

                const rvx = b.vx - a.vx;
                const rvy = b.vy - a.vy;
                const vn = rvx * nx + rvy * ny;
                if (vn < 0) {
                  const restitution = isTeams && a.finished ? 0.3 : 0.72;
                  const jImp = -(1 + restitution) * vn * 0.5;
                  a.vx -= jImp * nx;
                  a.vy -= jImp * ny;
                  b.vx += jImp * nx;
                  b.vy += jImp * ny;
                }
              }
            }
          }
        }

        // 끼임 탈출 + 잔상 + Rank 모드 결승 판정
        for (const m of marbles) {
          if (!m.finished) {
            const spd = Math.hypot(m.vx, m.vy);
            if (spd < 34) {
              m.stuckTimer += rawDt * sim.timeScale;
              if (m.stuckTimer > 0.7) {
                m.vx += (Math.random() - 0.5) * 290;
                m.vy -= 185 + Math.random() * 130;
                m.stuckTimer = 0;
              }
            } else {
              m.stuckTimer = 0;
            }

            if (!isTeams && m.y >= map.finishY) {
              m.finished = true;
              sim.finishedList.push(m);
              m.finishOrder = sim.finishedList.length;
              stateChanged = true;

              if (sim.status === "running") {
                const total = marbles.length;

                if (isLastMode) {
                  if (sim.finishedList.length === total - 1) {
                    const survivor = marbles.find((x) => !x.finished);
                    if (survivor) {
                      survivor.finished = true;
                      sim.finishedList.push(survivor);
                      survivor.finishOrder = sim.finishedList.length;
                      sim.winner = {
                        id: survivor.id,
                        name: survivor.name,
                        color: survivor.color,
                        rank: survivor.finishOrder,
                      };
                      spawnConfetti(sim, survivor.x, survivor.y);
                      sfxRef.current?.playFanfare(mutedRef.current);
                      setWinner(sim.winner);
                    }
                    sim.status = "finished";
                    setStatus("finished");
                  } else {
                    sfxRef.current?.playFinish(mutedRef.current);
                  }
                } else {
                  if (!sim.winner && m.finishOrder === sim.targetRank) {
                    sim.winner = {
                      id: m.id,
                      name: m.name,
                      color: m.color,
                      rank: m.finishOrder,
                    };
                    sim.winnerZoomTimer = 1.4;
                    spawnConfetti(sim, m.x, map.finishY);
                    sfxRef.current?.playFanfare(mutedRef.current);
                    setWinner(sim.winner);
                  } else {
                    sfxRef.current?.playFinish(mutedRef.current);
                  }

                  if (sim.finishedList.length >= total) {
                    sim.status = "finished";
                    setStatus("finished");
                  }
                }
              }
            }
          }

          m.trail.push({ x: m.x, y: m.y });
          if (m.trail.length > 6) m.trail.shift();
        }

        if (stateChanged) {
          syncHudStates(sim);
        }
      } else {
        sim.elapsed += rawDt * 0.45;
        for (const sp of spinners) {
          sp.angle += sp.speed * 0.25 * rawDt;
        }
      }

      // Camera tracking
      const desiredCamX =
        !isTeams && sim.zoom > 1.05 && focusMarble ? focusMarble.x : WORLD_W / 2;
      const desiredCamY =
        sim.status === "ready"
          ? 270
          : focusMarble
          ? focusMarble.y + 45
          : map.finishY - 60;

      const halfVisW = WORLD_W / (2 * sim.zoom);
      const clampedX = clamp(desiredCamX, halfVisW, WORLD_W - halfVisW);

      const scale = (cssW / WORLD_W) * sim.zoom;
      const halfVisH = cssH / (2 * scale);
      const minCamY = Math.max(120, halfVisH - 40);
      const maxCamY = Math.max(minCamY, map.finishY + 170 - halfVisH);
      const clampedY = clamp(desiredCamY, minCamY, maxCamY);

      sim.camX += (clampedX - sim.camX) * 0.1;
      sim.camY += (clampedY - sim.camY) * 0.1;

      const nowMs = performance.now();
      if (nowMs - sim.lastHudSync > 160) {
        sim.lastHudSync = nowMs;
        syncHudStates(sim);
      }
    };

    const draw = (sim: SimState) => {
      const {
        map,
        activeWalls,
        pins,
        spinners,
        movingGates,
        movingBumpers,
        jumpPads,
        teamSlots,
        basketTopY,
        basketBottomY,
        marbles,
        confetti,
      } = sim;
      const isTeams = sim.gameMode === "teams";

      ctx.fillStyle = "#090F1E";
      ctx.fillRect(0, 0, cssW, cssH);

      const scale = (cssW / WORLD_W) * sim.zoom;
      const shakeX = sim.shakeFlash > 0 ? (Math.random() - 0.5) * 10 * sim.shakeFlash : 0;
      const shakeY = sim.shakeFlash > 0 ? (Math.random() - 0.5) * 10 * sim.shakeFlash : 0;

      ctx.save();
      ctx.translate(cssW / 2 + shakeX, cssH / 2 + shakeY);
      ctx.scale(scale, scale);
      ctx.translate(-sim.camX, -sim.camY);

      // Track background & grid
      ctx.fillStyle = "#0D1528";
      ctx.fillRect(WALL_PAD, -140, WORLD_W - WALL_PAD * 2, map.finishY + 295);

      ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
      ctx.lineWidth = 1;
      for (let y = 0; y <= map.finishY + 120; y += 80) {
        ctx.beginPath();
        ctx.moveTo(WALL_PAD, y);
        ctx.lineTo(WORLD_W - WALL_PAD, y);
        ctx.stroke();
      }

      // Chaos Zone highlight
      const dangerTop = map.finishY - 560;
      const grad = ctx.createLinearGradient(0, dangerTop, 0, isTeams ? basketTopY : map.finishY);
      grad.addColorStop(0, "rgba(239, 68, 68, 0)");
      grad.addColorStop(0.5, "rgba(249, 115, 22, 0.07)");
      grad.addColorStop(1, "rgba(239, 68, 68, 0.13)");
      ctx.fillStyle = grad;
      ctx.fillRect(WALL_PAD, dangerTop, WORLD_W - WALL_PAD * 2, (isTeams ? basketTopY : map.finishY) - dangerTop);

      ctx.fillStyle = "rgba(251, 146, 60, 0.45)";
      ctx.font = "900 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠ CHAOS ZONE ⚠", WORLD_W / 2, dangerTop + 22);

      // Start gate
      if (sim.status === "ready") {
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(WALL_PAD + 8, GATE_Y);
        ctx.lineTo(WORLD_W - WALL_PAD - 8, GATE_Y);
        ctx.stroke();
      }

      // Bottom Zone: Team Baskets OR Finish Line
      if (isTeams) {
        for (const slot of teamSlots) {
          const w = slot.x2 - slot.x1;
          const h = basketBottomY - basketTopY;

          // 바구니 배경 틴트
          ctx.fillStyle = slot.closed ? `${slot.color}14` : `${slot.color}24`;
          ctx.fillRect(slot.x1, basketTopY, w, h);

          // 바구니 상단 팀 헤더 & 남은 자리 표시
          ctx.fillStyle = slot.color;
          ctx.font = "900 16px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(slot.shortLabel, slot.x1 + w / 2, basketTopY + 32);

          ctx.fillStyle = slot.closed ? "#fca5a5" : "rgba(255,255,255,0.75)";
          ctx.font = "800 11px sans-serif";
          ctx.fillText(
            slot.closed ? "FULL" : `${slot.members.length}/${slot.capacity}`,
            slot.x1 + w / 2,
            basketTopY + 48
          );
        }

        // 바구니 칸막이
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        for (let i = 1; i < teamSlots.length; i++) {
          const x = teamSlots[i].x1;
          ctx.beginPath();
          ctx.moveTo(x, basketTopY);
          ctx.lineTo(x, basketBottomY);
          ctx.stroke();
        }

        // 정원 마감 자동 셔터 (닫힌 바구니 입구)
        for (const slot of teamSlots) {
          if (!slot.closed) continue;
          ctx.save();
          // 셔터 발광
          if (slot.shutterFlash > 0.05) {
            ctx.strokeStyle = `rgba(248, 113, 113, ${0.4 + slot.shutterFlash * 0.5})`;
            ctx.lineWidth = 18;
            ctx.beginPath();
            ctx.moveTo(slot.x1 + 6, basketTopY);
            ctx.lineTo(slot.x2 - 6, basketTopY);
            ctx.stroke();
          }
          // 셔터 본체
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 10;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(slot.x1 + 5, basketTopY);
          ctx.lineTo(slot.x2 - 5, basketTopY);
          ctx.stroke();

          // 셔터 경계 줄무늬
          ctx.strokeStyle = "#fecaca";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(slot.x1 + 8, basketTopY);
          ctx.lineTo(slot.x2 - 8, basketTopY);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        const sq = 16;
        const stripCols = Math.ceil((WORLD_W - WALL_PAD * 2) / sq);
        for (let row = 0; row < 2; row++) {
          for (let col = 0; col < stripCols; col++) {
            ctx.fillStyle = (row + col) % 2 === 0 ? "#ffffff" : "#1e293b";
            ctx.fillRect(WALL_PAD + col * sq, map.finishY + row * sq, sq, sq);
          }
        }
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.font = "900 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("FINISH", WORLD_W / 2, map.finishY - 10);
      }

      // Outer walls
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, -140);
      ctx.lineTo(WALL_PAD, map.finishY + 150);
      ctx.lineTo(WORLD_W - WALL_PAD, map.finishY + 150);
      ctx.lineTo(WORLD_W - WALL_PAD, -140);
      ctx.stroke();

      // Static walls
      ctx.lineCap = "round";
      for (const w of activeWalls) {
        ctx.strokeStyle = w.color || "#475569";
        ctx.lineWidth = w.r * 2;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();
      }

      // Jump pads
      for (const pad of jumpPads) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.strokeStyle =
          pad.flash > 0.05
            ? `rgba(52, 211, 153, ${0.4 + pad.flash * 0.55})`
            : "rgba(16, 185, 129, 0.25)";
        ctx.lineWidth = 18 + pad.flash * 12;
        ctx.beginPath();
        ctx.moveTo(pad.x1, pad.y1);
        ctx.lineTo(pad.x2, pad.y2);
        ctx.stroke();

        ctx.strokeStyle = pad.flash > 0.2 ? "#a7f3d0" : "#10b981";
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(pad.x1, pad.y1);
        ctx.lineTo(pad.x2, pad.y2);
        ctx.stroke();

        const mx = (pad.x1 + pad.x2) / 2;
        const my = (pad.y1 + pad.y2) / 2 - 12 - pad.flash * 8;
        ctx.fillStyle = "#6ee7b7";
        ctx.font = "900 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▲▲", mx, my);
        ctx.restore();
      }

      // Moving shutter gates
      for (const g of movingGates) {
        const gx = g.cx + Math.sin(sim.elapsed * g.speed + g.phase) * g.amp;
        ctx.strokeStyle = "rgba(239, 68, 68, 0.2)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(g.cx - g.amp - g.halfW, g.cy);
        ctx.lineTo(g.cx + g.amp + g.halfW, g.cy);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = g.color;
        ctx.lineWidth = g.thickness * 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(gx - g.halfW, g.cy);
        ctx.lineTo(gx + g.halfW, g.cy);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(gx - g.halfW + 6, g.cy);
        ctx.lineTo(gx + g.halfW - 6, g.cy);
        ctx.stroke();
      }

      // Static pins & bumpers
      for (const p of pins) {
        if (p.bumper) {
          const glowR = p.r + p.flash * 9;
          ctx.beginPath();
          ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
          ctx.fillStyle =
            p.flash > 0.05
              ? `rgba(244, 114, 182, ${0.25 + p.flash * 0.45})`
              : "rgba(236, 72, 153, 0.14)";
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.flash > 0.2 ? "#f472b6" : "#be185d";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#fbcfe8";
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = "#94a3b8";
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "#e2e8f0";
          ctx.stroke();
        }
      }

      // Moving super bumpers
      for (const b of movingBumpers) {
        const bx = b.cx + Math.sin(sim.elapsed * b.speed + b.phase) * b.ampX;
        const by = b.cy + Math.cos(sim.elapsed * b.speed + b.phase) * b.ampY;

        ctx.beginPath();
        ctx.arc(bx, by, b.r + 7 + b.flash * 10, 0, Math.PI * 2);
        ctx.fillStyle =
          b.flash > 0.05
            ? `rgba(251, 191, 36, ${0.3 + b.flash * 0.5})`
            : "rgba(245, 158, 11, 0.18)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fillStyle = b.flash > 0.2 ? "#fde047" : "#d97706";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#fef3c7";
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "900 13px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("★", bx, by + 4.5);
      }

      // Spinners & upward kickers
      for (const sp of spinners) {
        const bladePairs = sp.blades === 4 ? 2 : 1;
        ctx.lineCap = "round";
        for (let b = 0; b < bladePairs; b++) {
          const ang = sp.angle + (b * Math.PI) / 2;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = sp.thickness * 2;
          ctx.beginPath();
          ctx.moveTo(sp.cx - cos * sp.radius, sp.cy - sin * sp.radius);
          ctx.lineTo(sp.cx + cos * sp.radius, sp.cy + sin * sp.radius);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(sp.cx, sp.cy, sp.thickness + 4, 0, Math.PI * 2);
        ctx.fillStyle = sp.kicker ? "#7c2d12" : "#0f172a";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = sp.kicker ? "#fed7aa" : "#ffffff";
        ctx.stroke();
      }

      // Marbles
      for (const m of marbles) {
        if (m.trail.length > 1 && !m.finished) {
          for (let i = 0; i < m.trail.length - 1; i++) {
            const pt = m.trail[i];
            const alpha = ((i + 1) / m.trail.length) * 0.25;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, m.r * (0.45 + (i / m.trail.length) * 0.45), 0, Math.PI * 2);
            ctx.fillStyle = m.color;
            ctx.globalAlpha = alpha;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        if (!isTeams && sim.winner && sim.winner.id === m.id) {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r + 8, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(251, 191, 36, 0.38)";
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.color;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle =
          isTeams && m.teamIdx !== null ? teamSlots[m.teamIdx].color : "#ffffff";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(m.x - m.r * 0.32, m.y - m.r * 0.32, m.r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.fill();
      }

      // Marble labels
      ctx.font = "800 11px sans-serif";
      ctx.textAlign = "center";
      for (const m of marbles) {
        const prefix =
          isTeams && m.teamIdx !== null
            ? `[${teamSlots[m.teamIdx].shortLabel}] `
            : !isTeams && m.finished
            ? `#${m.finishOrder} `
            : "";
        const shortName = m.name.length > 7 ? `${m.name.slice(0, 6)}…` : m.name;
        const label = `${prefix}${shortName}`;
        const tw = ctx.measureText(label).width;
        const bw = tw + 10;
        const bh = 16;
        const bx = m.x - bw / 2;
        const by = m.y - m.r - bh - 3;

        ctx.fillStyle =
          !isTeams && sim.winner && sim.winner.id === m.id
            ? "rgba(217, 119, 6, 0.92)"
            : isTeams && m.teamIdx !== null
            ? teamSlots[m.teamIdx].color
            : "rgba(15, 23, 42, 0.85)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fill();

        ctx.fillStyle = "#f8fafc";
        ctx.fillText(label, m.x, by + 11.5);
      }

      // Confetti
      for (const c of confetti) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.globalAlpha = c.life;
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
        ctx.restore();
      }

      ctx.restore();

      // Slow motion border
      if (sim.status === "running" && sim.timeScale < 0.55) {
        ctx.save();
        ctx.strokeStyle = "rgba(251, 191, 36, 0.6)";
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, cssW - 6, cssH - 6);
        ctx.fillStyle = "rgba(251, 191, 36, 0.95)";
        ctx.font = "900 12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("⚡ SLOW MOTION", cssW / 2, 26);
        ctx.restore();
      }
    };

    const loop = (now: number) => {
      const rawDt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const sim = simRef.current;
      if (sim) {
        stepPhysics(sim, rawDt);
        draw(sim);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [syncHudStates]);

  const maps: { id: MapId; emoji: string; name: string }[] = [
    { id: "classic", emoji: "🎡", name: "Classic" },
    { id: "windmill", emoji: "🌀", name: "Windmill" },
    { id: "pinball", emoji: "⚡", name: "Pinball" },
  ];

  // 팀당 예상 정원 표시 문자열 (예: 8명 / 3팀 -> "3 / 3 / 2")
  const teamCapacityPreview = useMemo(() => {
    const n = parsedItems.length;
    const base = Math.floor(n / teamCount);
    const rem = n % teamCount;
    return Array.from({ length: teamCount }, (_, i) => base + (i < rem ? 1 : 0)).join(" / ");
  }, [parsedItems.length, teamCount]);

  return (
    <main className="min-h-screen bg-[#070B14] text-white px-4 py-5 md:px-7 md:py-7">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white inline-flex items-center gap-1.5 text-xs font-bold transition"
            >
              <ArrowLeft className="w-4 h-4" /> Main
            </Link>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
              <span>🎱</span> Marble Roulette
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/25 text-indigo-200 text-xs font-bold">
              {parsedItems.length} Marbles
            </span>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label="Sound"
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4 items-start">
          {/* Left: Roulette Arena Canvas */}
          <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#090F1E] shadow-2xl">
            <div
              ref={containerRef}
              className="w-full h-[540px] sm:h-[650px] lg:h-[740px]"
            >
              <canvas ref={canvasRef} className="block w-full h-full" />
            </div>

            {/* Live HUD Overlay (Rank vs Teams) */}
            {gameMode === "rank" && liveRanks.length > 0 && (
              <div className="absolute top-3 left-3 z-10 w-40 sm:w-44 bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-2xl p-2.5 space-y-1.5 pointer-events-none">
                <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-1">
                  <span>Live Rank</span>
                  <span>
                    {finishedRanks.length}/{parsedItems.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {liveRanks.slice(0, 6).map((row, idx) => (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-1.5 text-xs px-1"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-5 text-[10px] font-black text-slate-400 shrink-0">
                          {row.finished ? getRankMedal(row.finishOrder) : idx + 1}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="font-bold text-slate-100 truncate">
                          {row.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0">
                        {row.finished ? "✓" : `${row.progress}%`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {gameMode === "teams" && teamSummaries.length > 0 && (
              <div className="absolute top-3 left-3 z-10 w-40 sm:w-44 bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-2xl p-2.5 space-y-1.5 pointer-events-none">
                <div className="flex items-center justify-between text-[10px] font-extrabold text-slate-400 uppercase tracking-wider px-1">
                  <span>Team Slots</span>
                  <span>
                    {finishedRanks.length}/{parsedItems.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {teamSummaries.map((t) => (
                    <div
                      key={t.index}
                      className="flex items-center justify-between gap-1.5 text-xs px-1"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: t.color }}
                        />
                        <span className="font-bold text-slate-100 truncate">
                          {t.label}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-black shrink-0 ${
                          t.closed ? "text-rose-400" : "text-slate-300"
                        }`}
                      >
                        {t.closed ? "FULL" : `${t.members.length}/${t.capacity}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Winner Floating Banner (Rank Mode only) */}
            {gameMode === "rank" && status === "running" && winner && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-24px)] max-w-md bg-slate-900/90 backdrop-blur-md border border-amber-400/50 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-2xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-black text-amber-300 uppercase tracking-wider">
                      #{winner.rank} Winner · Remaining ({finishedRanks.length}/{parsedItems.length})
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-3 h-3 rounded-full border border-white shrink-0"
                        style={{ backgroundColor: winner.color }}
                      />
                      <p className="text-base font-black text-white truncate">
                        {winner.name}
                      </p>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFinishNow}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black shrink-0 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" /> End
                </button>
              </div>
            )}

            {/* Running Quick Controls Overlay */}
            {status === "running" && (
              <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShake}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1 backdrop-blur-md cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" /> Shake
                </button>
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 backdrop-blur-md cursor-pointer ${
                    speedMul > 1
                      ? "bg-indigo-600 border-indigo-400 text-white"
                      : "bg-slate-950/75 border-white/15 text-slate-300 hover:text-white"
                  }`}
                >
                  <FastForward className="w-3.5 h-3.5" /> {speedMul}x
                </button>
                {gameMode === "teams" && (
                  <button
                    type="button"
                    onClick={handleFinishNow}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold inline-flex items-center gap-1 backdrop-blur-md cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" /> End
                  </button>
                )}
              </div>
            )}

            {/* Final Result Overlay: Rank Mode */}
            {gameMode === "rank" && status === "finished" && winner && (
              <div className="absolute inset-0 z-20 bg-black/55 backdrop-blur-[3px] flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-slate-900/95 border border-amber-400/40 rounded-3xl p-5 space-y-4 shadow-2xl">
                  <div className="text-center space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-black">
                      <Sparkles className="w-3.5 h-3.5" />
                      {winMode === "first"
                        ? "1ST WINNER"
                        : winMode === "last"
                        ? "LAST SURVIVOR"
                        : `#${winner.rank} WINNER`}
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Trophy className="w-7 h-7 text-amber-400 shrink-0" />
                      <span
                        className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                        style={{ backgroundColor: winner.color }}
                      />
                      <p className="text-2xl font-black text-white truncate">
                        {winner.name}
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-400 px-1">
                      <span className="inline-flex items-center gap-1">
                        <ListOrdered className="w-3.5 h-3.5 text-indigo-400" />
                        Final Rankings ({finishedRanks.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyResult}
                        className="text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedResult ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                      {finishedRanks.map((row) => {
                        const isChosenWinner = row.id === winner.id;
                        return (
                          <div
                            key={row.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs ${
                              isChosenWinner
                                ? "bg-amber-500/20 border border-amber-400/40 text-amber-100"
                                : "bg-slate-900/70 text-slate-200"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-7 font-black text-center shrink-0">
                                {getRankMedal(row.finishOrder)}
                              </span>
                              <span
                                className="w-3 h-3 rounded-full shrink-0 border border-white/60"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="font-bold truncate">{row.name}</span>
                            </div>
                            {isChosenWinner && (
                              <span className="text-[10px] font-black text-amber-300 shrink-0">
                                WIN
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleStart}
                      className="py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Replay
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Final Result Overlay: Teams Mode */}
            {gameMode === "teams" && status === "finished" && (
              <div className="absolute inset-0 z-20 bg-black/60 backdrop-blur-[3px] flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-slate-900/95 border border-emerald-400/40 rounded-3xl p-5 space-y-4 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-emerald-400" />
                      <h2 className="text-lg font-black text-white">
                        Final Teams ({teamSummaries.length})
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyResult}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-indigo-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedResult ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy Teams
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                    {teamSummaries.map((team) => (
                      <div
                        key={team.index}
                        className="rounded-2xl bg-slate-950 border p-3 space-y-2"
                        style={{ borderColor: `${team.color}66` }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-xs font-black"
                            style={{ color: team.color }}
                          >
                            {team.label}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">
                            {team.members.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {team.members.map((m) => (
                            <span
                              key={m.id}
                              className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-100 inline-flex items-center gap-1"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: m.color }}
                              />
                              {m.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleStart}
                      className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Replay
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Control Panel & Live Result Board */}
          <aside className="space-y-4">
            <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-5 space-y-5 shadow-xl">
              {/* Mode Switch: Rank vs Teams */}
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  disabled={status === "running"}
                  onClick={() => {
                    setGameMode("rank");
                    if (status === "finished") setStatus("ready");
                  }}
                  className={`py-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                    gameMode === "rank"
                      ? "bg-indigo-600 text-white shadow-md"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" /> Rank
                </button>
                <button
                  type="button"
                  disabled={status === "running"}
                  onClick={() => {
                    setGameMode("teams");
                    if (status === "finished") setStatus("ready");
                  }}
                  className={`py-2.5 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40 ${
                    gameMode === "teams"
                      ? "bg-emerald-600 text-white shadow-md"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" /> Teams
                </button>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-[1fr_auto] gap-2">
                {status === "ready" ? (
                  <button
                    type="button"
                    disabled={parsedItems.length === 0}
                    onClick={handleStart}
                    className={`py-3.5 px-5 rounded-2xl disabled:opacity-40 font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg transition cursor-pointer ${
                      gameMode === "teams"
                        ? "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/20"
                        : "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/25"
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current" /> Start
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="py-3.5 px-5 rounded-2xl bg-rose-600 hover:bg-rose-500 font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" /> Reset
                  </button>
                )}

                <button
                  type="button"
                  disabled={status === "running"}
                  onClick={handleShuffle}
                  aria-label="Shuffle"
                  className="px-4 rounded-2xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-40 text-slate-300 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              </div>

              {/* Map Selector */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-400">Map</span>
                <div className="grid grid-cols-3 gap-2">
                  {maps.map((m) => {
                    const active = mapId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={status === "running"}
                        onClick={() => {
                          setMapId(m.id);
                          if (status === "finished") setStatus("ready");
                        }}
                        className={`py-2.5 px-2 rounded-2xl border text-center transition cursor-pointer disabled:opacity-40 ${
                          active
                            ? "bg-indigo-600/25 border-indigo-400 text-white"
                            : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600"
                        }`}
                      >
                        <div className="text-base">{m.emoji}</div>
                        <div className="text-[11px] font-extrabold mt-0.5">{m.name}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Conditional Rule: Rank Winner vs Team Count */}
              {gameMode === "rank" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Winner</span>
                    <span className="text-amber-300">
                      {winMode === "first"
                        ? "1st"
                        : winMode === "last"
                        ? "Last"
                        : `#${effectiveTargetRank}`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { key: "first", label: "🏆 1st" },
                        { key: "last", label: "🐢 Last" },
                        { key: "custom", label: "🎯 #N" },
                      ] as const
                    ).map((item) => {
                      const active = winMode === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          disabled={status === "running"}
                          onClick={() => {
                            setWinMode(item.key);
                            if (status === "finished") setStatus("ready");
                          }}
                          className={`py-2 rounded-xl border text-xs font-extrabold cursor-pointer disabled:opacity-40 ${
                            active
                              ? "bg-amber-500/20 border-amber-400 text-amber-200"
                              : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  {winMode === "custom" && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-slate-400 font-semibold">Target Rank</span>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, parsedItems.length)}
                        disabled={status === "running"}
                        value={customRank}
                        onChange={(e) =>
                          setCustomRank(Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-20 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-center text-sm font-black text-white focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>Teams</span>
                    <span className="text-emerald-300">
                      {teamCount} Teams ({teamCapacityPreview})
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[2, 3, 4, 5, 6].map((cnt) => {
                      const active = teamCount === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          disabled={status === "running"}
                          onClick={() => {
                            setTeamCount(cnt);
                            if (status === "finished") setStatus("ready");
                          }}
                          className={`py-2 rounded-xl border text-xs font-black cursor-pointer disabled:opacity-40 ${
                            active
                              ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                              : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          {cnt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Players Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-400">
                    Players <span className="text-slate-500">(e.g. Alex*3)</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { key: "10", label: "1~10" },
                        { key: "20", label: "1~20" },
                        { key: "demo", label: "Demo" },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        disabled={status === "running"}
                        onClick={() => applyPreset(p.key)}
                        className="px-2 py-0.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-bold text-slate-300 cursor-pointer disabled:opacity-40"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={4}
                  disabled={status === "running"}
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    if (status === "finished") setStatus("ready");
                  }}
                  placeholder="Alice, Bob*2, Chris"
                  className="w-full rounded-2xl bg-slate-950 border border-slate-800 focus:border-indigo-400 focus:outline-none p-3 text-sm text-white placeholder:text-slate-600 resize-none disabled:opacity-50"
                />
              </div>
            </div>

            {/* Live Finish Board: Rank Mode */}
            {gameMode === "rank" && finishedRanks.length > 0 && (
              <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-4 space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-300 px-1">
                  <span className="inline-flex items-center gap-1.5">
                    <ListOrdered className="w-4 h-4 text-emerald-400" />
                    Finish Order ({finishedRanks.length}/{parsedItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyResult}
                    className="text-[11px] text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedResult ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>

                <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                  {finishedRanks.map((row) => {
                    const isWin = winner?.id === row.id;
                    return (
                      <div
                        key={row.id}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs ${
                          isWin
                            ? "bg-amber-500/20 border border-amber-400/40 text-amber-100"
                            : "bg-slate-950/80 border border-slate-800/80 text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 font-black text-center shrink-0">
                            {getRankMedal(row.finishOrder)}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: row.color }}
                          />
                          <span className="font-bold truncate">{row.name}</span>
                        </div>
                        {isWin && (
                          <span className="text-[10px] font-black text-amber-300 shrink-0">
                            WIN
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Team Cards: Teams Mode */}
            {gameMode === "teams" && teamSummaries.length > 0 && (
              <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-4 space-y-2.5 shadow-xl">
                <div className="flex items-center justify-between text-xs font-extrabold text-slate-300 px-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-400" />
                    Teams ({finishedRanks.length}/{parsedItems.length})
                  </span>
                  {finishedRanks.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyResult}
                      className="text-[11px] text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedResult ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {teamSummaries.map((team) => (
                    <div
                      key={team.index}
                      className="rounded-2xl bg-slate-950 border p-2.5 space-y-1.5"
                      style={{ borderColor: `${team.color}55` }}
                    >
                      <div className="flex items-center justify-between text-[11px] font-black">
                        <span style={{ color: team.color }}>{team.label}</span>
                        <span className={team.closed ? "text-rose-400" : "text-slate-400"}>
                          {team.members.length}/{team.capacity}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 min-h-[22px]">
                        {team.members.map((m) => (
                          <span
                            key={m.id}
                            className="px-1.5 py-0.5 rounded-md bg-slate-900 text-[10px] font-bold text-slate-200 inline-flex items-center gap-1"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: m.color }}
                            />
                            {m.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}