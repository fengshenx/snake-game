// 运行时只播放包内预制音频；所有音效在构建前离线渲染为 44.1 kHz MP3。
const POOL_SIZE = 3;
const pools = new Map();
let muted = false;

function poolFor(name) {
  let pool = pools.get(name);
  if (!pool) {
    pool = [];
    pools.set(name, pool);
  }
  return pool;
}

export function play(name, delay = 0) {
  if (muted || !name) return;
  const start = () => {
    if (muted) return;
    const pool = poolFor(name);
    let audio = pool.find((item) => item.paused || item.ended);
    if (!audio) {
      if (pool.length < POOL_SIZE) {
        audio = new Audio();
        audio.preload = 'auto';
        pool.push(audio);
      } else {
        audio = pool.reduce((old, item) => (item.currentTime > old.currentTime ? item : old), pool[0]);
      }
    }
    try {
      audio.src = './assets/audio/' + name + '.mp3';
      audio.currentTime = 0;
      audio.volume = 0.9;
      const result = audio.play();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {}
  };
  if (delay > 0) setTimeout(start, delay);
  else start();
}

export function stopAll() {
  for (const pool of pools.values()) {
    for (const audio of pool) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
    }
  }
}

export function mute(value) {
  muted = !!value;
  if (muted) stopAll();
}

export function isMuted() {
  return muted;
}

export function ensureAudio() {}

export function beep(freq, duration, type = 'square', volume = 0.08, slideTo = null) {
  let name = 'beep_square';
  if (type === 'triangle') name = freq < 700 ? 'beep_tri_low' : 'beep_tri_high';
  else if (type === 'sawtooth') name = freq < 300 ? 'beep_saw_low' : 'beep_saw_high';
  else if (freq < 300) name = 'beep_square_low';
  play(name);
}
