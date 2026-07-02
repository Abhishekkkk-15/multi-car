/**
 * Web Audio API based AudioManager.
 * All sounds are synthesized procedurally — no audio asset files required.
 *
 * Buses: master → engine, sfx, ui, music (each independently adjustable).
 * Engine: 3 RPM-band oscillator layers crossfaded by current RPM.
 * Tire screech: white-noise buffer through bandpass filter, slip-driven.
 * Nitro: high-frequency sweep oscillator.
 * Collision: brief white-noise impulse.
 * Music: 3-oscillator ambient pad with LFO tremolo.
 * Positional audio: PannerNode per remote/bot vehicle.
 */

type BusName = 'master' | 'engine' | 'sfx' | 'ui' | 'music';

export interface AudioManagerVolumes {
  master: number;
  engine: number;
  sfx: number;
  ui: number;
  music: number;
}

interface RemoteAudioSlot {
  panner: PannerNode;
  gainNode: GainNode;
  osc: OscillatorNode;
}

const ENGINE_RPM_BANDS = [
  { minRpm: 0,    maxRpm: 3000, freq: 55,  waveform: 'sawtooth' as OscillatorType },
  { minRpm: 2500, maxRpm: 6000, freq: 110, waveform: 'sawtooth' as OscillatorType },
  { minRpm: 5500, maxRpm: 9000, freq: 220, waveform: 'square'   as OscillatorType },
] as const;

// Crossfade between two 0-1 gains based on current RPM
function bandGain(rpm: number, bandIndex: number): number {
  const band = ENGINE_RPM_BANDS[bandIndex]!;
  const overlap = 500; // RPM overlap for smooth crossfade
  if (rpm <= band.minRpm + overlap) {
    return bandIndex === 0 ? 1.0 : Math.max(0, (rpm - band.minRpm) / overlap);
  }
  if (rpm >= band.maxRpm - overlap) {
    return Math.max(0, (band.maxRpm - rpm) / overlap);
  }
  return 1.0;
}

export class AudioManager {
  private ctx: AudioContext | null = null;

  private masterGain!: GainNode;
  private engineBus!: GainNode;
  private sfxBus!: GainNode;
  private uiBus!: GainNode;
  private musicBus!: GainNode;

  // Engine layers
  private engOsc: OscillatorNode[] = [];
  private engGain: GainNode[] = [];

  // Tire screech
  private noiseBuffer: AudioBuffer | null = null;
  private tireSource: AudioBufferSourceNode | null = null;
  private tireFilter!: BiquadFilterNode;
  private tireGain!: GainNode;

  // Nitro
  private nitroOsc!: OscillatorNode;
  private nitroGain!: GainNode;
  private nitroActive = false;

  // Music (ambient pad)
  private musicOscs: OscillatorNode[] = [];
  private musicDucking = false;

  // Per-remote-vehicle positional audio slots (sessionId → slot)
  private remoteSlots = new Map<string, RemoteAudioSlot>();

  readonly volumes: AudioManagerVolumes = {
    master: 0.8,
    engine: 0.75,
    sfx: 1.0,
    ui: 0.7,
    music: 0.35,
  };

  private initialized = false;

  /** Must be called from a user-gesture handler (click/keydown) to unlock AudioContext. */
  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.ctx = new AudioContext();
    const ctx = this.ctx;

    // ── Bus topology ────────────────────────────────────────────────────────
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volumes.master;
    this.masterGain.connect(ctx.destination);

    const makeBus = (vol: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = vol;
      g.connect(this.masterGain);
      return g;
    };

    this.engineBus = makeBus(this.volumes.engine);
    this.sfxBus    = makeBus(this.volumes.sfx);
    this.uiBus     = makeBus(this.volumes.ui);
    this.musicBus  = makeBus(this.volumes.music);

    // ── Engine oscillators (RPM band crossfade) ──────────────────────────
    for (let i = 0; i < ENGINE_RPM_BANDS.length; i++) {
      const band = ENGINE_RPM_BANDS[i]!;
      const osc = ctx.createOscillator();
      osc.type = band.waveform;
      osc.frequency.value = band.freq;

      // Slight detuning for warmth
      osc.detune.value = (i - 1) * 8;

      const gainNode = ctx.createGain();
      gainNode.gain.value = i === 0 ? 0.3 : 0;

      // Waveshaper for grit
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(30) as Float32Array<ArrayBuffer>;
      shaper.oversample = '2x';

      osc.connect(shaper);
      shaper.connect(gainNode);
      gainNode.connect(this.engineBus);

      osc.start();
      this.engOsc.push(osc);
      this.engGain.push(gainNode);
    }

    // ── Noise buffer (tire screech + collision impulses) ─────────────────
    this.noiseBuffer = makeWhiteNoiseBuffer(ctx, 2.0);

    // Tire screech: looping noise through bandpass
    this.tireFilter = ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1200;
    this.tireFilter.Q.value = 5;

    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0;
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.sfxBus);

    this.startTireLoop();

    // ── Nitro sweep ──────────────────────────────────────────────────────
    this.nitroOsc = ctx.createOscillator();
    this.nitroOsc.type = 'sawtooth';
    this.nitroOsc.frequency.value = 800;

    this.nitroGain = ctx.createGain();
    this.nitroGain.gain.value = 0;

    this.nitroOsc.connect(this.nitroGain);
    this.nitroGain.connect(this.sfxBus);
    this.nitroOsc.start();

    // ── Ambient music pad ─────────────────────────────────────────────────
    const padFreqs = [110, 138.6, 165]; // A2, D3, E3 (power chord)
    for (const freq of padFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;

      // Tremolo via LFO
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.15 + Math.random() * 0.1;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.08;

      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.06;

      lfo.connect(lfoGain);
      lfoGain.connect(oscGain.gain);
      osc.connect(oscGain);
      oscGain.connect(this.musicBus);

      lfo.start();
      osc.start();
      this.musicOscs.push(osc);
    }
  }

  private startTireLoop(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    this.tireSource?.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.connect(this.tireFilter);
    src.start();
    this.tireSource = src;
  }

  // ── Per-frame update ─────────────────────────────────────────────────────

  /** Call every frame with current vehicle simulation state. */
  updateVehicle(rpm: number, isDrifting: boolean, nitroActive: boolean, speedKph: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Engine: update oscillator frequencies + crossfade gains
    for (let i = 0; i < ENGINE_RPM_BANDS.length; i++) {
      const band = ENGINE_RPM_BANDS[i]!;
      const baseFreq = band.freq;
      // Scale frequency by RPM within band
      const rpmFactor = Math.max(0.5, Math.min(3.0, rpm / 3000));
      this.engOsc[i]!.frequency.setTargetAtTime(baseFreq * rpmFactor, now, 0.05);
      const g = bandGain(rpm, i) * 0.3;
      this.engGain[i]!.gain.setTargetAtTime(g, now, 0.05);
    }

    // Tire screech: slip-driven
    const scretchGain = isDrifting ? Math.min(1, speedKph / 60) * 0.6 : 0;
    this.tireGain.gain.setTargetAtTime(scretchGain, now, 0.05);
    if (isDrifting) {
      // Shift bandpass based on speed (higher speed = higher pitch)
      this.tireFilter.frequency.setTargetAtTime(800 + speedKph * 8, now, 0.1);
    }

    // Nitro
    if (nitroActive !== this.nitroActive) {
      this.nitroActive = nitroActive;
      if (nitroActive) {
        this.nitroOsc.frequency.setValueAtTime(600, now);
        this.nitroOsc.frequency.linearRampToValueAtTime(1200, now + 0.4);
        this.nitroGain.gain.setTargetAtTime(0.35, now, 0.02);
      } else {
        this.nitroGain.gain.setTargetAtTime(0, now, 0.15);
      }
    }
  }

  // ── One-shot SFX ─────────────────────────────────────────────────────────

  playCollision(intensity: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400 + intensity * 800;

    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(Math.min(1, intensity) * 0.8, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.35);
  }

  playCheckpoint(): void {
    this._playTone(880, 0.12, 'sine', 0.4);
    setTimeout(() => this._playTone(1108, 0.12, 'sine', 0.35), 120);
  }

  playLapComplete(): void {
    const times = [0, 100, 200, 350];
    const freqs = [880, 1108, 1318, 1760];
    times.forEach((t, i) => setTimeout(() => this._playTone(freqs[i]!, 0.18, 'sine', 0.5), t));
  }

  playCountdown(n: number): void {
    const freq = n === 1 ? 660 : n === 2 ? 550 : 440;
    this._playTone(freq, 0.25, 'square', 0.5);
  }

  playGo(): void {
    this._playTone(880, 0.4, 'square', 0.7);
    setTimeout(() => this._playTone(1320, 0.3, 'square', 0.6), 100);
  }

  playUIClick(): void {
    this._playTone(1200, 0.04, 'square', 0.2, this.uiBus);
  }

  playUIHover(): void {
    this._playTone(800, 0.03, 'sine', 0.1, this.uiBus);
  }

  // ── Positional audio (remote vehicles) ───────────────────────────────────

  updateRemoteVehicle(id: string, rpm: number, x: number, y: number, z: number): void {
    if (!this.ctx) return;

    let slot = this.remoteSlots.get(id);
    if (!slot) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 80;
      panner.rolloffFactor = 2;

      const gainNode = this.ctx.createGain();
      gainNode.gain.value = 0.3;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 80;

      const shape = this.ctx.createWaveShaper();
      shape.curve = makeDistortionCurve(20) as Float32Array<ArrayBuffer>;

      osc.connect(shape);
      shape.connect(gainNode);
      gainNode.connect(panner);
      panner.connect(this.sfxBus);
      osc.start();

      slot = { panner, gainNode, osc };
      this.remoteSlots.set(id, slot);
    }

    slot.panner.positionX.setTargetAtTime(x, this.ctx.currentTime, 0.1);
    slot.panner.positionY.setTargetAtTime(y, this.ctx.currentTime, 0.1);
    slot.panner.positionZ.setTargetAtTime(z, this.ctx.currentTime, 0.1);
    const freq = Math.max(50, Math.min(400, rpm / 30));
    slot.osc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1);
  }

  removeRemoteVehicle(id: string): void {
    const slot = this.remoteSlots.get(id);
    if (slot) {
      slot.osc.stop();
      this.remoteSlots.delete(id);
    }
  }

  updateListenerPosition(x: number, y: number, z: number, forwardX: number, forwardZ: number): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    if (listener.positionX) {
      listener.positionX.setTargetAtTime(x, this.ctx.currentTime, 0.05);
      listener.positionY.setTargetAtTime(y, this.ctx.currentTime, 0.05);
      listener.positionZ.setTargetAtTime(z, this.ctx.currentTime, 0.05);
      listener.forwardX.setTargetAtTime(forwardX, this.ctx.currentTime, 0.05);
      listener.forwardY.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      listener.forwardZ.setTargetAtTime(forwardZ, this.ctx.currentTime, 0.05);
    }
  }

  // ── Music ducking ─────────────────────────────────────────────────────────

  duckMusic(duckToLevel = 0.05, durationMs = 3000): void {
    if (!this.ctx || this.musicDucking) return;
    this.musicDucking = true;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(duckToLevel, now, 0.1);
    setTimeout(() => {
      if (!this.ctx) return;
      this.musicBus.gain.setTargetAtTime(this.volumes.music, this.ctx.currentTime, 0.3);
      this.musicDucking = false;
    }, durationMs);
  }

  // ── Volume control ────────────────────────────────────────────────────────

  setVolume(bus: BusName, value: number): void {
    if (!this.ctx) { this.volumes[bus] = value; return; }
    (this.volumes as unknown as Record<string, number>)[bus] = value;
    const node = bus === 'master' ? this.masterGain
               : bus === 'engine' ? this.engineBus
               : bus === 'sfx'    ? this.sfxBus
               : bus === 'ui'     ? this.uiBus
               : this.musicBus;
    node.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  destroy(): void {
    try {
      this.tireSource?.stop();
      this.engOsc.forEach((o) => o.stop());
      this.musicOscs.forEach((o) => o.stop());
      this.nitroOsc.stop();
      this.remoteSlots.forEach((s) => s.osc.stop());
      this.remoteSlots.clear();
      this.ctx?.close();
    } catch { /* already stopped */ }
    this.ctx = null;
    this.initialized = false;
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  private _playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gain = 0.5,
    bus?: GainNode,
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(bus ?? this.uiBus);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }
}

// ── Utility: white noise buffer ───────────────────────────────────────────────

function makeWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const frameCount = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

// ── Utility: WaveShaper distortion curve ─────────────────────────────────────

function makeDistortionCurve(amount: number): Float32Array {
  const samples = 256;
  const curve = new Float32Array(samples);
  const k = amount;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((Math.PI + k) * x) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}
