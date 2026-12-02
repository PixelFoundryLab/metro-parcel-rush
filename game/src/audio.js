// Sound, synthesized live with WebAudio: no audio files, no network. The context is
// created on the first gesture, so a headless screenshot run stays silent and never fails.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t = ctx.currentTime + when;
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(amp).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {
      // Sound is garnish: a failure here must never stop the game.
    }
  }

  return {
    /** Call from any user gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    pickup() {
      tone(880, 0.09, 'sine', 0.12);
      tone(1318, 0.1, 'sine', 0.08, 0.05);
    },
    express() {
      tone(1046, 0.09, 'triangle', 0.14);
      tone(1568, 0.12, 'triangle', 0.1, 0.06);
    },
    battery() {
      tone(659, 0.08, 'square', 0.06);
      tone(988, 0.12, 'square', 0.06, 0.07);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.16);
      tone(90, 0.3, 'sawtooth', 0.12, 0.05);
    },
    smash() {
      tone(220, 0.08, 'square', 0.12);
      tone(440, 0.1, 'square', 0.1, 0.04);
    },
    dash() {
      tone(330, 0.16, 'sine', 0.1);
      tone(660, 0.16, 'sine', 0.08, 0.08);
    },
    station() {
      tone(523, 0.12, 'triangle', 0.12);
      tone(659, 0.12, 'triangle', 0.12, 0.09);
      tone(784, 0.2, 'triangle', 0.12, 0.18);
    },
    over() {
      tone(392, 0.22, 'triangle', 0.12);
      tone(311, 0.22, 'triangle', 0.12, 0.18);
      tone(233, 0.4, 'triangle', 0.12, 0.36);
    },
  };
}
