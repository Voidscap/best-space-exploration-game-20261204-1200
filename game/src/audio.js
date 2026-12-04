// Synthesised sound for STARWARD — no audio files, only oscillators.
//
// A tiny WebAudio kit: a low engine hum that follows the throttle, a rising
// scan charge, a bright discovery chime, and a two-tone alarm. Everything is
// created lazily on the first user gesture (browsers refuse audio before
// one) and every failure is swallowed: the game must never break for sound.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.humOsc = null;
    this.humGain = null;
    this.enabled = true;
  }

  // Call from a click or keypress handler. Safe to call repeatedly.
  unlock() {
    if (this.ctx || typeof window === 'undefined') return;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startHum();
    } catch {
      this.ctx = null;
    }
  }

  startHum() {
    if (!this.ctx || this.humOsc) return;
    try {
      this.humOsc = this.ctx.createOscillator();
      this.humGain = this.ctx.createGain();
      this.humOsc.type = 'triangle';
      this.humOsc.frequency.value = 52;
      this.humGain.gain.value = 0.0;
      this.humOsc.connect(this.humGain);
      this.humGain.connect(this.master);
      this.humOsc.start();
    } catch {
      this.humOsc = null;
    }
  }

  // Throttle in [0, 1]: the hum swells and sharpens as the drive works.
  setThrust(level) {
    if (!this.ctx || !this.humGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const gain = 0.015 + level * 0.075;
    const freq = 52 + level * 26;
    try {
      this.humGain.gain.setTargetAtTime(gain, now, 0.08);
      this.humOsc.frequency.setTargetAtTime(freq, now, 0.08);
    } catch { /* a closing context is not worth an exception */ }
  }

  tone(freqFrom, freqTo, seconds, type, volume, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    try {
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), start + seconds);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc.stop(start + seconds + 0.05);
    } catch { /* see above */ }
  }

  // The scan array charging: a slow rising sweep for the charge duration.
  scanCharge(seconds) {
    this.tone(220, 880, seconds, 'sine', 0.12);
  }

  // A scan that slipped its lock: short falling buzz.
  scanLost() {
    this.tone(320, 140, 0.22, 'sawtooth', 0.07);
  }

  // Discovery: three notes stepping up, brighter for rarer finds.
  discovery(rarity) {
    const base = rarity === 'Exotic' ? 660 : rarity === 'Rare' ? 587 : 523;
    this.tone(base, base, 0.16, 'sine', 0.14);
    this.tone(base * 1.25, base * 1.25, 0.16, 'sine', 0.14, 0.11);
    this.tone(base * 1.5, base * 1.5, 0.3, 'sine', 0.15, 0.22);
    if (rarity === 'Exotic') this.tone(base * 2, base * 2, 0.42, 'triangle', 0.12, 0.34);
  }

  // Hull alarm: two blunt tones.
  alarm() {
    this.tone(196, 196, 0.18, 'square', 0.09);
    this.tone(196, 196, 0.24, 'square', 0.09, 0.22);
  }

  // A soft blip for button presses and panel changes.
  ui() {
    this.tone(740, 690, 0.07, 'sine', 0.06);
  }
}
