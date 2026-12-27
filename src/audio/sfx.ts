// =========================================================================
// src/audio/sfx.ts — Zero-Asset Web Audio API Synthesizer
// =========================================================================

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private qcHumOsc: OscillatorNode | null = null;
  private qcHumGain: GainNode | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.qcHumOsc = this.ctx.createOscillator();
      this.qcHumGain = this.ctx.createGain();
      this.qcHumOsc.type = 'sine';
      this.qcHumOsc.frequency.value = 62;
      this.qcHumGain.gain.value = 0;
      this.qcHumOsc.connect(this.qcHumGain);
      this.qcHumGain.connect(this.ctx.destination);
      this.qcHumOsc.start();
    } catch {
      // Silently ignore if audio context is blocked
    }
  }

  public setMute(mute: boolean, inQuantumZone = false): void {
    this.muted = mute;
    this.updateQcHum(inQuantumZone);
  }

  public updateQcHum(active: boolean): void {
    if (!this.qcHumGain || !this.ctx) return;
    const target = !this.muted && active ? 0.028 : 0;
    try {
      this.qcHumGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    } catch {
      // Ignore timing errors
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.06, slideTo?: number): void {
    if (this.muted || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Ignore
    }
  }

  public chop(): void    { this.tone(150, 0.09, 'triangle', 0.08, 70); }
  public clink(): void   { this.tone(920, 0.08, 'sine', 0.05, 1320); this.tone(640, 0.06, 'square', 0.025); }
  public place(): void   { this.tone(110, 0.12, 'triangle', 0.1, 55); }
  public quick(): void   { this.tone(520, 0.07, 'sine', 0.06, 780); }
  public hammer(): void  { this.tone(190, 0.07, 'square', 0.04, 95); this.tone(420, 0.05, 'triangle', 0.03, 220); }
  public ding(): void    { this.tone(880, 0.16, 'sine', 0.055); setTimeout(() => this.tone(1174, 0.22, 'sine', 0.05), 75); }
  public shuttle(): void {
    [261.6, 329.6, 392.0, 523.2].forEach((f, i) => setTimeout(() => this.tone(f, 0.28, 'triangle', 0.05), i * 80));
  }
}

export const SFX = new SoundEngine();