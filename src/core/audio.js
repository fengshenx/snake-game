let muted = false;
let output = null;
export function mute(value) {
  muted = value;
  if (output) output.gain.setTargetAtTime(value ? 0 : 1, audioCtx.currentTime, 0.004);
}

export function soundOutput() {
  return muted ? null : output;
}
// WebAudio 合成音效（移植自 legacy，无外部音频文件）
let audioCtx = null;

export function beep(freq, duration, type = 'square', volume = 0.08, slideTo = null) {
  if (!audioCtx || muted) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(output);
  osc.start(t);
  osc.stop(t + duration);
}

export function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      audioCtx = new AC();
      output = audioCtx.createGain();
      output.gain.value = muted ? 0 : 1;
      output.connect(audioCtx.destination);
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
