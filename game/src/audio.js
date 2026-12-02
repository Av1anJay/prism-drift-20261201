// Synthesised sound: no audio files, everything is oscillators and noise shaped
// at run time. The context is created lazily on the first user gesture (browsers
// refuse audio before one). A short bass pulse loops under play; effects are
// one-shot blips. M toggles mute. Every call is safe before unlock().

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let beat = 0;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, freq) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  function startMusic() {
    if (!ctx || musicTimer !== null) return;
    // A slow four-note bass figure in A minor, one note every 240 ms.
    const notes = [55, 55, 65.41, 49];
    musicTimer = setInterval(() => {
      if (muted) return;
      tone(notes[beat % notes.length], 0.22, 'triangle', 0.12);
      if (beat % 4 === 0) tone(220, 0.1, 'sine', 0.04);
      beat += 1;
    }, 240);
  }

  function stopMusic() {
    if (musicTimer !== null) clearInterval(musicTimer);
    musicTimer = null;
  }

  return {
    unlock,
    startMusic,
    stopMusic,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone(880, 0.07, 'square', 0.05, 320);
    },
    hit() {
      noise(0.12, 0.16, 1800);
      tone(180, 0.1, 'sawtooth', 0.08, 70);
    },
    explode(big) {
      noise(big ? 0.5 : 0.25, big ? 0.3 : 0.18, big ? 700 : 1100);
      tone(big ? 90 : 140, big ? 0.4 : 0.2, 'sine', 0.22, 40);
    },
    hurt() {
      tone(220, 0.25, 'sawtooth', 0.2, 55);
      noise(0.2, 0.2, 900);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.14);
      setTimeout(() => tone(990, 0.12, 'sine', 0.14), 60);
    },
    dash() {
      noise(0.14, 0.1, 2400);
    },
    graze() {
      tone(1560, 0.05, 'sine', 0.07, 1900);
    },
    wave() {
      tone(330, 0.14, 'triangle', 0.16);
      setTimeout(() => tone(440, 0.14, 'triangle', 0.16), 120);
      setTimeout(() => tone(660, 0.22, 'triangle', 0.16), 240);
    },
    over() {
      tone(392, 0.3, 'triangle', 0.18);
      setTimeout(() => tone(311, 0.3, 'triangle', 0.18), 260);
      setTimeout(() => tone(233, 0.55, 'triangle', 0.2), 520);
    },
  };
}
