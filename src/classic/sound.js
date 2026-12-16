import { soundOutput } from '../core/audio.js';

let noise, mix;
export function resetSound() {
  if (!mix) return;
  const { currentTime } = mix.context;
  mix.gain.setTargetAtTime(0, currentTime, 0.004);
  const old = mix;
  setTimeout(() => old.disconnect(), 50);
  mix = null;
}

// Schedule every layer on the same audio clock, including the impact after a swing.
function play(score) {
  const output = soundOutput();
  if (!output) return;
  const ctx = output.context;
  if (!mix) {
    mix = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 6;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.002;
    mix.connect(limiter).connect(output);
  }
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const now = ctx.currentTime;
  function voice(delay, duration, hz, end, volume, type = 'sine', attack = 0.004) {
    const t = now + delay;
    const isNoise = type === 'noise';
    const source = isNoise ? ctx.createBufferSource() : ctx.createOscillator();
    const timbre = isNoise ? ctx.createBiquadFilter() : source;
    if (isNoise) {
      source.buffer = noise;
      timbre.type = 'bandpass';
      source.connect(timbre);
    } else source.type = type;
    timbre.frequency.setValueAtTime(hz, t);
    timbre.frequency.exponentialRampToValueAtTime(end, t + duration);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    timbre.connect(amp).connect(mix);
    source.start(t);
    source.stop(t + duration);
  }
  function chime(delay, pitches, gap = 0.066) {
    pitches.forEach((hz, i) => {
      const t = delay + i * gap;
      voice(t, 0.32, hz, hz, 0.12, 'triangle');
      voice(t, 0.16, hz * 2.01, hz * 2, 0.042);
    });
  }
  score(voice, chime);
}

const notes = [523, 587, 659, 784, 880, 1047, 1175, 1319];
export function pickupSound(items, combo, pulled, delay) {
  play((voice, chime) => {
    const hit = delay / 1000;
    if (pulled) {
      voice(0, hit + 0.08, 380, 3900, 0.23, 'noise', hit * 0.7);
      voice(0, hit + 0.05, 210, 1350, 0.085, 'sine', hit * 0.6);
      voice(0, hit + 0.04, 215, 1410, 0.065, 'sine', hit * 0.6);
    }
    const has = (type) => items.some((item) => item.type === type);
    if (has('fruit') || has('golden')) {
      // Crisp skin, a softer second crunch and a pitched, rounded bite.
      voice(hit, 0.079, 5100, 1200, 0.47, 'noise', 0.001);
      voice(hit + 0.027, 0.1, 2900, 420, 0.38, 'noise');
      voice(hit, 0.15, 360, 86, 0.21);
      if (has('golden')) chime(hit + 0.035, [784, 988, 1175, 1568]);
      else {
        const pitch = notes[Math.min(combo - 1, notes.length - 1)];
        chime(hit + 0.038, combo > 1 ? [pitch, pitch * 1.5] : [pitch]);
      }
    }
    if (has('shield')) chime(hit, [440, 659, 880]);
    if (has('double')) chime(hit, [659, 831, 988, 1319], 0.045);
    if (has('slow')) voice(hit, 0.44, 950, 190, 0.17, 'triangle');
    if (has('magnet') || has('axe')) {
      voice(hit, 0.15, 1500, 320, 0.23, 'noise');
      chime(hit, has('axe') ? [330, 660] : [587, 880, 1175]);
    }
  });
}

export const IMPACT_MS = 92;
export function smashSound() {
  const hit = IMPACT_MS / 1000;
  play((voice) => {
    voice(0, 0.15, 510, 5600, 0.32, 'noise', 0.072);
    voice(hit, 0.29, 174, 48, 0.38);
    voice(hit, 0.19, 3800, 230, 0.67, 'noise', 0.001);
    voice(hit, 0.27, 1530, 1380, 0.085, 'triangle');
    for (let i = 0; i < 5; i++) {
      const t = hit + 0.055 + i * 0.047;
      voice(t, 0.095, 820 + i * 417, 400, 0.25 / (1 + i * 0.4), 'noise');
      voice(t, 0.085, 320 + i * 76, 95, 0.075, 'triangle');
    }
  });
}

export function cue(name) {
  play((voice, chime) => {
    if (name === 'trial') {
      voice(0, 0.42, 230, 118, 0.2, 'triangle');
      chime(0.02, [494, 370], 0.09);
    }
    if (name === 'warning') for (const t of [0, 0.16]) voice(t, 0.13, 980, 690, 0.1, 'triangle');
    if (name === 'safe') chime(0, [659, 988], 0.055);
    if (name === 'pop') voice(0, 0.12, 520, 115, 0.12, 'triangle');
    if (name === 'heartbeat') {
      voice(0, 0.24, 110, 47, 0.24);
      voice(0.21, 0.21, 98, 53, 0.18);
    }
    if (name === 'hurt') {
      voice(0, 0.3, 300, 46, 0.25, 'triangle');
      voice(0.02, 0.23, 1900, 140, 0.31, 'noise');
    }
    if (name === 'revive') chime(0, [392, 523, 659, 784, 1047, 1568], 0.075);
    if (name === 'chest') chime(0, [988, 1319, 1976], 0.08);
    if (name === 'heal') chime(0, [659, 880, 1319]);
    if (name === 'soul') {
      voice(0, 0.75, 330, 65, 0.22, 'triangle');
      chime(0, [784, 659, 494, 330], 0.12);
    }
    if (name === 'volt') {
      for (const j of [0, 0.045, 0.16]) voice(j, 0.15, 8200, 310, 0.27, 'noise');
      voice(0.06, 0.49, 140, 33, 0.21);
    }
    if (name === 'pull') {
      voice(0, 0.6, 130, 880, 0.15, 'sine', 0.18);
      voice(0.02, 0.53, 134, 890, 0.105, 'triangle', 0.17);
    }
    if (name === 'crush')
      for (const t of [0, 0.16, 0.24]) {
        voice(t, 0.2, 160, 40, 0.18);
        voice(t, 0.17, 1550, 115, 0.28, 'noise');
      }
    if (name === 'fire') {
      voice(0, 0.45, 150, 3200, 0.4, 'noise', 0.14);
      voice(0.1, 0.35, 2850, 120, 0.36, 'noise');
    }
    if (name === 'bolt') {
      voice(0, 0.14, 7500, 650, 0.24, 'noise');
      voice(0.02, 0.13, 1280, 140, 0.057, 'sawtooth');
    }
    if (name === 'rumble') {
      voice(0, 0.23, 147, 45, 0.24);
      voice(0, 0.19, 1500, 180, 0.34, 'noise');
    }
    if (name === 'event') chime(0, [523, 784, 1047], 0.055);
    if (name === 'rage') {
      voice(0, 0.41, 135, 1800, 0.24, 'noise', 0.19);
      chime(0, [330, 494, 659, 988, 1319], 0.055);
    }
    if (name === 'start') chime(0, [392, 523, 784]);
    if (name === 'record') chime(0, [659, 784, 1047, 1319, 1568], 0.09);
    if (name === 'over') {
      voice(0, 0.34, 200, 53, 0.24);
      chime(0, [392, 330, 262, 196], 0.094);
    }
    if (name === 'shield') {
      voice(0, 0.26, 4200, 500, 0.32, 'noise');
      chime(0, [1319, 1047, 784], 0.048);
    }
  });
}
