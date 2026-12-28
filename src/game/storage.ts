import { BigNum } from './bignum';
import type { GameMode } from './progression';

export interface Settings {
  sfx: number;
  music: number;
  muted: boolean;
  shake: boolean;
  particles: 'auto' | 'low' | 'high';
  autoPlay: boolean;
  autoUpgrade: boolean;
  hideGui: boolean;
}

export interface RunRecord {
  id?: string;
  score: string; // serialized BigNum
  slices: string;
  combo: number;
  rolls?: number;
  mode: GameMode;
  date: string;
  stage: string;
}

const KEY_SETTINGS = 'sushi-chef-settings-v2';
const KEY_RUNS = 'sushi-slash-runs-v1';
const KEY_TOTAL = 'sushi-slash-lifetime-v1';

const DEFAULT_SETTINGS: Settings = {
  sfx: 0.8,
  music: 0.5,
  muted: false,
  shake: true,
  particles: 'auto',
  autoPlay: true,
  autoUpgrade: true,
  hideGui: false,
};

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function loadSettings(): Settings {
  return safeGet(KEY_SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function loadRuns(): RunRecord[] {
  try {
    const raw = localStorage.getItem(KEY_RUNS);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveRun(r: RunRecord): { rank: number; isBest: boolean; prevBest: BigNum } {
  const runs = loadRuns().filter((x) => !r.id || x.id !== r.id);
  const prevBest = bestScore(runs, r.mode);
  runs.push(r);
  runs.sort((a, b) => BigNum.deserialize(b.score).cmp(BigNum.deserialize(a.score)));
  const top = runs.slice(0, 10);
  try {
    localStorage.setItem(KEY_RUNS, JSON.stringify(top));
  } catch {
    /* ignore */
  }
  const rank = top.indexOf(r);
  const isBest = BigNum.deserialize(r.score).cmp(prevBest) > 0;
  return { rank: rank < 0 ? -1 : rank + 1, isBest, prevBest };
}

/** Updates an active session's entry in localStorage so auto-play progress is never lost. */
export function checkpointRun(r: RunRecord) {
  if (!r.id) return;
  const runs = loadRuns().filter((x) => x.id !== r.id);
  runs.push(r);
  runs.sort((a, b) => BigNum.deserialize(b.score).cmp(BigNum.deserialize(a.score)));
  const top = runs.slice(0, 10);
  try {
    localStorage.setItem(KEY_RUNS, JSON.stringify(top));
  } catch {
    /* ignore */
  }
}

export function bestScore(runs: RunRecord[], mode?: GameMode): BigNum {
  let best = BigNum.zero();
  for (const r of runs) {
    if (mode && r.mode !== mode) continue;
    const s = BigNum.deserialize(r.score);
    if (s.cmp(best) > 0) best = s;
  }
  return best;
}

export function loadLifetime(): BigNum {
  try {
    return BigNum.deserialize(localStorage.getItem(KEY_TOTAL));
  } catch {
    return BigNum.zero();
  }
}

export function saveLifetime(n: BigNum) {
  try {
    localStorage.setItem(KEY_TOTAL, n.serialize());
  } catch {
    /* ignore */
  }
}
