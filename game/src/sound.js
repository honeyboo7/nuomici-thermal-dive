// Mochi Thermal Dive — tiny synthesized sound, no audio files.
// Wind follows airspeed; chimes mark rings and the slingshot.

let ctx = null;
let windGain = null;
let windFilter = null;

export function initSound() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 480;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    source.connect(windFilter).connect(windGain).connect(ctx.destination);
    source.start();
  } catch {
    ctx = null;
  }
}

export function windForSpeed(speed, flying) {
  if (!ctx || !windGain) return;
  const level = flying ? Math.min(0.16, Math.max(0, (speed - 90) / 2600)) : 0;
  windGain.gain.setTargetAtTime(level, ctx.currentTime, 0.12);
  windFilter.frequency.setTargetAtTime(320 + speed * 1.6, ctx.currentTime, 0.12);
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

export function ringChime(combo) {
  tone(660 + combo * 60, 0.28, "sine", 0.14);
  setTimeout(() => tone(990 + combo * 60, 0.34, "sine", 0.11), 70);
}

export function slingWhoosh() {
  tone(240, 0.7, "triangle", 0.16, 1180);
}

export function thermalHum() {
  tone(392, 0.5, "sine", 0.07, 587);
}

export function crashThud() {
  tone(120, 0.6, "triangle", 0.2, 46);
}

export function winFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.42, "triangle", 0.14), i * 130));
}
