/* South Indian Temple Music & Rhythm Engine
   Features: Tanpura Shruthi drone, Adi Tala (8-beat) Mridangam/Thavil percussion,
   Ilathalam brass cymbals, Temple Ghanta bell, Nadaswaram melody & Veena accents
   in auspicious Carnatic Raga Hamsadhwani.
   Plays a custom MP3 automatically if configured in siteData.heroAudio.src. */

// Carnatic Raga Hamsadhwani (S R2 G3 P N3 S') rooted at D (Kattai 2)
const NOTES = {
  D3: 146.83,
  A3: 220.0,
  D4: 293.66,
  E4: 329.63,
  Fs4: 369.99,
  A4: 440.0,
  Cs5: 554.37,
  D5: 587.33,
  E5: 659.25,
};

// 16-step melody cycle (2 cycles of 8-beat Adi Tala) — null holds/breathes
const NADASWARAM_MELODY = [
  NOTES.D4, null, NOTES.E4, NOTES.Fs4,
  NOTES.A4, null, NOTES.Fs4, NOTES.E4,
  NOTES.Fs4, NOTES.A4, NOTES.Cs5, null,
  NOTES.D5, null, NOTES.Cs5, NOTES.A4,

  NOTES.E5, null, NOTES.D5, NOTES.Cs5,
  NOTES.A4, NOTES.Fs4, NOTES.E4, null,
  NOTES.Fs4, NOTES.A4, NOTES.Cs5, NOTES.D5,
  NOTES.A4, NOTES.Fs4, NOTES.D4, null,
];

const STEP_MS = 380;

function createPercussionNoiseBuffer(ctx) {
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function createClassicalPlayer(audioSrc, targetVolume = 0.65) {
  let audioEl = null;
  let ctx = null;
  let master = null;
  let bus = null;
  let noiseBuf = null;
  let droneNodes = [];
  let rhythmTimer = null;
  let step = 0;
  let prevLeadFreq = NOTES.D4;
  let playing = false;
  let graphBuilt = false;

  const stopSynth = (closeContext = false) => {
    if (rhythmTimer) {
      clearInterval(rhythmTimer);
      rhythmTimer = null;
    }
    const stopAt = ctx ? ctx.currentTime + 0.22 : 0;
    if (ctx && master) {
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.06);
      } catch {
        // ignore teardown errors
      }
    }
    const nodesToStop = droneNodes;
    droneNodes = [];
    graphBuilt = false;

    nodesToStop.forEach((n) => {
      try {
        if (ctx) n.stop(stopAt);
        else n.stop();
      } catch {}
    });

    if (closeContext && ctx) {
      const closing = ctx;
      ctx = null;
      master = null;
      bus = null;
      noiseBuf = null;
      setTimeout(() => {
        try { closing.close(); } catch {}
      }, 260);
    }
  };

  // Thavil / Mridangam Bass "Thom / Dheem" (audible on laptop & phone speakers)
  const hitDrumBass = (accent = 1) => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const over = ctx.createOscillator();
    const gain = ctx.createGain();
    const oGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(168, now);
    osc.frequency.exponentialRampToValueAtTime(74, now + 0.14);

    over.type = 'triangle';
    over.frequency.setValueAtTime(320, now);
    over.frequency.exponentialRampToValueAtTime(148, now + 0.11);
    oGain.gain.value = 0.35;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.55 * accent, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    over.connect(oGain);
    oGain.connect(gain);
    gain.connect(bus);

    osc.start(now);
    over.start(now);
    osc.stop(now + 0.3);
    over.stop(now + 0.3);
  };

  // Thavil / Mridangam Right-head "Tha / Chapu"
  const hitDrumTreble = (accent = 1, pitch = 290) => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;

    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(pitch * 1.2, now);
    body.frequency.exponentialRampToValueAtTime(pitch, now + 0.065);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.32 * accent, now + 0.006);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    body.connect(bGain);
    bGain.connect(bus);
    body.start(now);
    body.stop(now + 0.16);

    if (noiseBuf) {
      const slap = ctx.createBufferSource();
      slap.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 1.6;
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, now);
      sGain.gain.linearRampToValueAtTime(0.22 * accent, now + 0.004);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      slap.connect(bp);
      bp.connect(sGain);
      sGain.connect(bus);
      slap.start(now);
      slap.stop(now + 0.09);
    }
  };

  // Ilathalam / Manjira (South Indian brass talam cymbals)
  const hitTalamCymbal = (accent = 1) => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;
    const partials = [2380, 3570, 4860];
    partials.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, now);
      const level = (0.11 / (idx + 1)) * accent;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(level, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 - idx * 0.025);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + 0.2);
    });
  };

  // Sacred Temple Ghanta (Brass Bell on Samam)
  const hitTempleBell = () => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;
    const harmonics = [
      { hz: 587.33, amp: 0.16, dur: 2.3 },
      { hz: 1174.66, amp: 0.085, dur: 1.7 },
      { hz: 1762.0, amp: 0.045, dur: 1.2 },
    ];
    harmonics.forEach((h) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(h.hz, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(h.amp, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + h.dur);
      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + h.dur + 0.05);
    });
  };

  // Carnatic Veena Pluck
  const playVeena = (freq) => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;
    const dur = 1.4;
    const osc = ctx.createOscillator();
    const h2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    h2.type = 'sine';
    h2.frequency.setValueAtTime(freq * 2, now);

    const h2Gain = ctx.createGain();
    h2Gain.gain.value = 0.3;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(650, now + dur);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.24, now + 0.016);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    h2.connect(h2Gain);
    h2Gain.connect(filter);
    filter.connect(env);
    env.connect(bus);

    osc.start(now);
    h2.start(now);
    osc.stop(now + dur + 0.04);
    h2.stop(now + dur + 0.04);
  };

  // Nadaswaram Lead (Warm double-reed temple wind with gamaka vibrato)
  const playNadaswaram = (freq, durSec = 0.68) => {
    if (!ctx || !bus || !playing) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const reedFilter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';

    const startHz = prevLeadFreq * 0.94 + freq * 0.06;
    osc1.frequency.setValueAtTime(startHz, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.075);
    osc2.frequency.setValueAtTime(startHz, now);
    osc2.frequency.exponentialRampToValueAtTime(freq, now + 0.075);
    prevLeadFreq = freq;

    vib.type = 'sine';
    vib.frequency.value = 5.4;
    vibGain.gain.setValueAtTime(0, now);
    vibGain.gain.linearRampToValueAtTime(freq * 0.011, now + 0.14);
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);
    vibGain.connect(osc2.frequency);

    reedFilter.type = 'lowpass';
    reedFilter.frequency.setValueAtTime(2100, now);
    reedFilter.Q.value = 2.2;

    const g1 = ctx.createGain();
    g1.gain.value = 0.5;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.055);
    env.gain.setValueAtTime(0.24, now + Math.max(0.08, durSec - 0.14));
    env.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(reedFilter);
    g2.connect(reedFilter);
    reedFilter.connect(env);
    env.connect(bus);

    osc1.start(now);
    osc2.start(now);
    vib.start(now);
    osc1.stop(now + durSec + 0.05);
    osc2.stop(now + durSec + 0.05);
    vib.stop(now + durSec + 0.05);
  };

  const runBeatStep = () => {
    if (!ctx || !bus || !playing) return;
    const talaBeat = step % 8;
    const melIdx = step % NADASWARAM_MELODY.length;

    if (talaBeat === 0) {
      hitDrumBass(1.1);
      hitDrumTreble(1.0, 290);
      hitTalamCymbal(1.1);
      if (step % 16 === 0) hitTempleBell();
    } else if (talaBeat === 1) {
      hitDrumTreble(0.65, 250);
    } else if (talaBeat === 2) {
      hitDrumTreble(0.9, 285);
      hitTalamCymbal(0.75);
    } else if (talaBeat === 3) {
      hitDrumTreble(0.75, 260);
    } else if (talaBeat === 4) {
      hitDrumBass(0.95);
      hitDrumTreble(0.95, 305);
      hitTalamCymbal(0.95);
    } else if (talaBeat === 5) {
      hitDrumTreble(0.7, 255);
    } else if (talaBeat === 6) {
      hitDrumBass(0.85);
      hitDrumTreble(0.85, 280);
      hitTalamCymbal(0.85);
    } else if (talaBeat === 7) {
      hitDrumTreble(0.8, 315);
    }

    const note = NADASWARAM_MELODY[melIdx];
    if (note) {
      const nextIsHold = NADASWARAM_MELODY[(melIdx + 1) % NADASWARAM_MELODY.length] === null;
      const dur = nextIsHold ? (STEP_MS * 1.85) / 1000 : (STEP_MS * 0.92) / 1000;
      playNadaswaram(note, dur);
      if (talaBeat === 0 || talaBeat === 3 || talaBeat === 4) {
        playVeena(note);
      }
    }

    step += 1;
  };

  const buildGraph = () => {
    if (!ctx || graphBuilt) return;
    graphBuilt = true;

    noiseBuf = createPercussionNoiseBuffer(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;

    master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(targetVolume, ctx.currentTime + 0.5);
    master.connect(comp);
    comp.connect(ctx.destination);

    bus = ctx.createGain();
    bus.gain.value = 1;
    const dry = ctx.createGain();
    dry.gain.value = 0.85;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.24;
    delayR.delayTime.value = 0.37;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.26;
    fbR.gain.value = 0.24;

    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1850;

    bus.connect(dry);
    dry.connect(master);

    bus.connect(delayL);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(damp);
    damp.connect(delayL);

    delayL.connect(wet);
    delayR.connect(wet);
    wet.connect(master);

    // Shruthi Box / Tanpura Drone (D3 - A3 - D4)
    const drones = [
      { hz: NOTES.D3, type: 'sawtooth', amp: 0.11 },
      { hz: NOTES.A3, type: 'triangle', amp: 0.09 },
      { hz: NOTES.D4, type: 'sine', amp: 0.08 },
    ];

    droneNodes = drones.flatMap((d, idx) => {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = d.type;
      osc.frequency.value = d.hz;
      filter.type = 'lowpass';
      filter.frequency.value = 480;

      g.gain.value = d.amp;
      lfo.type = 'sine';
      lfo.frequency.value = 0.14 + idx * 0.05;
      lfoGain.gain.value = d.amp * 0.2;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);

      osc.connect(filter);
      filter.connect(g);
      g.connect(bus);

      osc.start();
      lfo.start();
      return [osc, lfo];
    });
  };

  let startingPromise = null;
  let disposed = false;
  let opId = 0;

  const ensureAudioEl = () => {
    if (!audioSrc || disposed) return null;
    if (!audioEl) {
      audioEl = new Audio(audioSrc);
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.volume = targetVolume;
    }
    return audioEl;
  };

  const startSynth = async (fromGesture = false, myOp = opId) => {
    if (disposed || myOp !== opId) return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!ctx) ctx = new AudioCtx();

    if (ctx.state === 'suspended') {
      const waitMs = fromGesture || navigator.userActivation?.isActive ? 2000 : 80;
      try {
        await Promise.race([
          ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, waitMs)),
        ]);
      } catch {
        return false;
      }
    }

    if (disposed || myOp !== opId) {
      stopSynth(disposed);
      return false;
    }

    if (ctx.state !== 'running') {
      return false;
    }

    playing = true;
    buildGraph();
    step = 0;
    prevLeadFreq = NOTES.D4;
    runBeatStep();
    if (!rhythmTimer) {
      rhythmTimer = setInterval(runBeatStep, STEP_MS);
    }
    return true;
  };

  const start = async ({ fromGesture = false } = {}) => {
    if (disposed) return false;
    if (playing) return true;
    if (startingPromise) return startingPromise;

    const myOp = ++opId;

    startingPromise = (async () => {
      if (audioSrc) {
        try {
          const el = ensureAudioEl();
          if (!el || disposed || myOp !== opId) return false;
          el.volume = targetVolume;
          await el.play();
          if (disposed || myOp !== opId) {
            try { el.pause(); } catch {}
            return false;
          }
          playing = true;
          return true;
        } catch {
          return false;
        }
      }

      try {
        return await startSynth(fromGesture, myOp);
      } catch {
        playing = false;
        return false;
      }
    })();

    try {
      return await startingPromise;
    } finally {
      startingPromise = null;
    }
  };

  const stop = () => {
    opId += 1;
    playing = false;
    if (audioEl) {
      try {
        audioEl.pause();
      } catch {}
    }
    stopSynth(false);
  };

  const dispose = () => {
    disposed = true;
    opId += 1;
    playing = false;
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch {}
      audioEl = null;
    }
    stopSynth(true);
  };

  return {
    start,
    stop,
    dispose,
    isPlaying: () => playing,
  };
}
