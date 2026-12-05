// Synthesised sound: every effect and the music loop are built with the
// WebAudio API, so the game ships no audio files and makes no network
// request. All calls are safe before the first user gesture (the context
// stays suspended until then) and safe when audio is unavailable.

/** Notes of the quiet ambient loop, in Hz, one bar of drifting pad tones. */
const PAD_NOTES = [110.0, 164.81, 220.0, 261.63, 329.63, 220.0, 164.81, 130.81];
/** Seconds between pad notes. */
const PAD_STEP = 1.6;

export function createAudio() {
  let context = null;
  let master = null;
  let thrustGain = null;
  let thrustOsc = null;
  let musicTimer = 0;
  let musicIndex = 0;
  let muted = false;

  function ensureContext() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      startMusic();
    } catch {
      context = null;
    }
    return context;
  }

  /** Resume the context after a user gesture; safe to call any time. */
  function unlock() {
    const ctx = ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, duration, type, volume, when = 0) {
    if (!context || !master || muted) return;
    try {
      const start = context.currentTime + when;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    } catch {
      // A failed blip must never break the game loop.
    }
  }

  function startMusic() {
    if (!context) return;
    const playPadNote = () => {
      if (!context || muted) return;
      const freq = PAD_NOTES[musicIndex % PAD_NOTES.length];
      musicIndex += 1;
      tone(freq, PAD_STEP * 1.8, 'sine', 0.05);
      tone(freq * 1.5, PAD_STEP * 1.4, 'triangle', 0.025, 0.1);
    };
    musicTimer = window.setInterval(playPadNote, PAD_STEP * 1000);
  }

  return {
    unlock,
    /** Toggle all sound on or off. */
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Two-note ping while a scan runs. */
    scanTick() {
      tone(880, 0.12, 'sine', 0.08);
      tone(1320, 0.1, 'sine', 0.05, 0.08);
    },
    /** Rising chime when a scan reveals a site's riches. */
    scanDone() {
      tone(523.25, 0.25, 'sine', 0.12);
      tone(783.99, 0.3, 'sine', 0.12, 0.1);
      tone(1046.5, 0.4, 'sine', 0.1, 0.2);
    },
    /** Warm arpeggio when a site is surveyed and its cargo lands. */
    collect() {
      tone(392.0, 0.2, 'triangle', 0.14);
      tone(523.25, 0.2, 'triangle', 0.14, 0.09);
      tone(659.25, 0.35, 'triangle', 0.14, 0.18);
    },
    /** Low thud when the hull takes a hit. */
    thud() {
      tone(70, 0.3, 'sawtooth', 0.18);
      tone(55, 0.35, 'square', 0.1, 0.02);
    },
    /** Bright fanfare for the jump drive unlocking. */
    jumpUnlock() {
      [440, 554.37, 659.25, 880].forEach((freq, i) => tone(freq, 0.4, 'sine', 0.12, i * 0.12));
    },
    /** Whoosh for a jump-drive hop. */
    jump() {
      tone(180, 0.5, 'sawtooth', 0.1);
      tone(720, 0.4, 'sine', 0.1, 0.15);
    },
    /** Alarm swell when the solar flare warning starts. */
    flareAlarm() {
      tone(220, 0.5, 'square', 0.08);
      tone(220, 0.5, 'square', 0.08, 0.6);
    },
    /** Start the engine rumble while thrusting; stopThrust ends it. */
    startThrust() {
      const ctx = ensureContext();
      if (!ctx || !master || thrustOsc) return;
      try {
        thrustOsc = ctx.createOscillator();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 48;
        thrustGain = ctx.createGain();
        thrustGain.gain.value = 0.0;
        thrustGain.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 0.1);
        thrustOsc.connect(thrustGain);
        thrustGain.connect(master);
        thrustOsc.start();
      } catch {
        thrustOsc = null;
      }
    },
    stopThrust() {
      if (!thrustOsc || !context) return;
      try {
        const osc = thrustOsc;
        const gain = thrustGain;
        thrustOsc = null;
        thrustGain = null;
        gain.gain.linearRampToValueAtTime(0.0, context.currentTime + 0.1);
        osc.stop(context.currentTime + 0.15);
      } catch {
        // Already stopped.
      }
    },
  };
}
