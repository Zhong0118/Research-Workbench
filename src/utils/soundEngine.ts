import type { SoundMode } from '../domain/types';

/**
 * Zero-dependency procedural ambient sound synthesizer using Web Audio API.
 * Produces soft sculpted noise profiles for Sand (流沙细声), Rain (轻雨), and Deep (深海低频).
 */
class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private currentMode: SoundMode = 'off';

  /** WebKit 需要在一次用户手势里先解锁 AudioContext，之后由计时事件驱动播放才不会被静音 */
  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = this.ctx ?? new AudioCtx();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMode(mode: SoundMode): void {
    if (mode === this.currentMode) return;
    this.stop();
    this.currentMode = mode;
    if (mode === 'off') return;
    this.start(mode);
  }

  private start(mode: Exclude<SoundMode, 'off'>): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = this.ctx ?? new AudioCtx();
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Pink/Brown noise generator for pleasant non-harsh acoustic texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      if (mode === 'deep') {
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.8;
      } else {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * (mode === 'sand' ? 0.55 : 0.72);
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (mode === 'sand') {
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.75;
    } else if (mode === 'rain') {
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 260;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(mode === 'deep' ? 0.14 : 0.08, ctx.currentTime + 0.6);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.source = source;
    this.gain = gain;
  }

  stop(): void {
    if (this.gain && this.ctx) {
      try {
        this.gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.18);
      } catch {
        // ignore
      }
    }
    if (this.source) {
      const src = this.source;
      setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }, 200);
      this.source = null;
    }
    this.gain = null;
    this.currentMode = 'off';
  }
}

export const soundEngine = new AmbientSoundEngine();
