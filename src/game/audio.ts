/**
 * Procedural Web Audio engine for Sushi Chef Cutting Board.
 * All sounds are synthesized in real time; context unlocks on first user gesture.
 */
export type SfxName =
  | 'chop' | 'slice' | 'rice' | 'fish' | 'crunch' | 'plate' | 'slide' | 'upgrade' | 'crit'
  | 'combo' | 'milestone' | 'ui' | 'wave' | 'golden' | 'bomb' | 'miss' | 'gameover' | 'tick' | 'whoosh';

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxGain!: GainNode;
  musicGain!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private nextNote = 0;
  private step = 0;
  private drone: OscillatorNode[] = [];
  private lastChopAt = 0;
  sfxVol = 0.8;
  musicVol = 0.5;
  muted = false;
  musicPlaying = false;

  unlock() {
    if (!this.ctx) {
      try {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new C();
        this.master = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.master);
        this.musicGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.applyVolumes();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolumes(sfx: number, music: number, muted: boolean) {
    this.sfxVol = sfx;
    this.musicVol = music;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.45, t, 0.02);
  }

  suspend() {
    this.ctx?.suspend().catch(() => {});
  }
  resume() {
    this.ctx?.resume().catch(() => {});
  }

  private noise(dur: number, filterType: BiquadFilterType, f0: number, f1: number, gain: number, q = 1, delay = 0) {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slideTo?: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  play(name: SfxName, intensity = 1) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    switch (name) {
      case 'chop':
      case 'slice': {
        if (now - this.lastChopAt < 34) return;
        this.lastChopAt = now;
        // intensity doubles as cut-progress ratio [0..1.5] so pitch rises gently across a roll
        const pitch = 0.94 + Math.min(0.45, intensity * 0.22) + (Math.random() - 0.5) * 0.05;
        // 1) Crisp steel push-cut through nori & rice
        this.noise(0.055, 'bandpass', 4200 * pitch, 1400, 0.28, 1.8, 0);
        // 2) Warm hinoki cypress cutting-board knock ("ton!")
        this.tone(195 * pitch, 0.075, 'triangle', 0.26, 0.012, 78 * pitch);
        this.tone(380 * pitch, 0.035, 'sine', 0.11, 0.012, 160 * pitch);
        this.noise(0.032, 'bandpass', 950 * pitch, 420, 0.18, 2.5, 0.012);
        break;
      }
      case 'rice':
        this.noise(0.06, 'lowpass', 1350, 340, 0.16 * intensity);
        break;
      case 'fish':
        this.noise(0.09, 'lowpass', 820, 160, 0.18 * intensity);
        this.tone(125, 0.08, 'sine', 0.1 * intensity, 0, 62);
        break;
      case 'crunch':
        this.noise(0.07, 'bandpass', 2400, 950, 0.22 * intensity, 3);
        break;
      case 'plate': {
        // Lacquered geta bamboo clack + welcoming chime
        this.tone(520, 0.05, 'triangle', 0.16, 0, 290);
        this.tone(783.99, 0.22, 'sine', 0.1, 0.03);
        this.tone(1046.5, 0.28, 'triangle', 0.09, 0.08);
        break;
      }
      case 'slide':
        this.noise(0.14, 'bandpass', 520, 1100, 0.08, 1.2);
        break;
      case 'upgrade':
        // Whetstone steel ring
        this.noise(0.12, 'highpass', 3500, 7500, 0.14);
        this.tone(1318.5, 0.22, 'sine', 0.09, 0, 1760);
        this.tone(1975.5, 0.26, 'triangle', 0.07, 0.04);
        break;
      case 'crit':
        this.tone(1174.7, 0.18, 'triangle', 0.13);
        this.tone(1760, 0.24, 'sine', 0.11, 0.03);
        break;
      case 'whoosh':
        this.noise(0.11, 'bandpass', 800, 2600, 0.06, 0.9);
        break;
      case 'combo': {
        const base = 440 * Math.pow(1.0595, Math.min(20, Math.floor(intensity)));
        this.tone(base, 0.11, 'triangle', 0.09);
        this.tone(base * 1.5, 0.13, 'sine', 0.07, 0.04);
        break;
      }
      case 'wave':
        this.noise(0.38, 'bandpass', 400, 5200, 0.32, 0.8);
        this.tone(95, 0.35, 'sawtooth', 0.1, 0, 38);
        this.tone(659.25, 0.28, 'sine', 0.1, 0.04, 1318.5);
        break;
      case 'milestone': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((f, i) => this.tone(f, 0.48, 'triangle', 0.13, i * 0.065));
        this.tone(261.6, 1.1, 'sine', 0.11, 0);
        break;
      }
      case 'golden':
        [880, 1108.7, 1318.5, 1760].forEach((f, i) => this.tone(f, 0.26, 'sine', 0.1, i * 0.045));
        break;
      case 'bomb':
        this.noise(0.35, 'lowpass', 900, 90, 0.45, 0.6);
        this.tone(85, 0.32, 'sawtooth', 0.16, 0, 32);
        break;
      case 'miss':
        this.tone(210, 0.22, 'sawtooth', 0.07, 0, 115);
        break;
      case 'ui':
        this.tone(1100, 0.05, 'sine', 0.07, 0, 1480);
        break;
      case 'tick':
        this.tone(1450, 0.04, 'square', 0.045);
        break;
      case 'gameover':
        [392, 349.2, 311.1, 261.6].forEach((f, i) => this.tone(f, 0.48, 'triangle', 0.13, i * 0.2));
        this.tone(65, 1.4, 'sine', 0.13, 0.5);
        break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    const t = this.ctx.currentTime;
    const makeDrone = (f: number, g: number) => {
      const o = this.ctx!.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const gn = this.ctx!.createGain();
      gn.gain.setValueAtTime(0, t);
      gn.gain.linearRampToValueAtTime(g, t + 3);
      o.connect(gn).connect(this.musicGain);
      o.start(t);
      this.drone.push(o);
    };
    makeDrone(55, 0.11);
    makeDrone(110.3, 0.05);
    makeDrone(164.8, 0.025);
    this.nextNote = t + 0.4;
    this.step = 0;
    this.scheduler();
  }

  private scheduler = () => {
    if (!this.ctx || !this.musicPlaying) return;
    const scale = [220, 246.9, 261.6, 329.6, 349.2, 440, 493.9, 523.3, 659.3, 698.5];
    while (this.nextNote < this.ctx.currentTime + 0.4) {
      const s = this.step;
      if (s % 2 === 0 || Math.random() < 0.3) {
        const idx = Math.floor(Math.abs(Math.sin(s * 1.7) * 5 + Math.sin(s * 0.37) * 4)) % scale.length;
        const f = scale[idx] * (Math.random() < 0.15 ? 2 : 1);
        this.pluck(f, this.nextNote, 0.085);
        if (Math.random() < 0.25) this.pluck(f * 1.5, this.nextNote + 0.18, 0.045);
      }
      if (s % 8 === 0) this.pluck(scale[0] / 2, this.nextNote, 0.11, 2.2);
      if (s % 16 === 12) this.bell(this.nextNote);
      this.nextNote += 0.42;
      this.step++;
    }
    this.musicTimer = window.setTimeout(this.scheduler, 120);
  };

  private pluck(f: number, t: number, g: number, dur = 1.4) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 2.01;
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(g, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(g * 0.3, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'lowpass';
    f1.frequency.setValueAtTime(3000, t);
    f1.frequency.exponentialRampToValueAtTime(600, t + dur);
    o.connect(gn).connect(f1).connect(this.musicGain);
    o2.connect(g2).connect(f1);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.1);
    o2.stop(t + 0.4);
  }

  private bell(t: number) {
    if (!this.ctx) return;
    [1760, 2637, 4186].forEach((f, i) => {
      const o = this.ctx!.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * (1 + i * 0.002);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.028 / (i + 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
      o.connect(g).connect(this.musicGain);
      o.start(t);
      o.stop(t + 2.6);
    });
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) clearTimeout(this.musicTimer);
    const t = this.ctx?.currentTime ?? 0;
    for (const d of this.drone) {
      try {
        d.stop(t + 0.5);
      } catch {
        /* */
      }
    }
    this.drone = [];
  }
}

export const audio = new AudioEngine();
