import { BigNum } from './bignum';

export type GameMode = 'endless' | 'time' | 'precision' | 'zen';

export const MODE_INFO: Record<GameMode, { name: string; jp: string; desc: string; icon: string }> = {
  endless: {
    name: 'Endless Chef',
    jp: '無限板前',
    desc: 'Auto-Chef slices rolls nonstop on the hinoki board. Tap, drag, or upgrade to reach 1M+ slices!',
    icon: '🔪',
  },
  time: {
    name: 'Time Rush',
    jp: '時間勝負',
    desc: '60-second omakase rush! Chop alongside Auto-Chef and plate Rush Rolls (+5s) for max slices.',
    icon: '⏱',
  },
  precision: {
    name: 'Precision Cut',
    jp: '精密包丁',
    desc: 'Manual mastery: strike the golden sweet-spot for ×3 Perfect Cuts and avoid green wasabi knots.',
    icon: '◎',
  },
  zen: {
    name: 'Zen Counter',
    jp: '禅のまな板',
    desc: 'Pure tranquil ASMR sushi preparation. No timers, no pressure — rhythmic hinoki wood chopping.',
    icon: '☯',
  },
};

export interface KnifeSkin {
  blade: string;
  bladeHi: string;
  handle: string;
  ferrule: string;
  glow: string;
  trail: string;
  name: string;
  damascus?: boolean;
}

/** The chef always slices at one calm, normal pace. Progression increases slice value—not cutting speed. */
export const NORMAL_CUT_RATE = 2;
export const NORMAL_CUT_INTERVAL = 1 / NORMAL_CUT_RATE;

export interface Stage {
  id: number;
  name: string;
  jp: string;
  min: number;
  knife: KnifeSkin;
  accent: string;
  bg: [string, string];
  baseAutoRate: number; // kept equal to NORMAL_CUT_RATE at every stage
  unlock: string;
}

export const STAGES: Stage[] = [
  {
    id: 0,
    name: 'Beginner',
    jp: '見習い前',
    min: 0,
    knife: {
      name: 'Hocho Steel',
      blade: '#cfd6de',
      bladeHi: '#ffffff',
      handle: '#c8a272',
      ferrule: '#231f20',
      glow: 'rgba(255,255,255,0.35)',
      trail: '#ffffff',
    },
    accent: '#f5efe2',
    bg: ['#131824', '#070a10'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Steady 5-cut chef push-slicing',
  },
  {
    id: 1,
    name: 'Apprentice',
    jp: '見習い',
    min: 50,
    knife: {
      name: 'Santoku',
      blade: '#dce3ec',
      bladeHi: '#ffffff',
      handle: '#5b3924',
      ferrule: '#1b1b1e',
      glow: 'rgba(255,214,120,0.55)',
      trail: '#ffd978',
    },
    accent: '#ffd978',
    bg: ['#171c2c', '#080b13'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Steady rock-chopping & roll combos',
  },
  {
    id: 2,
    name: 'Skilled Chef',
    jp: '熟練板前',
    min: 500,
    knife: {
      name: 'Yanagiba',
      blade: '#e4ecf5',
      bladeHi: '#ffffff',
      handle: '#8b5a34',
      ferrule: '#d4af37',
      glow: 'rgba(120,205,255,0.65)',
      trail: '#8fd3ff',
    },
    accent: '#8fd3ff',
    bg: ['#121d30', '#060a13'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Usuzukuri paper-thin single-blade mastery',
  },
  {
    id: 3,
    name: 'Master Chef',
    jp: '達人',
    min: 5000,
    knife: {
      name: 'Damascus Gyuto',
      blade: '#bfcddd',
      bladeHi: '#f4f8ff',
      handle: '#2d1c42',
      ferrule: '#c9a6ff',
      glow: 'rgba(195,130,255,0.75)',
      trail: '#c58bff',
      damascus: true,
    },
    accent: '#c58bff',
    bg: ['#191332', '#070510'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Damascus single-blade precision & bonus slice yield',
  },
  {
    id: 4,
    name: 'Sushi Legend',
    jp: '伝説の職人',
    min: 50000,
    knife: {
      name: 'Crimson Yanagi',
      blade: '#f7d4d4',
      bladeHi: '#ffffff',
      handle: '#4c1014',
      ferrule: '#ff6b6b',
      glow: 'rgba(255,95,95,0.85)',
      trail: '#ff6b6b',
      damascus: true,
    },
    accent: '#ff6b6b',
    bg: ['#291117', '#0c0508'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Masterful julienne cuts at a calm chef pace',
  },
  {
    id: 5,
    name: 'Sushi God',
    jp: '寿司神',
    min: 100000,
    knife: {
      name: 'Celestial Hocho',
      blade: '#fff4c8',
      bladeHi: '#ffffff',
      handle: '#f5efe0',
      ferrule: '#ffd700',
      glow: 'rgba(255,215,0,0.92)',
      trail: '#ffe066',
      damascus: true,
    },
    accent: '#ffe066',
    bg: ['#292010', '#0d0904'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Celestial single-knife mastery & massive slice yields',
  },
  {
    id: 6,
    name: 'Beyond',
    jp: '超越・無双',
    min: 1000000,
    knife: {
      name: 'Void Cleaver',
      blade: '#dcffff',
      bladeHi: '#ffffff',
      handle: '#0d1322',
      ferrule: '#7ef9ff',
      glow: 'rgba(120,255,240,1)',
      trail: '#9dfff0',
      damascus: true,
    },
    accent: '#9dfff0',
    bg: ['#0b212c', '#030a0f'],
    baseAutoRate: NORMAL_CUT_RATE,
    unlock: 'Exponential slice yields at the same normal pace — no limits',
  },
];

export const MILESTONES: number[] = (() => {
  const base = [10, 50, 100, 500, 1000, 5000, 10000, 50000, 100000, 500000, 1000000];
  let v = 1e7;
  for (let i = 0; i < 40; i++) {
    base.push(v);
    v *= 10;
  }
  return base;
})();

export function stageFor(total: BigNum): Stage {
  const n = total.toNumber();
  let s = STAGES[0];
  for (const st of STAGES) if (n >= st.min) s = st;
  return s;
}

export function nextMilestone(total: BigNum): BigNum {
  for (const m of MILESTONES) {
    if (total.cmp(m) < 0) return BigNum.from(m);
  }
  return new BigNum(1, total.e + 1);
}

export function prevMilestone(total: BigNum): BigNum {
  let prev = BigNum.zero();
  for (const m of MILESTONES) {
    if (total.cmp(m) < 0) return prev;
    prev = BigNum.from(m);
  }
  return new BigNum(1, total.e);
}

export type UpgradeKey = 'sharpness' | 'rhythm' | 'blades' | 'quality';

export interface UpgradeLevels {
  sharpness: number;
  rhythm: number;
  blades: number;
  quality: number;
}

export interface UpgradeMeta {
  key: UpgradeKey;
  name: string;
  jp: string;
  icon: string;
  baseCost: number;
  costMult: number;
  maxLevel?: number;
  desc: (lvl: number) => string;
}

export function sharpnessMultiplier(level: number): number {
  const capped = Math.min(25, level);
  const extra = Math.max(0, level - 25);
  return Math.pow(1.18, capped) * (1 + extra * 0.12);
}

export const UPGRADES: UpgradeMeta[] = [
  {
    key: 'sharpness',
    name: 'Whetstone Edge',
    jp: '砥石研磨',
    icon: '🔪',
    baseCost: 15,
    costMult: 2.45,
    desc: (l) => `×${sharpnessMultiplier(l).toFixed(1)} slices/cut`,
  },
  {
    key: 'rhythm',
    name: 'Steady Rhythm',
    jp: '安定の律動',
    icon: '◎',
    baseCost: 25,
    costMult: 2.65,
    maxLevel: 20,
    desc: (l) => `+${Math.round(l * 10)}% Fever charge`,
  },
  {
    key: 'blades',
    name: 'Usuzukuri Craft',
    jp: '薄造りの技',
    icon: '✦',
    baseCost: 140,
    costMult: 3.4,
    maxLevel: 12,
    desc: (l) => `×${(1 + l * 0.65).toFixed(2)} thin-cut yield`,
  },
  {
    key: 'quality',
    name: 'Omakase Grade',
    jp: '極上ネタ',
    icon: '🍣',
    baseCost: 60,
    costMult: 2.85,
    maxLevel: 20,
    desc: (l) => `+${l * 25}% roll bonus`,
  },
];

export function upgradeCost(meta: UpgradeMeta, level: number): BigNum {
  const logCost = Math.log10(meta.baseCost) + level * Math.log10(meta.costMult);
  const e = Math.floor(logCost);
  const m = Math.pow(10, logCost - e);
  return new BigNum(m, e);
}

/**
 * Logical slices produced by a single knife cut on the cutting board.
 * Roll #1 starts with 1 slice per cut across 5 cuts (+5 plating bonus = 10 milestone!),
 * then scales smoothly through all 7 chef ranks and turns exponential past 1,000,000.
 */
export function slicesPerCut(total: BigNum, upgrades: UpgradeLevels): BigNum {
  const craftMult = 1 + upgrades.blades * 0.65;
  const sharpMult = sharpnessMultiplier(upgrades.sharpness) * craftMult;
  if (total.cmp(5) < 0) {
    return BigNum.from(Math.max(1, Math.round(sharpMult)));
  }
  const lg = Math.max(0.7, total.log10());
  if (lg < 6) {
    const base = Math.max(1, Math.round(Math.pow(2.55, lg - 0.65)));
    return BigNum.from(base).mul(sharpMult);
  }
  // Beyond 1,000,000: smooth exponential chef progression (scales cleanly into M, B, T, Qa...)
  const baseAt1M = Math.pow(2.55, 5.35) * sharpMult;
  const pct = 0.0011 * (1 + Math.min(2.5, (lg - 6) * 0.12));
  const expGain = total.mul(pct);
  const floorGain = BigNum.from(baseAt1M);
  return expGain.cmp(floorGain) > 0 ? expGain : floorGain;
}

/**
 * How many visual cuts the current sushi roll on the board requires.
 * Roll 1 requires exactly 5 cuts, then progressively increases (capped at 28 visual slices for clean 60 FPS LOD).
 */
export function cutsRequiredForRoll(rollIndex: number, stageId: number): number {
  if (rollIndex === 0) return 5;
  if (rollIndex === 1) return 6;
  if (rollIndex === 2) return 7;
  return Math.min(10, 6 + Math.floor(stageId * 0.7));
}

export function comboMultiplier(combo: number, stageId: number): number {
  if (combo < 3) return 1;
  const step = stageId >= 1 ? 0.35 : 0.15;
  return Math.min(50, 1 + Math.floor(combo / 3) * step);
}
