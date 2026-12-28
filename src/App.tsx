import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, type GameOverInfo, type HudSnapshot, type Phase } from './game/engine';
import { audio } from './game/audio';
import { BigNum, formatBig } from './game/bignum';
import { MODE_INFO, STAGES, type GameMode, type Stage, type UpgradeKey } from './game/progression';
import { bestScore, loadRuns, loadSettings, saveSettings, type RunRecord, type Settings } from './game/storage';

interface Toast {
  id: number;
  value: string;
  stage: Stage;
  unlock?: string;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [phase, setPhase] = useState<Phase>('playing');
  const [mode, setMode] = useState<GameMode>('endless');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [over, setOver] = useState<GameOverInfo | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [runs, setRuns] = useState<RunRecord[]>(() => loadRuns());
  const toastId = useRef(0);

  useEffect(() => {
    const c = canvasRef.current!;
    const initial = loadSettings();
    const eng = new Engine(c, initial, {
      onPhase: (p) => setPhase(p),
      onMilestone: ({ value, stage, unlock }) => {
        const id = ++toastId.current;
        setToasts((t) => [...t.slice(-2), { id, value, stage, unlock }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), unlock ? 3400 : 2100);
        setRuns(loadRuns());
      },
      onGameOver: (info) => {
        setOver(info);
        setRuns(loadRuns());
      },
    });
    engineRef.current = eng;
    eng.start();
    setHud(eng.snapshot());
    const iv = setInterval(() => {
      setHud(eng.snapshot());
    }, 80);
    return () => {
      clearInterval(iv);
      eng.destroy();
    };
  }, []);

  useEffect(() => {
    saveSettings(settings);
    audio.setVolumes(settings.sfx, settings.music, settings.muted);
    engineRef.current?.setSettings(settings);
  }, [settings]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'h') {
        audio.unlock();
        audio.play('ui');
        setSettings((s) => ({ ...s, hideGui: !s.hideGui }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const ui = useCallback(() => {
    audio.unlock();
    audio.play('ui');
  }, []);

  const playMode = (m: GameMode) => {
    audio.unlock();
    audio.play('ui');
    if (settings.music > 0) audio.startMusic();
    setOver(null);
    setMode(m);
    const nextAuto = m === 'precision' ? false : true;
    setSettings((s) => ({ ...s, autoPlay: nextAuto }));
    engineRef.current?.startGame(m);
  };

  const toggleAutoPlay = () => {
    ui();
    setSettings((s) => ({ ...s, autoPlay: !s.autoPlay }));
  };

  const toggleAutoUpgrade = () => {
    ui();
    setSettings((s) => ({ ...s, autoUpgrade: !s.autoUpgrade }));
  };

  const handleBuyUpgrade = (key: UpgradeKey) => {
    audio.unlock();
    const ok = engineRef.current?.buyUpgrade(key);
    if (ok && engineRef.current) {
      setHud(engineRef.current.snapshot());
    }
  };

  const eng = engineRef.current;
  const best = bestScore(runs, mode);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#070a10] text-white select-none" style={{ touchAction: 'none' }}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-pointer"
        style={{ touchAction: 'none' }}
      />

      {/* ---------- Active Gameplay HUD ---------- */}
      {(phase === 'playing' || phase === 'paused') && hud && !settings.hideGui && (
        <Hud
          hud={hud}
          muted={settings.muted}
          onPause={() => eng?.pause()}
          onOpenMenu={() => { ui(); setRuns(loadRuns()); eng?.openMenu(); }}
          onOpenBoard={() => { ui(); setRuns(loadRuns()); setShowBoard(true); }}
          onOpenSettings={() => { ui(); setShowSettings(true); }}
          onToggleMute={() => { ui(); setSettings((s) => ({ ...s, muted: !s.muted })); }}
          onToggleAuto={toggleAutoPlay}
          onToggleAutoUpgrade={toggleAutoUpgrade}
          onBuyUpgrade={handleBuyUpgrade}
        />
      )}

      {/* ---------- Discreet Corner Restore Control when GUI is Hidden ---------- */}
      {phase === 'playing' && settings.hideGui && (
        <div className="absolute top-3 right-3 z-10 flex gap-1.5 opacity-25 transition-opacity hover:opacity-100 focus-within:opacity-100">
          <button
            onClick={() => { ui(); setSettings((s) => ({ ...s, hideGui: false })); }}
            className="glass rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white/90 hover:bg-white/15"
            title="Show GUI (H)"
          >
            👁 GUI
          </button>
          <button
            onClick={() => { ui(); setShowSettings(true); }}
            className="glass rounded-lg px-2.5 py-1.5 text-xs text-white/90 hover:bg-white/15"
            title="Settings"
          >
            ⚙
          </button>
        </div>
      )}

      {/* ---------- Milestone Toasts ---------- */}
      {!settings.hideGui && (
        <div className="pointer-events-none absolute inset-x-0 top-[14%] z-10 flex flex-col items-center gap-2">
          {toasts.map((t) => (
            <div key={t.id} className="milestone-pop text-center">
              <div className="text-[11px] tracking-[0.45em] uppercase opacity-85" style={{ color: t.stage.accent }}>
                Milestone Reached
              </div>
              <div
                className="text-4xl font-black drop-shadow-[0_0_24px_rgba(255,255,255,0.5)] md:text-6xl"
                style={{ color: t.stage.accent }}
              >
                {t.value} SLICES
              </div>
              {t.unlock && (
                <div className="mt-1.5 rounded-full border border-white/20 bg-black/65 px-4 py-1 text-xs md:text-sm backdrop-blur">
                  <span className="font-bold" style={{ color: t.stage.accent }}>
                    {t.stage.jp} {t.stage.name}
                  </span>{' '}
                  — {t.unlock}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ---------- Title & Mode Selection Menu (Auto-Chef keeps slicing behind!) ---------- */}
      {phase === 'menu' && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-[3px]"
          style={{ touchAction: 'pan-y' }}
        >
          <div className="fade-in flex w-full max-w-xl flex-col items-center gap-4">
            <div className="text-center">
              <div className="text-xs tracking-[0.55em] text-amber-200/80">板前無双 • OMAKASE ARCADE</div>
              <h1 className="mt-1 text-5xl font-black leading-none tracking-tight md:text-7xl">
                <span className="bg-gradient-to-b from-white via-amber-50 to-amber-300 bg-clip-text text-transparent drop-shadow-[0_6px_30px_rgba(255,200,120,0.35)]">
                  SUSHI
                </span>{' '}
                <span className="bg-gradient-to-b from-rose-300 via-rose-400 to-red-600 bg-clip-text text-transparent">
                  CHEF
                </span>
              </h1>
              <p className="mt-2 text-xs text-white/70 md:text-sm">
                Authentic hinoki-board sushi slicing — Auto-Chef plays hands-free at one normal pace on the road to 1,000,000+ slices!
              </p>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
              {(Object.keys(MODE_INFO) as GameMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => { ui(); setMode(m); }}
                  className={`glass rounded-xl px-3 py-2.5 text-left transition-all ${
                    mode === m ? 'ring-2 ring-amber-300/85 bg-white/15' : 'hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold md:text-base">{MODE_INFO[m].name}</span>
                    <span className="text-amber-200/90">{MODE_INFO[m].icon}</span>
                  </div>
                  <div className="text-[11px] text-white/55">{MODE_INFO[m].jp}</div>
                </button>
              ))}
            </div>
            <p className="-mt-1 min-h-[2.2em] text-center text-xs text-white/70">{MODE_INFO[mode].desc}</p>

            <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
              {hud && hud.slices !== '0' && mode === hud.mode && (
                <button
                  onClick={() => { ui(); eng?.closeMenu(); }}
                  className="glass flex-1 rounded-2xl px-6 py-4 text-base font-extrabold tracking-wider text-amber-200 hover:bg-white/15"
                >
                  ▶ RESUME ({hud.slices})
                </button>
              )}
              <button
                onClick={() => playMode(mode)}
                className="play-btn relative flex-1 rounded-2xl bg-gradient-to-b from-rose-400 to-red-600 px-8 py-4 text-lg font-black tracking-[0.2em] shadow-[0_10px_40px_rgba(220,40,60,0.45)] transition-transform hover:scale-[1.02] active:scale-95"
              >
                START SHIFT
                <span className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/30" />
              </button>
            </div>

            <div className="glass flex w-full max-w-md items-center justify-between rounded-xl px-4 py-2 text-sm">
              <span className="text-white/65">Best ({MODE_INFO[mode].name})</span>
              <span className="font-mono text-lg font-bold text-amber-200">{formatBig(best)}</span>
            </div>
            <div className="text-xs text-white/55">
              Lifetime slices:{' '}
              <span className="font-mono text-white/85">{formatBig(eng?.lifetime ?? BigNum.zero())}</span>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => { ui(); setRuns(loadRuns()); setShowBoard(true); }} className="glass rounded-lg px-4 py-2 text-xs md:text-sm hover:bg-white/10">
                🏆 Leaderboard
              </button>
              <button onClick={() => { ui(); setShowSettings(true); }} className="glass rounded-lg px-4 py-2 text-xs md:text-sm hover:bg-white/10">
                ⚙ Settings
              </button>
              <button
                onClick={() => { ui(); setSettings((s) => ({ ...s, muted: !s.muted })); }}
                className="glass rounded-lg px-4 py-2 text-xs md:text-sm hover:bg-white/10"
              >
                {settings.muted ? '🔇 Muted' : '🔊 Audio'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Pause Overlay ---------- */}
      {phase === 'paused' && (
        <Overlay>
          <h2 className="text-4xl font-black tracking-widest">PAUSED</h2>
          <div className="text-xs tracking-[0.4em] text-white/50">休憩中</div>
          <div className="mt-4 flex w-68 flex-col gap-2">
            <Btn primary onClick={() => eng?.resume()}>Resume Kitchen</Btn>
            <Btn onClick={() => { ui(); eng?.restart(); }}>Restart Shift</Btn>
            <Btn onClick={() => { ui(); eng?.endRun(); }}>Finish Shift & Save Record</Btn>
            <Btn onClick={() => { ui(); setShowSettings(true); }}>Settings</Btn>
            <Btn onClick={() => { ui(); setRuns(loadRuns()); eng?.openMenu(); }}>Change Mode / Menu</Btn>
          </div>
        </Overlay>
      )}

      {/* ---------- Shift Complete / Game Over Overlay ---------- */}
      {phase === 'gameover' && over && (
        <Overlay>
          <div className="fade-in flex w-full max-w-md flex-col items-center gap-3">
            {over.isBest && !over.prevBest.isZero() && (
              <div className="newbest rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 px-5 py-1 text-xs font-black tracking-widest text-black">
                ★ NEW PERSONAL RECORD ★
              </div>
            )}
            <h2 className="text-3xl font-black tracking-widest">
              {over.mode === 'time' ? "TIME'S UP!" : over.mode === 'precision' ? 'PRECISION SHIFT OVER' : 'SHIFT COMPLETE'}
            </h2>
            <div className="text-xs tracking-[0.4em] text-white/55">
              {MODE_INFO[over.mode].jp} · {MODE_INFO[over.mode].name}
            </div>
            <div className="mt-1 text-center">
              <div className="text-[11px] uppercase tracking-[0.4em] text-white/50">Final Score</div>
              <div className="font-mono text-5xl font-black" style={{ color: over.stage.accent }}>
                {formatBig(over.score)}
              </div>
            </div>
            <div className="grid w-full grid-cols-3 gap-2 text-center">
              <Stat label="Total Slices" value={formatBig(over.slices)} />
              <Stat label="Rolls Plated" value={over.rolls.toLocaleString()} />
              <Stat label="Best Combo" value={`${over.combo}×`} />
              <Stat label="Chef Rank" value={over.stage.name} small />
              <Stat label="Knife Cuts" value={over.cuts.toLocaleString()} />
              <Stat label="Leaderboard" value={over.rank > 0 ? `#${over.rank}` : '—'} />
            </div>
            <div className="glass w-full rounded-xl px-4 py-2 text-sm">
              <div className="flex justify-between">
                <span className="text-white/60">Previous best</span>
                <span className="font-mono">{formatBig(over.prevBest)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">This shift</span>
                <span className="font-mono" style={{ color: over.isBest ? '#ffe066' : undefined }}>
                  {formatBig(over.score)} {over.isBest ? '▲' : ''}
                </span>
              </div>
            </div>
            <div className="mt-2 flex w-full gap-2">
              <Btn primary onClick={() => playMode(over.mode)}>↻ Next Shift</Btn>
              <Btn onClick={() => { ui(); setRuns(loadRuns()); eng?.openMenu(); }}>Modes</Btn>
            </div>
            <button
              onClick={() => { ui(); setRuns(loadRuns()); setShowBoard(true); }}
              className="text-xs text-white/55 underline-offset-4 hover:underline"
            >
              View Top-10 Leaderboard
            </button>
          </div>
        </Overlay>
      )}

      {/* ---------- Settings Modal ---------- */}
      {showSettings && (
        <Modal title="Settings" jp="設定" onClose={() => { ui(); setShowSettings(false); }}>
          <Toggle
            label="Hide GUI (Shortcut: H)"
            value={settings.hideGui}
            onChange={(v) => setSettings((s) => ({ ...s, hideGui: v }))}
          />
          <Toggle
            label="Auto-Chef Slicing"
            value={settings.autoPlay}
            onChange={(v) => setSettings((s) => ({ ...s, autoPlay: v }))}
          />
          <Toggle
            label="Auto-Buy Upgrades"
            value={settings.autoUpgrade}
            onChange={(v) => setSettings((s) => ({ ...s, autoUpgrade: v }))}
          />
          <Slider
            label="Chef SFX Volume"
            value={settings.sfx}
            onChange={(v) => setSettings((s) => ({ ...s, sfx: v }))}
          />
          <Slider
            label="Koto Ambience"
            value={settings.music}
            onChange={(v) => {
              setSettings((s) => ({ ...s, music: v }));
              if (v > 0) {
                audio.unlock();
                audio.startMusic();
              }
            }}
          />
          <Toggle label="Mute Audio" value={settings.muted} onChange={(v) => setSettings((s) => ({ ...s, muted: v }))} />
          <Toggle label="Board Impact Shake" value={settings.shake} onChange={(v) => setSettings((s) => ({ ...s, shake: v }))} />
          <div className="flex items-center justify-between py-2 text-sm">
            <span>Rice & Flecks</span>
            <div className="flex gap-1">
              {(['low', 'auto', 'high'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => { ui(); setSettings((s) => ({ ...s, particles: p })); }}
                  className={`rounded-md px-3 py-1 capitalize ${
                    settings.particles === p ? 'bg-amber-300 text-black font-bold' : 'bg-white/10'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 border-t border-white/10 pt-3 text-xs text-white/55">
            <div className="mb-1 font-bold text-white/75">Itamae Progression Ranks</div>
            {STAGES.map((s) => (
              <div key={s.id} className="flex justify-between py-0.5">
                <span style={{ color: s.accent }}>
                  {s.jp} {s.name}
                </span>
                <span>
                  {formatBig(BigNum.from(s.min))}+ · {s.knife.name}
                </span>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ---------- Leaderboard Modal ---------- */}
      {showBoard && (
        <Modal title="Leaderboard" jp="板前番付" onClose={() => { ui(); setShowBoard(false); }}>
          {runs.length === 0 && (
            <div className="py-6 text-center text-sm text-white/50">
              Your first shift is underway — slices save automatically!
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            {runs.map((r, i) => (
              <div key={(r.id ?? r.date) + i} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2 text-sm">
                <span className={`w-6 font-black ${i === 0 ? 'text-amber-300' : 'text-white/50'}`}>{i + 1}</span>
                <div className="flex-1">
                  <div className="font-mono text-base font-bold">{formatBig(BigNum.deserialize(r.score))}</div>
                  <div className="text-[11px] text-white/55">
                    {formatBig(BigNum.deserialize(r.slices))} slices · {r.combo}× combo · {r.stage}
                  </div>
                </div>
                <div className="text-right text-[11px] text-white/55">
                  <div>{MODE_INFO[r.mode]?.name ?? r.mode}</div>
                  <div>{new Date(r.date).toLocaleDateString()}</div>
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- Main Chef HUD ---------------- */
interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onOpenMenu: () => void;
  onOpenBoard: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onToggleAuto: () => void;
  onToggleAutoUpgrade: () => void;
  onBuyUpgrade: (k: UpgradeKey) => void;
}

function Hud({
  hud,
  muted,
  onPause,
  onOpenMenu,
  onOpenBoard,
  onOpenSettings,
  onToggleMute,
  onToggleAuto,
  onToggleAutoUpgrade,
  onBuyUpgrade,
}: HudProps) {
  const showUpgrades = hud.mode !== 'zen';

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 md:p-4">
      {/* ---------- Top Row ---------- */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Slices, Rate, Score & Milestone Progress */}
        <div className="glass max-w-[62vw] rounded-2xl px-3.5 py-2 md:max-w-sm md:px-4 md:py-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-[0.32em] text-white/50">Total Slices</div>
              <div
                className="font-mono text-2xl font-black leading-none md:text-4xl"
                style={{ color: hud.accent, textShadow: `0 0 22px ${hud.accent}55` }}
              >
                {hud.slices}
              </div>
            </div>
            <div className="text-right">
              <div className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                +{hud.slicesPerSec}/s
              </div>
              <div className="mt-0.5 text-[11px] text-white/55">🍣 {hud.rollsPlated} plated</div>
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/70">
            <span>
              Score <b className="font-mono text-white">{hud.score}</b>
            </span>
            <span className="text-white/45">
              Best <b className="font-mono">{hud.best}</b>
            </span>
            <span className="text-amber-200/90">
              ¥ <b className="font-mono">{hud.yen}</b>
            </span>
          </div>

          {/* Stage & Milestone Bar */}
          <div className="mt-1.5 border-t border-white/10 pt-1.5">
            <div className="flex items-center justify-between text-[10px] md:text-[11px]">
              <span className="font-bold" style={{ color: hud.accent }}>
                {hud.stageJp} · {hud.stageName}
              </span>
              <span className="text-white/60">
                Goal <b className="font-mono text-white/90">{hud.nextMilestone}</b>
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${hud.progress * 100}%`,
                  background: `linear-gradient(90deg, ${hud.accent}88, ${hud.accent})`,
                  boxShadow: `0 0 10px ${hud.accent}`,
                }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-white/55">
              <span>🔪 {hud.knife}</span>
              <span>
                <b className="font-mono text-white/90">{hud.power}</b> slices/cut
              </span>
            </div>
          </div>
        </div>

        {/* Right: Auto-Chef Toggle + Action Controls + Mode Widgets */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
            <button
              onClick={onToggleAuto}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold tracking-wider transition-all ${
                hud.autoPlay
                  ? 'bg-emerald-400/25 text-emerald-200 ring-1 ring-emerald-300/70 shadow-[0_0_18px_rgba(52,211,153,0.3)]'
                  : 'glass text-white/65 hover:bg-white/15'
              }`}
            >
              🔪 AUTO: {hud.autoPlay ? 'ON' : 'OFF'}
            </button>
            <button onClick={onOpenMenu} className="glass rounded-xl px-2.5 py-1.5 text-xs font-bold hover:bg-white/15">
              ☰ Modes
            </button>
            <button onClick={onOpenBoard} className="glass rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/15" title="Leaderboard">
              🏆
            </button>
            <button onClick={onOpenSettings} className="glass rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/15" title="Settings">
              ⚙
            </button>
            <button onClick={onToggleMute} className="glass rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/15" title="Mute">
              {muted ? '🔇' : '🔊'}
            </button>
            <button onClick={onPause} className="glass rounded-xl px-2.5 py-1.5 text-xs font-bold hover:bg-white/15" title="Pause">
              ❚❚
            </button>
          </div>

          {/* Current Roll & Fever / Combo pill */}
          <div className="glass flex items-center gap-2.5 rounded-xl px-3 py-1 text-[11px]">
            <span className="text-white/80">
              <b className="text-amber-200">{hud.rollJp}</b> {hud.rollCutsDone}/{hud.rollTotalCuts}
            </span>
            {hud.combo >= 3 && (
              <span className="font-mono font-black" style={{ color: hud.accent }}>
                {hud.combo}× ({hud.mult.toFixed(1)}x)
              </span>
            )}
          </div>

          {/* Fever Bar */}
          <div className="glass flex w-40 items-center gap-2 rounded-xl px-2.5 py-1 text-[10px]">
            <span className={hud.fever > 0 ? 'animate-pulse font-black text-pink-300' : 'text-white/60'}>
              {hud.fever > 0 ? `🔥 FEVER ${hud.fever.toFixed(1)}s` : '🔥 Fever'}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${(hud.fever > 0 ? hud.fever / 7.5 : hud.feverCharge) * 100}%`,
                  background: hud.fever > 0 ? '#ff5ec4' : 'linear-gradient(90deg, #ffb703, #ff5ec4)',
                }}
              />
            </div>
          </div>

          {hud.mode === 'time' && (
            <div className={`glass rounded-xl px-3 py-1 font-mono text-xl font-black ${hud.time < 10 ? 'text-rose-400 animate-pulse' : 'text-amber-200'}`}>
              ⏱ {hud.time.toFixed(1)}s
            </div>
          )}

          {hud.mode === 'precision' && (
            <div className="glass flex items-center gap-2 rounded-xl px-3 py-1 text-xs">
              <span>{[0, 1, 2].map((i) => <span key={i} className={i < hud.lives ? '' : 'opacity-20 grayscale'}>🍣</span>)}</span>
              <span className="font-mono text-white/80">{Math.round(hud.accuracy * 100)}%</span>
            </div>
          )}
        </div>
      </div>

      {/* ---------- Bottom Row: Chef Upgrades Dock ---------- */}
      {showUpgrades ? (
        <div className="flex flex-col items-center gap-1.5">
          <div className="pointer-events-auto flex w-full max-w-3xl items-stretch gap-1.5 overflow-x-auto pb-0.5">
            {hud.upgrades.map((u, idx) => (
              <button
                key={u.key}
                onClick={() => onBuyUpgrade(u.key)}
                disabled={!u.canAfford}
                className={`glass flex min-w-[132px] flex-1 flex-col justify-between rounded-xl px-2.5 py-1.5 text-left transition-all ${
                  u.canAfford
                    ? 'ring-1 ring-amber-300/65 hover:bg-white/15 active:scale-95 cursor-pointer'
                    : 'opacity-60 cursor-default'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold truncate">
                    {u.icon} {u.name}
                  </span>
                  <span className="ml-1 rounded bg-white/10 px-1 font-mono text-[10px] text-white/70">
                    Lv.{u.level}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[10px]">
                  <span className="text-white/60 truncate">{u.desc}</span>
                  <span className={`ml-1 font-mono font-bold ${u.canAfford ? 'text-amber-300' : 'text-white/45'}`}>
                    {u.maxed ? 'MAX' : `¥${u.cost}`}
                  </span>
                </div>
                <span className="hidden text-[9px] text-white/30 md:inline">[{idx + 1}] {u.jp}</span>
              </button>
            ))}

            {hud.mode === 'endless' && (
              <button
                onClick={onToggleAutoUpgrade}
                className={`rounded-xl px-2.5 py-1.5 text-[10px] font-extrabold tracking-wider transition-all ${
                  hud.autoUpgrade
                    ? 'bg-amber-300/20 text-amber-200 ring-1 ring-amber-300/60'
                    : 'glass text-white/55 hover:bg-white/15'
                }`}
                title="Automatically buy affordable Chef Upgrades"
              >
                AUTO
                <br />
                BUY: {hud.autoUpgrade ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
          <div className="text-[10px] text-white/45">
            {hud.mode === 'precision'
              ? 'Precision Mode: Tap, click, or press Space when the blade aligns with the golden seam!'
              : 'Auto-Chef slices at a steady normal pace • Tap, drag, or hold Space to cut on the same calm beat—not faster!'}
          </div>
        </div>
      ) : (
        <div className="text-center text-[11px] text-white/45">
          禅 Zen Counter · Relax to rhythmic hinoki-board slicing, or tap/drag anytime
        </div>
      )}
    </div>
  );
}

/* ---------------- Shared UI Primitives ---------------- */
function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/60 p-4 backdrop-blur-sm"
      style={{ touchAction: 'pan-y' }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, primary }: { children: React.ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-xl px-5 py-3 text-sm md:text-base font-bold transition-transform active:scale-95 ${
        primary
          ? 'bg-gradient-to-b from-rose-400 to-red-600 shadow-[0_6px_24px_rgba(220,40,60,0.4)]'
          : 'glass hover:bg-white/15'
      }`}
    >
      {children}
    </button>
  );
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="glass rounded-xl px-2 py-2">
      <div className="text-[10px] uppercase tracking-widest text-white/50">{label}</div>
      <div className={`font-mono font-bold ${small ? 'text-sm' : 'text-lg'}`}>{value}</div>
    </div>
  );
}

function Modal({
  title,
  jp,
  children,
  onClose,
}: {
  title: string;
  jp: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      style={{ touchAction: 'pan-y' }}
      onClick={onClose}
    >
      <div
        className="glass fade-in max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <span className="text-xs tracking-[0.4em] text-white/50">{jp}</span>
            <h3 className="text-2xl font-black">{title}</h3>
          </div>
          <button onClick={onClose} className="rounded-lg bg-white/10 px-3 py-1 hover:bg-white/20">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 py-2 text-sm">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-40 accent-amber-300"
      />
    </label>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span>{label}</span>
      <button
        onClick={() => {
          audio.unlock();
          audio.play('ui');
          onChange(!value);
        }}
        className={`h-6 w-11 rounded-full p-0.5 transition-colors ${value ? 'bg-amber-300' : 'bg-white/20'}`}
      >
        <div className={`h-5 w-5 rounded-full bg-white transition-transform ${value ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}
