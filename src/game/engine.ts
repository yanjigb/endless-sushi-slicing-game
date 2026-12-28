import { BigNum, formatBig } from './bignum';
import { audio } from './audio';
import {
  comboMultiplier,
  cutsRequiredForRoll,
  MILESTONES,
  nextMilestone,
  NORMAL_CUT_INTERVAL,
  NORMAL_CUT_RATE,
  prevMilestone,
  slicesPerCut,
  stageFor,
  STAGES,
  UPGRADES,
  upgradeCost,
  type GameMode,
  type Stage,
  type UpgradeKey,
  type UpgradeLevels,
} from './progression';
import {
  computeBoardLayout,
  drawChefKnife,
  drawCrossSection,
  drawRollSegment,
  KIND_INFO,
  NORMAL_KINDS,
  renderBackground,
  type BoardLayout,
  type CutGuide,
  type SushiKind,
} from './render';
import {
  bestScore,
  checkpointRun,
  loadLifetime,
  loadRuns,
  saveLifetime,
  saveRun,
  type RunRecord,
  type Settings,
} from './storage';

export type Phase = 'menu' | 'playing' | 'paused' | 'gameover';

interface ActiveRoll {
  kind: SushiKind;
  totalCuts: number;
  cutsDone: number;
  slideIn: number; // 0 -> 1 entrance ease
  finishHold: number; // brief pause after final cut before plating
  plating: boolean;
  seed: number;
  isSenbon: boolean;
}

interface CutPiece {
  active: boolean;
  kind: SushiKind;
  x0: number;
  x1: number;
  y: number;
  offsetX: number;
  targetOffsetX: number;
  hopY: number;
  vy: number;
  persp: number;
  seed: number;
  r: number;
  // Flying to serving tray animation
  flying: boolean;
  flyT: number;
  startX: number;
  startY: number;
  destX: number;
  destY: number;
}

interface TraySushi {
  active: boolean;
  kind: SushiKind;
  x: number;
  y: number;
  r: number;
  seed: number;
  pop: number;
}

interface BoardParticle {
  active: boolean;
  x: number;
  y: number;
  z: number; // height above the wooden cutting board
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  type: 0 | 1 | 2; // 0 = rice grain, 1 = ingredient fleck, 2 = golden/spark
  rot: number;
  vrot: number;
}

interface CutMark {
  active: boolean;
  x: number;
  y: number;
  h: number;
  life: number;
  color: string;
}

interface SlashFlash {
  active: boolean;
  x: number;
  yTop: number;
  yBot: number;
  life: number;
  color: string;
}

interface FloatText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
  weight: string;
}

interface Ring {
  active: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
  width: number;
}

export interface UpgradeView {
  key: UpgradeKey;
  name: string;
  jp: string;
  icon: string;
  level: number;
  maxed: boolean;
  cost: string;
  canAfford: boolean;
  desc: string;
}

export interface HudSnapshot {
  slices: string;
  slicesPerSec: string;
  score: string;
  yen: string;
  best: string;
  combo: number;
  mult: number;
  rollsPlated: number;
  rollName: string;
  rollJp: string;
  rollCutsDone: number;
  rollTotalCuts: number;
  stageName: string;
  stageJp: string;
  stageId: number;
  accent: string;
  progress: number;
  nextMilestone: string;
  power: string;
  knife: string;
  lives: number;
  time: number;
  accuracy: number;
  mode: GameMode;
  fever: number; // > 0 means active seconds remaining
  feverCharge: number; // 0..1
  autoPlay: boolean;
  autoUpgrade: boolean;
  upgrades: UpgradeView[];
  fps: number;
}

export interface GameOverInfo {
  score: BigNum;
  slices: BigNum;
  combo: number;
  rolls: number;
  mode: GameMode;
  isBest: boolean;
  prevBest: BigNum;
  rank: number;
  stage: Stage;
  accuracy: number;
  cuts: number;
}

export interface EngineEvents {
  onPhase: (p: Phase) => void;
  onMilestone: (payload: { value: string; stage: Stage; unlock?: string }) => void;
  onGameOver: (info: GameOverInfo) => void;
}

const MAX_PIECES = 48;
const MAX_TRAY = 14;
const MAX_PART = 650;
const MAX_MARKS = 40;
const MAX_FLASH = 16;
const MAX_TEXT = 44;
const MAX_RING = 12;
const COMBO_WINDOW = 2.6;

export class Engine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  bg = document.createElement('canvas');
  w = 1;
  h = 1;
  dpr = 1;
  layout: BoardLayout = computeBoardLayout(800, 600);

  // Starts immediately in playing mode so Auto-Chef is slicing right away!
  phase: Phase = 'playing';
  mode: GameMode = 'endless';
  settings: Settings;
  events: EngineEvents;

  // Object pools
  pieces: CutPiece[] = [];
  tray: TraySushi[] = [];
  parts: BoardParticle[] = [];
  marks: CutMark[] = [];
  slashes: SlashFlash[] = [];
  texts: FloatText[] = [];
  rings: Ring[] = [];

  // Roll & Chef knife state
  roll!: ActiveRoll;
  rollIndex = 0;
  rollsPlated = 0;
  trayCursor = 0;
  knifeX = 0;
  knifeTargetX = 0;
  chopAnim = 0; // 0 lifted .. 1 touching board
  chopTimer = 0; // drives single chop down/up visual stroke
  autoAccum = 0;
  cutCooldown = 0; // shared normal-pace gate for Auto-Chef and manual cuts
  autoUpgradeTimer = 0.5;
  checkpointTimer = 3.0;
  runId = `run-${Date.now()}`;

  // Precision reticle state
  reticlePhase = 0;
  reticleX = 0;

  // Progression & upgrades
  totalSlices = BigNum.zero();
  score = BigNum.zero();
  yen = BigNum.zero();
  best = BigNum.zero();
  lifetime = BigNum.zero();
  upgrades: UpgradeLevels = { sharpness: 0, rhythm: 0, blades: 0, quality: 0 };
  combo = 0;
  comboTimer = 0;
  bestCombo = 0;
  stage: Stage = STAGES[0];
  cutCount = 0;
  swings = 0;
  hits = 0;
  lives = 3;
  timeLeft = 60;
  elapsed = 0;
  fever = 0; // seconds of active 2x Fever
  feverCharge = 0; // 0..1 gauge
  milestoneIdx = 0;

  // Rolling slices/sec meter
  recentSlices = BigNum.zero();
  spsDisplay = BigNum.zero();
  spsTimer = 0;

  // Juice
  shake = 0;
  shakeX = 0;
  shakeY = 0;
  hitStop = 0;
  flash = 0;
  flashColor = '#ffffff';
  zoom = 1;
  time = 0;

  // Input state
  pointer = {
    x: 0,
    y: 0,
    down: false,
    lastDragChopX: 0,
    lastDragChopY: 0,
    lastManualAt: 0,
  };
  trail: { x: number; y: number; t: number }[] = [];
  keys = new Set<string>();
  spaceHoldAccum = 0;

  // Performance
  partMul = 1;
  frameTimes: number[] = [];
  fps = 60;
  raf = 0;
  lastT = 0;
  running = false;
  bgStageId = -1;

  constructor(canvas: HTMLCanvasElement, settings: Settings, events: EngineEvents) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.settings = settings;
    this.events = events;

    for (let i = 0; i < MAX_PIECES; i++) {
      this.pieces.push({
        active: false, kind: 'maki_salmon', x0: 0, x1: 0, y: 0, offsetX: 0, targetOffsetX: 0,
        hopY: 0, vy: 0, persp: 0.44, seed: 0, r: 40, flying: false, flyT: 0, startX: 0, startY: 0, destX: 0, destY: 0,
      });
    }
    for (let i = 0; i < MAX_TRAY; i++) {
      this.tray.push({ active: false, kind: 'maki_salmon', x: 0, y: 0, r: 16, seed: 0, pop: 1 });
    }
    for (let i = 0; i < MAX_PART; i++) {
      this.parts.push({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1, size: 2, color: '#fff', type: 0, rot: 0, vrot: 0,
      });
    }
    for (let i = 0; i < MAX_MARKS; i++) {
      this.marks.push({ active: false, x: 0, y: 0, h: 30, life: 0, color: '#fff' });
    }
    for (let i = 0; i < MAX_FLASH; i++) {
      this.slashes.push({ active: false, x: 0, yTop: 0, yBot: 0, life: 0, color: '#fff' });
    }
    for (let i = 0; i < MAX_TEXT; i++) {
      this.texts.push({ active: false, x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: '#fff', size: 20, weight: '800' });
    }
    for (let i = 0; i < MAX_RING; i++) {
      this.rings.push({ active: false, x: 0, y: 0, r: 0, maxR: 100, life: 0, color: '#fff', width: 3 });
    }

    this.lifetime = loadLifetime();
    this.best = bestScore(loadRuns(), this.mode);
    if (settings.particles === 'low') this.partMul = 0.45;
    const isMobile = /Mobi|Android/i.test(navigator.userAgent) || navigator.hardwareConcurrency <= 4;
    if (settings.particles === 'auto' && isMobile) this.partMul = 0.65;

    this.bindInput();
    this.resize();
    this.resetRun();
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.unbindInput();
  }

  setSettings(s: Settings) {
    this.settings = s;
    if (s.particles === 'low') this.partMul = 0.45;
    else if (s.particles === 'high') this.partMul = 1.25;
  }

  // ---------------- Lifecycle ----------------
  start() {
    if (this.running) return;
    this.running = true;
    this.lastT = performance.now();
    this.events.onPhase(this.phase);
    this.raf = requestAnimationFrame(this.loop);
  }

  startGame(mode: GameMode) {
    this.mode = mode;
    this.resetRun();
    if (mode === 'precision') {
      // Precision highlights manual timing, though player can still toggle Auto-Chef anytime
      this.settings = { ...this.settings, autoPlay: false };
    }
    this.phase = 'playing';
    this.events.onPhase('playing');
    this.best = bestScore(loadRuns(), mode);
  }

  resetRun() {
    for (const p of this.pieces) p.active = false;
    for (const t of this.tray) t.active = false;
    for (const p of this.parts) p.active = false;
    for (const m of this.marks) m.active = false;
    for (const s of this.slashes) s.active = false;
    for (const t of this.texts) t.active = false;
    for (const r of this.rings) r.active = false;

    this.totalSlices = BigNum.zero();
    this.score = BigNum.zero();
    this.yen = BigNum.zero();
    this.recentSlices = BigNum.zero();
    this.spsDisplay = BigNum.zero();
    this.spsTimer = 0;
    this.upgrades = { sharpness: 0, rhythm: 0, blades: 0, quality: 0 };
    this.combo = 0;
    this.comboTimer = 0;
    this.bestCombo = 0;
    this.cutCount = 0;
    this.swings = 0;
    this.hits = 0;
    this.lives = 3;
    this.timeLeft = 60;
    this.elapsed = 0;
    this.fever = 0;
    this.feverCharge = 0;
    this.milestoneIdx = 0;
    this.rollIndex = 0;
    this.rollsPlated = 0;
    this.trayCursor = 0;
    this.stage = STAGES[0];
    this.bgStageId = -1;
    this.shake = 0;
    this.hitStop = 0;
    this.flash = 0;
    this.zoom = 1;
    this.autoAccum = 0;
    this.cutCooldown = 0;
    this.runId = `run-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    this.spawnNextRoll(true);
    this.knifeX = this.seamX(1);
    this.knifeTargetX = this.knifeX;
  }

  pause() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.events.onPhase('paused');
    audio.play('ui');
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastT = performance.now();
    this.events.onPhase('playing');
    audio.play('ui');
  }

  restart() {
    this.startGame(this.mode);
  }

  openMenu() {
    this.phase = 'menu';
    this.events.onPhase('menu');
  }

  closeMenu() {
    this.phase = 'playing';
    this.lastT = performance.now();
    this.events.onPhase('playing');
  }

  endRun() {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = 'gameover';
    audio.play('gameover');
    saveLifetime(this.lifetime);
    const acc = this.swings > 0 ? this.hits / this.swings : 1;
    const rec: RunRecord = {
      id: this.runId,
      score: this.score.serialize(),
      slices: this.totalSlices.serialize(),
      combo: this.bestCombo,
      rolls: this.rollsPlated,
      mode: this.mode,
      date: new Date().toISOString(),
      stage: this.stage.name,
    };
    const { rank, isBest, prevBest } = saveRun(rec);
    this.best = bestScore(loadRuns(), this.mode);
    this.events.onGameOver({
      score: this.score,
      slices: this.totalSlices,
      combo: this.bestCombo,
      rolls: this.rollsPlated,
      mode: this.mode,
      isBest,
      prevBest,
      rank,
      stage: this.stage,
      accuracy: acc,
      cuts: this.cutCount,
    });
    this.events.onPhase('gameover');
  }

  buyUpgrade(key: UpgradeKey, silent = false): boolean {
    const meta = UPGRADES.find((u) => u.key === key);
    if (!meta) return false;
    const lvl = this.upgrades[key];
    if (meta.maxLevel !== undefined && lvl >= meta.maxLevel) return false;
    const cost = upgradeCost(meta, lvl);
    if (!this.yen.gte(cost)) return false;
    // Subtract cost safely in BigNum space
    const rem = Math.max(0, this.yen.toNumber() - cost.toNumber());
    if (this.yen.e < 15 && isFinite(rem)) {
      this.yen = BigNum.from(rem);
    } else {
      const ratio = cost.e < this.yen.e - 12 ? 0 : (cost.m / this.yen.m) * Math.pow(10, cost.e - this.yen.e);
      this.yen = this.yen.mul(Math.max(0, 1 - ratio));
    }
    this.upgrades[key] = lvl + 1;
    if (!silent) {
      audio.play('upgrade');
      this.spawnText(this.layout.rollCenterX, this.layout.boardY + 26, `${meta.name} Lv.${lvl + 1}!`, this.stage.accent, 22, '900');
    }
    return true;
  }

  private onVisibility = () => {
    if (document.hidden) {
      audio.suspend();
    } else {
      audio.resume();
      this.lastT = performance.now();
    }
  };

  resize = () => {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.layout = computeBoardLayout(this.w, this.h);
    this.bgStageId = -1;
  };

  // ---------------- Roll Geometry Helpers ----------------
  private rollBounds() {
    const L = this.layout;
    const slideOffset = (1 - easeOutCubic(this.roll.slideIn)) * (L.boardW * 0.55);
    const x0 = L.rollCenterX - L.rollLen / 2 + slideOffset;
    const x1 = L.rollCenterX + L.rollLen / 2 + slideOffset;
    return { x0, x1, y: L.rollY, r: L.rollR };
  }

  private seamX(cutNumber: number): number {
    const { x0, x1 } = this.rollBounds();
    const n = this.roll.totalCuts;
    return x0 + ((x1 - x0) * cutNumber) / (n + 1);
  }

  private spawnNextRoll(first = false) {
    // Clear any lingering non-flying cut pieces
    for (const p of this.pieces) {
      if (!p.flying) p.active = false;
    }
    const kind = first ? 'maki_salmon' : this.pickRollKind();
    const totalCuts = cutsRequiredForRoll(this.rollIndex, this.stage.id);
    const isSenbon = !first && this.stage.id >= 3 && this.rollIndex % 4 === 3;
    this.roll = {
      kind,
      totalCuts,
      cutsDone: 0,
      slideIn: first ? 0.25 : 0,
      finishHold: 0,
      plating: false,
      seed: Math.random() * 1000,
      isSenbon,
    };
    if (!first) audio.play('slide');
  }

  private pickRollKind(): SushiKind {
    const qBonus = Math.min(0.12, this.upgrades.quality * 0.015);
    const r = Math.random();
    if (this.rollIndex >= 2) {
      if (r < 0.06 + qBonus * 0.5) return 'golden';
      if (this.mode === 'time' && r < 0.2) return 'clock';
      if (this.fever <= 0 && r < 0.14 + qBonus * 0.4) return 'frenzy';
    }
    const unlocked = NORMAL_KINDS.filter((k) => KIND_INFO[k].minStage <= this.stage.id);
    return unlocked[Math.floor(Math.random() * unlocked.length)];
  }

  // ---------------- Input (Chef Tap / Rock-Chop Drag / Keyboard) ----------------
  private bindInput() {
    const c = this.canvas;
    const unlockOnce = () => {
      audio.unlock();
      if (this.settings.music > 0 && !audio.musicPlaying) audio.startMusic();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private unbindInput() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  private pos(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent) => {
    audio.unlock();
    if (this.settings.music > 0 && !audio.musicPlaying) audio.startMusic();
    const p = this.pos(e);
    this.pointer.down = true;
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.lastDragChopX = p.x;
    this.pointer.lastDragChopY = p.y;
    this.trail.length = 0;
    this.trail.push({ x: p.x, y: p.y, t: this.time });
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (this.phase === 'playing') {
      this.triggerManualChop(p.x);
    }
  };

  private onMove = (e: PointerEvent) => {
    const p = this.pos(e);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    if (this.pointer.down && this.phase === 'playing') {
      this.trail.push({ x: p.x, y: p.y, t: this.time });
      if (this.trail.length > 28) this.trail.shift();
      // Continuous chef rock-chopping while dragging across or down the board
      const dist = Math.hypot(p.x - this.pointer.lastDragChopX, p.y - this.pointer.lastDragChopY);
      const now = performance.now();
      if (dist >= 30 && now - this.pointer.lastManualAt >= 55) {
        this.pointer.lastDragChopX = p.x;
        this.pointer.lastDragChopY = p.y;
        this.triggerManualChop(p.x);
      }
    }
  };

  private onUp = () => {
    this.pointer.down = false;
  };

  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === 'escape' || k === 'p') {
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
      return;
    }
    if (this.phase === 'playing') {
      if (k === '1') this.buyUpgrade('sharpness');
      if (k === '2') this.buyUpgrade('rhythm');
      if (k === '3') this.buyUpgrade('blades');
      if (k === '4') this.buyUpgrade('quality');
    }
    if (this.keys.has(k)) return;
    this.keys.add(k);
    if (this.phase === 'playing') {
      if (this.mode === 'precision' && (k === 'a' || k === 'arrowleft' || k === 'd' || k === 'arrowright')) {
        const dir = k === 'a' || k === 'arrowleft' ? -18 : 18;
        this.reticleX += dir;
        this.reticlePhase = Math.asin(clamp((this.reticleX - this.seamX(this.roll.cutsDone + 1)) / 66, -1, 1));
      } else if ([' ', 'enter', 'w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.triggerManualChop();
        this.spaceHoldAccum = 0;
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  private triggerManualChop(pointerX?: number) {
    // Manual input follows the same normal slicing beat as Auto-Chef; extra taps never speed it up.
    if (this.cutCooldown > 0) return;
    this.pointer.lastManualAt = performance.now();
    if (this.roll.plating || this.roll.cutsDone >= this.roll.totalCuts) return;
    if (this.roll.slideIn < 0.55) {
      this.roll.slideIn = Math.min(1, this.roll.slideIn + 0.35);
    }
    this.swings++;

    if (this.mode === 'precision') {
      const targetSeam = this.seamX(this.roll.cutsDone + 1);
      const reticleErr = Math.abs(this.reticleX - targetSeam);
      const pointerErr = pointerX !== undefined ? Math.abs(pointerX - targetSeam) : Infinity;
      const aimX = pointerErr < reticleErr && pointerX !== undefined ? pointerX : this.reticleX;
      const err = Math.min(reticleErr, pointerErr);
      if (err <= 20) {
        this.performChefCut(true, 3); // PERFECT CUT x3!
        audio.play('crit');
        this.spawnText(targetSeam, this.layout.rollY - this.layout.rollR - 36, 'PERFECT ×3!', '#ffe066', 24, '900');
      } else if (err <= 48) {
        this.performChefCut(true, 1.25);
      } else {
        // A judged miss also uses one normal-pace action, so it cannot be spammed.
        this.cutCooldown = NORMAL_CUT_INTERVAL;
        // Sloppy off-seam chop
        this.combo = 0;
        this.comboTimer = 0;
        this.lives--;
        audio.play('miss');
        this.shake = Math.max(this.shake, 7);
        this.spawnText(aimX, this.layout.rollY - this.layout.rollR - 26, 'OFF SEAM!', '#ff6b6b', 22, '900');
        if (this.lives <= 0) this.endRun();
      }
      return;
    }

    this.performChefCut(true, 1.15);
  }

  // ---------------- Main Game Loop ----------------
  private loop = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    let dt = (now - this.lastT) / 1000;
    this.lastT = now;
    if (dt > 0.1) dt = 0.1;

    this.frameTimes.push(dt);
    if (this.frameTimes.length > 60) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      this.fps = 1 / Math.max(1e-4, avg);
      if (this.settings.particles === 'auto') {
        if (avg > 0.024 && this.partMul > 0.35) this.partMul *= 0.82;
        else if (avg < 0.0175 && this.partMul < 1) this.partMul = Math.min(1, this.partMul * 1.05);
      }
      this.frameTimes.length = 0;
    }

    this.time += dt;
    this.update(dt);
    this.render();
  };

  effectiveAutoRate(): number {
    // Fixed normal chef pace at every rank. Stages, Fever, combos, and upgrades
    // increase slice value and effects, but never increase cuts per second.
    return NORMAL_CUT_RATE;
  }

  private update(dt: number) {
    let sim = dt;
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      sim = dt * 0.12;
    }
    this.cutCooldown = Math.max(0, this.cutCooldown - dt);

    const activeChef = this.phase === 'playing' || this.phase === 'menu';

    if (activeChef) {
      if (this.phase === 'playing') {
        this.elapsed += sim;
        // Rolling slices/sec calculation
        this.spsTimer += dt;
        if (this.spsTimer >= 0.5) {
          this.spsDisplay = this.recentSlices.mul(1 / this.spsTimer);
          this.recentSlices = BigNum.zero();
          this.spsTimer = 0;
        }
        // Holding Space follows the same normal slicing beat—never a rapid-fire chop.
        if (this.keys.has(' ')) {
          this.spaceHoldAccum += dt;
          if (this.spaceHoldAccum >= NORMAL_CUT_INTERVAL) {
            this.spaceHoldAccum = 0;
            this.triggerManualChop();
          }
        }
        // Optional Auto-Upgrade
        if (this.settings.autoUpgrade && this.mode === 'endless') {
          this.autoUpgradeTimer -= dt;
          if (this.autoUpgradeTimer <= 0) {
            this.autoUpgradeTimer = 0.55;
            this.runAutoUpgrade();
          }
        }
        // Periodic localStorage checkpoint so best score & lifetime slices persist seamlessly
        this.checkpointTimer -= dt;
        if (this.checkpointTimer <= 0) {
          this.checkpointTimer = 4.0;
          if (!this.score.isZero()) {
            saveLifetime(this.lifetime);
            checkpointRun({
              id: this.runId,
              score: this.score.serialize(),
              slices: this.totalSlices.serialize(),
              combo: this.bestCombo,
              rolls: this.rollsPlated,
              mode: this.mode,
              date: new Date().toISOString(),
              stage: this.stage.name,
            });
            this.best = bestScore(loadRuns(), this.mode);
          }
        }
        // Time Rush countdown
        if (this.mode === 'time') {
          this.timeLeft -= sim;
          if (this.timeLeft <= 3.05 && this.timeLeft > 0 && Math.floor(this.timeLeft + sim) !== Math.floor(this.timeLeft)) {
            audio.play('tick');
          }
          if (this.timeLeft <= 0) {
            this.timeLeft = 0;
            this.endRun();
          }
        }
      }

      if (this.fever > 0) this.fever = Math.max(0, this.fever - sim);
      this.updateCombo(sim);
      this.updateRollAndAutoChef(sim);
    }

    this.updatePiecesAndParticles(sim);

    // Juice decay
    this.shake *= Math.pow(0.0008, dt);
    if (this.shake < 0.15) this.shake = 0;
    const s = this.settings.shake ? this.shake : 0;
    this.shakeX = (Math.random() * 2 - 1) * s;
    this.shakeY = (Math.random() * 2 - 1) * s;
    this.flash *= Math.pow(0.008, dt);
    this.zoom += (1 - this.zoom) * Math.min(1, dt * 7);
    while (this.trail.length && this.time - this.trail[0].t > 0.18) this.trail.shift();
  }

  private runAutoUpgrade() {
    // Pick the cheapest currently affordable upgrade
    let bestKey: UpgradeKey | null = null;
    let lowestCost: BigNum | null = null;
    for (const u of UPGRADES) {
      const lvl = this.upgrades[u.key];
      if (u.maxLevel !== undefined && lvl >= u.maxLevel) continue;
      const cost = upgradeCost(u, lvl);
      if (this.yen.gte(cost) && (!lowestCost || cost.cmp(lowestCost) < 0)) {
        lowestCost = cost;
        bestKey = u.key;
      }
    }
    if (bestKey) this.buyUpgrade(bestKey, true);
  }

  private updateRollAndAutoChef(dt: number) {
    const r = this.roll;

    // 1. Slide-in animation onto the hinoki board at a constant presentation speed
    if (r.slideIn < 1) {
      r.slideIn = Math.min(1, r.slideIn + dt * 4.2);
    }

    // Precision sweeping reticle also keeps one fixed speed at every chef rank
    if (this.mode === 'precision' && r.cutsDone < r.totalCuts) {
      const targetSeam = this.seamX(r.cutsDone + 1);
      this.reticlePhase += dt * 3.1;
      this.reticleX = targetSeam + Math.sin(this.reticlePhase) * 66;
    }

    // 2. Smoothly position the Chef Knife over the upcoming cut seam
    const nextCutIndex = Math.min(r.totalCuts, r.cutsDone + 1);
    this.knifeTargetX = this.mode === 'precision' && !this.settings.autoPlay ? this.reticleX : this.seamX(nextCutIndex);
    this.knifeX += (this.knifeTargetX - this.knifeX) * Math.min(1, dt * 24);

    // Chop stroke animation uses the same measured, normal chef motion at all ranks
    if (this.chopTimer > 0) {
      this.chopTimer = Math.max(0, this.chopTimer - dt * 5.2);
      // Fast downstroke in first half, smooth lift in second half
      this.chopAnim = this.chopTimer > 0.55 ? (1 - this.chopTimer) / 0.45 : this.chopTimer / 0.55;
    } else {
      // Gentle breathing bob of chef's ready hand
      this.chopAnim = 0.06 + Math.sin(this.time * 5) * 0.04;
    }

    // 3. Roll completion -> brief admire beat -> plate onto Sushi Geta!
    if (r.cutsDone >= r.totalCuts) {
      r.finishHold -= dt;
      if (r.finishHold <= 0) {
        this.plateCurrentRoll();
      }
      return;
    }

    // 4. Auto-Chef chopping (always active on menu background, and active in gameplay when autoPlay is ON)
    // One fixed normal interval is used in the menu and at every progression stage.
    const shouldAuto = this.phase === 'menu' || this.settings.autoPlay;
    if (shouldAuto && r.slideIn >= 0.88 && this.cutCooldown <= 0 && r.cutsDone < r.totalCuts) {
      this.autoAccum = 0;
      this.performChefCut(false, 1);
    } else if (!shouldAuto) {
      this.autoAccum = 0;
    }
  }

  /**
   * Executes one chef chop action with the single chef knife on the current seam.
   */
  private performChefCut(manual: boolean, bonusMult: number) {
    const r = this.roll;
    if (r.cutsDone >= r.totalCuts) return;

    // Every actual knife action starts the shared normal-pace cooldown.
    this.cutCooldown = NORMAL_CUT_INTERVAL;
    this.autoAccum = 0;

    const seamIdx = r.cutsDone + 1;
    const cutX = this.seamX(seamIdx);
    const prevX = seamIdx === 1 ? this.rollBounds().x0 : this.seamX(seamIdx - 1);
    r.cutsDone++;

    // Spawn the severed sushi slice on the left side of the board!
    this.spawnSeveredSlice(prevX, cutX, seamIdx - 1, r.totalCuts);

    // If this was the final cut, also detach the rightmost end-cap piece!
    if (r.cutsDone === r.totalCuts) {
      this.spawnSeveredSlice(cutX, this.rollBounds().x1, seamIdx, r.totalCuts);
      r.finishHold = 0.24; // same calm pause before plating at every stage
    }

    // Visual slash gleam + wet cut score on hinoki board
    this.spawnSlash(cutX, this.stage.knife.trail);
    this.spawnBoardMark(cutX);

    // Logical BigNum slices calculation (only count toward player stats in 'playing' phase)
    let totalGainedThisChop = BigNum.zero();
    if (this.phase === 'playing') {
      totalGainedThisChop = slicesPerCut(this.totalSlices, this.upgrades)
        .mul(r.kind === 'golden' ? 5 : 1)
        .mul(this.fever > 0 ? 2 : 1)
        .mul(bonusMult);
    }

    // Trigger knife chop stroke animation
    this.knifeX = cutX;
    this.chopTimer = 1;
    this.chopAnim = 1;

    const info = KIND_INFO[r.kind];
    const progressRatio = r.cutsDone / Math.max(1, r.totalCuts);
    audio.play('chop', progressRatio);
    if (Math.random() < 0.55) audio.play(info.sound, 0.7);

    // 3D rice & ingredient particles bouncing onto the cutting board
    const pm = this.partMul;
    const pCount = Math.round((5 + Math.min(8, this.stage.id * 2)) * pm);
    this.emitBoardParticles(cutX, this.layout.rollY, pCount, info.colors, r.kind === 'golden');

    if (this.phase !== 'playing') return;

    // Update stats, combos, Fever, milestones
    this.cutCount += 1;
    if (manual) this.hits++;
    this.combo += 1;
    this.comboTimer = COMBO_WINDOW;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;

    if (this.fever <= 0) {
      const rhythmBonus = 1 + this.upgrades.rhythm * 0.1;
      this.feverCharge = Math.min(1, this.feverCharge + (manual ? 0.065 : 0.018) * rhythmBonus);
      if (this.feverCharge >= 1) this.activateFever();
    }

    const mult = comboMultiplier(this.combo, this.stage.id) * (r.kind === 'golden' ? 2 : 1);
    const scoreGain = totalGainedThisChop.mul(mult);
    this.totalSlices = this.totalSlices.add(totalGainedThisChop);
    this.lifetime = this.lifetime.add(totalGainedThisChop);
    this.recentSlices = this.recentSlices.add(totalGainedThisChop);
    this.score = this.score.add(scoreGain);
    this.yen = this.yen.add(scoreGain);

    // Floating +Slices number above the knife cut
    const lg = Math.max(0, totalGainedThisChop.log10());
    const txtCol = r.kind === 'golden' ? '#ffe066' : manual ? '#ffffff' : this.stage.accent;
    this.spawnText(
      cutX + (Math.random() - 0.5) * 18,
      this.layout.rollY - this.layout.rollR - 14,
      `+${formatBig(totalGainedThisChop)}`,
      txtCol,
      Math.min(30, 17 + lg * 2.2)
    );

    this.shake = Math.min(12, this.shake + 1.4 + Math.min(4, lg * 0.6));
    if (this.combo > 0 && this.combo % 12 === 0) audio.play('combo', this.combo / 6);
    this.checkMilestones();
  }

  private activateFever() {
    this.feverCharge = 0;
    this.fever = 7.5;
    audio.play('golden');
    this.flash = 0.28;
    this.flashColor = '#ff5ec4';
    this.spawnRing(this.layout.rollCenterX, this.layout.rollY, this.layout.boardW * 0.55, '#ff5ec4', 5);
    this.spawnText(this.layout.rollCenterX, this.layout.boardY + 28, '🔥 ITAMAE FEVER ×2!', '#ff7ad9', 28, '900');
  }

  private spawnSeveredSlice(x0: number, x1: number, pieceIndex: number, totalCuts: number) {
    const p = this.pieces.find((o) => !o.active);
    if (!p) return;
    const L = this.layout;
    // Fan cut slices neatly leftward along the hinoki board so gaps open cleanly!
    const gap = Math.max(2.5, Math.min(11, 68 / (totalCuts + 1)));
    const revIdx = totalCuts + 1 - pieceIndex;
    p.active = true;
    p.flying = false;
    p.flyT = 0;
    p.kind = this.roll.kind;
    p.x0 = x0;
    p.x1 = x1;
    p.y = L.rollY;
    p.r = L.rollR;
    p.offsetX = -2;
    p.targetOffsetX = -revIdx * gap;
    p.hopY = 0;
    p.vy = -85 - Math.random() * 35;
    p.persp = 0.44;
    p.seed = this.roll.seed + pieceIndex * 11.7;
  }

  private plateCurrentRoll() {
    const r = this.roll;
    const L = this.layout;
    audio.play('plate');

    // Launch cut pieces in a graceful arc up onto the lacquered Sushi Geta serving platter!
    let slot = 0;
    for (const p of this.pieces) {
      if (!p.active || p.flying) continue;
      p.flying = true;
      p.flyT = 0;
      p.startX = (p.x0 + p.x1) / 2 + p.offsetX;
      p.startY = p.y + p.hopY;
      const trayMargin = 34;
      const usableW = Math.max(40, L.trayW - trayMargin * 2);
      p.destX = L.trayX + trayMargin + ((this.trayCursor + slot) % MAX_TRAY) * (usableW / (MAX_TRAY - 1));
      p.destY = L.trayY + L.trayH * 0.52;
      slot++;
    }

    // Sweep board particles faster on roll clear
    for (const pt of this.parts) {
      if (pt.active) pt.life = Math.min(pt.life, 0.2);
    }

    if (this.phase === 'playing') {
      this.rollsPlated++;
      if (r.kind === 'clock' && this.mode === 'time') {
        this.timeLeft += 5;
        this.spawnText(L.rollCenterX, L.trayY, '+5.0s RUSH BONUS!', '#8fd3ff', 26, '900');
      }
      if (r.kind === 'frenzy') {
        this.activateFever();
      }
      // Roll completion slice & Yen bonus (Roll #0: +5 bonus -> hits 10 slices milestone right away!)
      const qualityMult = 1 + this.upgrades.quality * 0.25;
      const baseBonus = this.rollIndex === 0
        ? BigNum.from(5)
        : slicesPerCut(this.totalSlices, this.upgrades).mul(Math.max(2, Math.round(r.totalCuts * 0.45 * qualityMult)));
      const bonus = baseBonus.mul(r.kind === 'golden' ? 4 : 1);
      const mult = comboMultiplier(this.combo, this.stage.id);
      this.totalSlices = this.totalSlices.add(bonus);
      this.lifetime = this.lifetime.add(bonus);
      this.recentSlices = this.recentSlices.add(bonus);
      this.score = this.score.add(bonus.mul(mult));
      this.yen = this.yen.add(bonus.mul(mult));
      this.spawnText(L.rollCenterX, L.trayY + L.trayH * 0.3, `一丁! +${formatBig(bonus)}`, '#ffe066', 22, '900');
      this.checkMilestones();
    }

    this.rollIndex++;
    this.spawnNextRoll(false);
  }

  private addTrayPiece(kind: SushiKind, x: number, y: number, seed: number) {
    const idx = this.trayCursor % MAX_TRAY;
    this.trayCursor++;
    const t = this.tray[idx];
    t.active = true;
    t.kind = kind;
    t.x = x;
    t.y = y;
    t.r = Math.min(18, this.layout.trayH * 0.3);
    t.seed = seed;
    t.pop = 1.35;
  }

  private checkMilestones() {
    let fired = false;
    while (this.milestoneIdx < MILESTONES.length && this.totalSlices.cmp(MILESTONES[this.milestoneIdx]) >= 0) {
      const v = MILESTONES[this.milestoneIdx];
      this.milestoneIdx++;
      const newStage = stageFor(this.totalSlices);
      const stageUp = newStage.id !== this.stage.id;
      this.stage = newStage;
      if (!fired) {
        fired = true;
        audio.play('milestone');
        this.flash = 0.38;
        this.flashColor = this.stage.accent;
        this.zoom = 1.045;
        this.hitStop = 0.07;
        this.shake = Math.min(18, this.shake + 8);
        const cx = this.layout.rollCenterX;
        const cy = this.layout.rollY;
        this.spawnRing(cx, cy, Math.max(this.w, this.h) * 0.7, this.stage.accent, 5);
        this.emitBoardParticles(cx, cy, Math.round(36 * this.partMul), ['#ffffff', this.stage.accent, '#ffe066'], true);
        this.events.onMilestone({
          value: formatBig(BigNum.from(v)),
          stage: this.stage,
          unlock: stageUp ? this.stage.unlock : undefined,
        });
      }
    }
  }

  private updateCombo(dt: number) {
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
  }

  // ---------------- Cut Pieces, 3D Board Particles & FX ----------------
  private emitBoardParticles(x: number, y: number, count: number, colors: string[], sparks: boolean) {
    for (let i = 0; i < count; i++) {
      const p = this.parts.find((o) => !o.active) ?? this.parts[Math.floor(Math.random() * MAX_PART)];
      const a = Math.random() * Math.PI * 2;
      const planar = 35 + Math.random() * 120;
      const col = colors[i % colors.length];
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 10;
      p.y = y + (Math.random() - 0.5) * this.layout.rollR * 1.1;
      p.z = 8 + Math.random() * 26;
      p.vx = Math.cos(a) * planar;
      p.vy = Math.sin(a) * planar * 0.48;
      p.vz = 90 + Math.random() * 190;
      p.maxLife = 0.85 + Math.random() * 0.75;
      p.life = p.maxLife;
      p.color = col;
      p.type = sparks && i % 3 === 0 ? 2 : col === '#ffffff' ? 0 : 1;
      p.size = p.type === 0 ? 2.6 : 2.2 + Math.random() * 2.6;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 10;
    }
  }

  private spawnSlash(x: number, color: string) {
    const s = this.slashes.find((o) => !o.active) ?? this.slashes[0];
    s.active = true;
    s.x = x;
    s.yTop = this.layout.rollY - this.layout.rollR * 1.45;
    s.yBot = this.layout.rollY + this.layout.rollR * 1.05;
    s.life = 1;
    s.color = color;
  }

  private spawnBoardMark(x: number) {
    const m = this.marks.find((o) => !o.active) ?? this.marks[0];
    m.active = true;
    m.x = x;
    m.y = this.layout.rollY + this.layout.rollR * 0.55;
    m.h = this.layout.rollR * 0.9;
    m.life = 1;
    m.color = 'rgba(95, 52, 16, 0.36)';
  }

  private spawnText(x: number, y: number, text: string, color: string, size: number, weight = '800') {
    const t = this.texts.find((o) => !o.active) ?? this.texts[0];
    t.active = true;
    t.x = x;
    t.y = y;
    t.vy = -58;
    t.life = t.maxLife = 0.95;
    t.text = text;
    t.color = color;
    t.size = size;
    t.weight = weight;
  }

  private spawnRing(x: number, y: number, maxR: number, color: string, width: number) {
    const r = this.rings.find((o) => !o.active);
    if (!r) return;
    r.active = true;
    r.x = x;
    r.y = y;
    r.r = 12;
    r.maxR = maxR;
    r.life = 1;
    r.color = color;
    r.width = width;
  }

  private updatePiecesAndParticles(dt: number) {
    // Severed sushi pieces settling on the board or flying up to the serving platter
    for (const p of this.pieces) {
      if (!p.active) continue;
      if (p.flying) {
        p.flyT += dt * 3.2;
        if (p.flyT >= 1) {
          p.active = false;
          this.addTrayPiece(p.kind, p.destX, p.destY, p.seed);
        }
        continue;
      }
      p.offsetX += (p.targetOffsetX - p.offsetX) * Math.min(1, dt * 14);
      p.persp += (0.56 - p.persp) * Math.min(1, dt * 8);
      if (p.hopY < 0 || p.vy < 0) {
        p.vy += 580 * dt;
        p.hopY += p.vy * dt;
        if (p.hopY >= 0) {
          p.hopY = 0;
          p.vy = 0;
        }
      }
    }

    for (const t of this.tray) {
      if (t.active && t.pop > 1) {
        t.pop = Math.max(1, t.pop - dt * 3);
      }
    }

    // 3D cutting-board particles: bounce on z = 0 (hinoki surface) and settle!
    for (const p of this.parts) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vz -= 680 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = Math.abs(p.vz) > 45 ? -p.vz * 0.36 : 0;
        p.vx *= 0.65;
        p.vy *= 0.65;
        p.vrot *= 0.5;
      }
      p.rot += p.vrot * dt;
    }

    for (const m of this.marks) {
      if (!m.active) continue;
      m.life -= dt * 0.45;
      if (m.life <= 0) m.active = false;
    }

    for (const s of this.slashes) {
      if (!s.active) continue;
      s.life -= dt * 6.5;
      if (s.life <= 0) s.active = false;
    }

    for (const t of this.texts) {
      if (!t.active) continue;
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 1 - 2.4 * dt;
      if (t.life <= 0) t.active = false;
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt * 1.9;
      r.r = r.maxR * (1 - r.life * r.life);
      if (r.life <= 0) r.active = false;
    }
  }

  // ---------------- Rendering ----------------
  private render() {
    const ctx = this.ctx;
    const { w, h, dpr } = this;
    if (this.bgStageId !== this.stage.id) {
      renderBackground(this.bg, w, h, dpr, this.stage);
      this.bgStageId = this.stage.id;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(w / 2 + this.shakeX, h / 2 + this.shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-w / 2, -h / 2);

    // 1. Static Omakase Counter & Hinoki Cutting Board
    ctx.drawImage(this.bg, 0, 0, w, h);

    // 2. Plated sushi pieces resting on the top Sushi Geta tray
    for (const t of this.tray) {
      if (!t.active) continue;
      const rad = t.r * t.pop;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(t.x + 2, t.y + 5, rad * 0.95, rad * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      drawCrossSection(ctx, t.kind, t.x, t.y, rad * 0.95, rad * 0.78, t.seed, this.time);
    }

    // 3. Wet knife cut marks scored on the hinoki board
    for (const m of this.marks) {
      if (!m.active) continue;
      ctx.globalAlpha = m.life;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y - m.h * 0.5);
      ctx.lineTo(m.x, m.y + m.h * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 4. Shockwave rings
    for (const r of this.rings) {
      if (!r.active) continue;
      ctx.globalAlpha = r.life * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * r.life + 1;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 5. Draw uncut right portion of the sushi roll first, then severed pieces right-to-left
    //    so each piece's left cross-section overlaps cleanly in proper 2.5D painter's order!
    const rb = this.rollBounds();
    if (this.roll.cutsDone < this.roll.totalCuts) {
      const uncutLeft = this.roll.cutsDone === 0 ? rb.x0 : this.seamX(this.roll.cutsDone);
      const guides: CutGuide[] = [];
      for (let i = this.roll.cutsDone + 1; i <= this.roll.totalCuts; i++) {
        guides.push({
          x: this.seamX(i),
          sweet: this.mode === 'precision' && i === this.roll.cutsDone + 1,
        });
      }
      drawRollSegment(ctx, this.roll.kind, uncutLeft, rb.x1, rb.y, rb.r, this.roll.seed + this.roll.cutsDone * 7.3, this.time, 0.44, guides);
    }

    // Draw severed pieces on board from rightmost to leftmost (painter's order for left-facing cross-sections)
    const boardPieces = this.pieces.filter((p) => p.active && !p.flying).sort((a, b) => b.x0 - a.x0);
    for (const p of boardPieces) {
      drawRollSegment(ctx, p.kind, p.x0 + p.offsetX, p.x1 + p.offsetX, p.y + p.hopY, p.r, p.seed, this.time, p.persp);
    }

    // Draw flying pieces arcing up to the serving tray
    for (const p of this.pieces) {
      if (!p.active || !p.flying) continue;
      const t = easeOutCubic(Math.min(1, p.flyT));
      const fx = p.startX + (p.destX - p.startX) * t;
      const fy = p.startY + (p.destY - p.startY) * t - Math.sin(t * Math.PI) * 75;
      const fr = p.r * (1 - 0.55 * t);
      drawCrossSection(ctx, p.kind, fx, fy, fr * 0.85, fr * 0.72, p.seed, this.time);
    }

    // 6. Precision Mode reticle indicator
    if (this.phase === 'playing' && this.mode === 'precision' && this.roll.cutsDone < this.roll.totalCuts) {
      const seam = this.seamX(this.roll.cutsDone + 1);
      const ok = Math.abs(this.reticleX - seam) <= 20;
      ctx.save();
      ctx.strokeStyle = ok ? '#ffe066' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = ok ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(this.reticleX, rb.y - rb.r - 22);
      ctx.lineTo(this.reticleX, rb.y + rb.r + 12);
      ctx.stroke();
      ctx.restore();
    }

    // 7. 3D Board Particles (rice grains & ingredient flecks with board shadows!)
    this.drawBoardParticles(ctx);

    // 8. Vertical Blade Slash Flashes
    for (const s of this.slashes) {
      if (!s.active) continue;
      ctx.save();
      ctx.globalAlpha = s.life;
      const sg = ctx.createLinearGradient(s.x, s.yTop, s.x, s.yBot);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.45, '#ffffff');
      sg.addColorStop(0.8, s.color);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = sg;
      ctx.lineWidth = 4 * s.life + 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x + 4, s.yTop);
      ctx.lineTo(s.x - 2, s.yBot);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Single Authentic Chef Knife above the sushi roll!
    this.drawChefKnives(ctx);

    // 10. Subtle manual drag ribbon
    this.drawDragRibbon(ctx);

    // 11. Floating slice numbers & callouts (hidden when Hide GUI is active)
    if (!this.settings.hideGui) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        if (!t.active) continue;
        const a = Math.min(1, t.life * 2.2);
        ctx.globalAlpha = a;
        ctx.font = `${t.weight} ${Math.round(t.size)}px "Noto Sans JP", "Segoe UI", system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.62)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Screen flash on Fever / Milestones / Senbon-Giri
    if (this.flash > 0.01) {
      ctx.globalAlpha = Math.min(0.45, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  private drawChefKnives(ctx: CanvasRenderingContext2D) {
    const L = this.layout;
    const skin = this.stage.knife;
    const knifeScale = clamp(L.rollR / 43, 0.72, 1.12);
    const liftedY = L.rollY - L.rollR * 1.18;
    const boardTouchY = L.rollY + L.rollR * 0.88;
    const primaryY = liftedY + (boardTouchY - liftedY) * this.chopAnim;

    // Always render strictly 1 Chef's Wa-Bocho Knife
    drawChefKnife(ctx, skin, this.knifeX, primaryY, this.chopAnim, knifeScale, 1, 0);
  }

  private drawBoardParticles(ctx: CanvasRenderingContext2D) {
    for (const p of this.parts) {
      if (!p.active) continue;
      const a = Math.min(1, (p.life / p.maxLife) * 1.6);
      const drawY = p.y - p.z;
      // Tiny shadow on the hinoki wood
      if (p.z > 1) {
        ctx.globalAlpha = a * 0.22;
        ctx.fillStyle = '#2b1606';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 1, p.size * 1.1, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.type === 0) {
        ctx.save();
        ctx.translate(p.x, drawY);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.45, p.size * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 1) {
        ctx.save();
        ctx.translate(p.x, drawY);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.78);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, drawY, p.size * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawDragRibbon(ctx: CanvasRenderingContext2D) {
    const tr = this.trail;
    if (tr.length < 2) return;
    const skin = this.stage.knife;
    ctx.lineCap = 'round';
    for (let i = 1; i < tr.length; i++) {
      const age = (this.time - tr[i].t) / 0.18;
      const a = Math.max(0, 1 - age);
      ctx.globalAlpha = a * 0.55;
      ctx.strokeStyle = skin.trail;
      ctx.lineWidth = 5 * a * (i / tr.length) + 1;
      ctx.beginPath();
      ctx.moveTo(tr[i - 1].x, tr[i - 1].y);
      ctx.lineTo(tr[i].x, tr[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- HUD Snapshot ----------------
  snapshot(): HudSnapshot {
    const nm = nextMilestone(this.totalSlices);
    const pm = prevMilestone(this.totalSlices);
    const span = nm.toNumber() - pm.toNumber();
    const progress = span > 0 && isFinite(span)
      ? clamp((this.totalSlices.toNumber() - pm.toNumber()) / span, 0, 1)
      : Math.max(0, this.totalSlices.log10() % 1);
    const rInfo = KIND_INFO[this.roll.kind];

    const upgrades: UpgradeView[] = UPGRADES.map((u) => {
      const level = this.upgrades[u.key];
      const maxed = u.maxLevel !== undefined && level >= u.maxLevel;
      const cost = upgradeCost(u, level);
      return {
        key: u.key,
        name: u.name,
        jp: u.jp,
        icon: u.icon,
        level,
        maxed,
        cost: maxed ? 'MAX' : formatBig(cost),
        canAfford: !maxed && this.yen.gte(cost),
        desc: u.desc(level),
      };
    });

    return {
      slices: formatBig(this.totalSlices),
      slicesPerSec: formatBig(this.spsDisplay),
      score: formatBig(this.score),
      yen: formatBig(this.yen),
      best: formatBig(this.best),
      combo: this.combo,
      mult: comboMultiplier(this.combo, this.stage.id) * (this.fever > 0 ? 2 : 1),
      rollsPlated: this.rollsPlated,
      rollName: rInfo.name,
      rollJp: rInfo.jp,
      rollCutsDone: this.roll.cutsDone,
      rollTotalCuts: this.roll.totalCuts,
      stageName: this.stage.name,
      stageJp: this.stage.jp,
      stageId: this.stage.id,
      accent: this.stage.accent,
      progress,
      nextMilestone: formatBig(nm),
      power: formatBig(slicesPerCut(this.totalSlices, this.upgrades)),
      knife: this.stage.knife.name,
      lives: this.lives,
      time: this.timeLeft,
      accuracy: this.swings ? this.hits / this.swings : 1,
      mode: this.mode,
      fever: this.fever,
      feverCharge: this.feverCharge,
      autoPlay: this.settings.autoPlay,
      autoUpgrade: this.settings.autoUpgrade,
      upgrades,
      fps: this.fps,
    };
  }
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

function easeOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}
