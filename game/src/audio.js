// Sound, synthesised live with WebAudio — no audio files, no network.
// A soft thrust hum while burning, a ping while scanning, a two-note chime
// on a discovery, a low thud on a bump and a clunk on docking. The context
// is created on the first user gesture, so browsers never block it.

/**
 * @param {() => boolean} isMuted reads the world's mute flag on each call.
 */
export function createAudio(isMuted) {
  let ctx = null;
  let humOsc = null;
  let humGain = null;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  /** Unlock audio on a gesture; call from a key or click handler. */
  function unlock() {
    const c = ensureContext();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (isMuted()) return;
    const c = ensureContext();
    if (!c) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock,
    /** The discovery chime: two rising notes. */
    discovery() {
      tone(660, 0.22, 'sine', 0.16);
      tone(990, 0.4, 'sine', 0.14, 0.12);
    },
    /** A short ping, once per scan tick. */
    scanTick() {
      tone(1180, 0.07, 'sine', 0.07);
    },
    /** A low thud for a hull strike. */
    bump() {
      tone(90, 0.18, 'triangle', 0.22, 0, 45);
    },
    /** A warm clunk for docking, and a coin-like tick for ore. */
    dock() {
      tone(220, 0.12, 'triangle', 0.18);
      tone(330, 0.2, 'triangle', 0.14, 0.09);
    },
    ore() {
      tone(1450, 0.08, 'sine', 0.1);
    },
    /** A soft engine hum while the thruster burns; call every frame. */
    setThrust(on) {
      if (isMuted()) on = false;
      const c = ensureContext();
      if (!c) return;
      if (on && !humOsc) {
        humOsc = c.createOscillator();
        humGain = c.createGain();
        humOsc.type = 'sawtooth';
        humOsc.frequency.setValueAtTime(52, c.currentTime);
        humGain.gain.setValueAtTime(0, c.currentTime);
        humGain.gain.linearRampToValueAtTime(0.045, c.currentTime + 0.1);
        const filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(320, c.currentTime);
        humOsc.connect(filter);
        filter.connect(humGain);
        humGain.connect(c.destination);
        humOsc.start();
      } else if (!on && humOsc) {
        const osc = humOsc;
        const gain = humGain;
        humOsc = null;
        humGain = null;
        gain.gain.linearRampToValueAtTime(0, c.currentTime + 0.12);
        osc.stop(c.currentTime + 0.15);
      }
    },
  };
}
