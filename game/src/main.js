// Mochi Thermal Dive — input, screens and the main loop.
// Screenshots stage real flights: an autopilot flies the same physics
// a player does, so every number in a shot was actually flown to.

import { SKIES, AIRCRAFT } from "./data.js";
import { newFlight, stepFlight, nextGate, clamp } from "./engine.js";
import { drawFlight, drawTitle, drawRoutes, drawEnding, drawEndingsPair, W, H } from "./render.js";
import { initSound, windForSpeed, ringChime, slingWhoosh, thermalHum, crashThud, winFanfare } from "./sound.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W;
canvas.height = H;

let screen = "title";           // title | routes | flying | ending
let skyIndex = 0;
let planeIndex = 0;
let state = null;
let clock = 0;
const keys = new Set();
let seenEvents = 0;

function startFlight() {
  state = newFlight(SKIES[skyIndex], AIRCRAFT[planeIndex]);
  seenEvents = 0;
  screen = "flying";
}

function readInput() {
  const pitch = (keys.has("arrowup") || keys.has("w") ? 1 : 0) +
    (keys.has("arrowdown") || keys.has("s") ? -1 : 0);
  const bank = (keys.has("arrowright") || keys.has("d") ? 1 : 0) +
    (keys.has("arrowleft") || keys.has("a") ? -1 : 0);
  return {
    pitch, bank,
    throttleDelta: (keys.has("shift") ? 0.9 : 0) + (keys.has("control") ? -0.9 : 0),
    boost: keys.has(" "),
  };
}

// Autopilot used only to stage screenshots through real physics:
// steer for the next gate, dive inside thermals, pull up to slingshot.
function autopilotInput(s) {
  const gate = nextGate(s);
  let pitch = 0.25;
  let bank = 0;
  if (s.inThermal) {
    pitch = s.charge < 62 ? -0.55 : 0.9;
    bank = clamp((s.inThermal.lateral - s.lateral) / 90, -1, 1);
  } else if (gate) {
    bank = clamp((gate.lateral - s.lateral) / 110, -1, 1);
    pitch = clamp((gate.alt - s.alt) / 260, -1, 1);
    if (s.speed < 150) pitch = Math.min(pitch, -0.2);
  }
  if (s.alt < 380) pitch = 0.9;
  return { pitch, bank, throttleDelta: s.throttle < 0.8 ? 0.6 : 0, boost: false };
}

function flySeconds(s, seconds, pilot = autopilotInput) {
  const dt = 1 / 60;
  for (let t = 0; t < seconds && s.phase === "flying"; t += dt) {
    stepFlight(s, pilot(s), dt);
  }
  return s;
}

function reactToEvents() {
  if (!state) return;
  for (; seenEvents < state.events.length; seenEvents++) {
    const e = state.events[seenEvents];
    if (e.startsWith("RING +")) ringChime(state.combo);
    else if (e.startsWith("SLINGSHOT")) slingWhoosh();
    else if (e.includes("THERMAL")) thermalHum();
    else if (e === "MISSION COMPLETE") winFanfare();
    else if (e === "FLIGHT OVER") crashThud();
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (screen === "flying" && state) {
    stepFlight(state, readInput(), dt);
    reactToEvents();
    windForSpeed(state.speed, state.phase === "flying");
    if (state.phase !== "flying") screen = "ending";
    drawFlight(ctx, state);
  } else if (screen === "ending" && state) {
    windForSpeed(0, false);
    drawEnding(ctx, state, state.phase === "won");
  } else if (screen === "routes") {
    drawRoutes(ctx, skyIndex);
  } else {
    drawTitle(ctx, skyIndex, planeIndex, clock);
  }
  requestAnimationFrame(frame);
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  initSound();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  if (screen === "title") {
    if (key === "arrowleft") skyIndex = (skyIndex + SKIES.length - 1) % SKIES.length;
    if (key === "arrowright") skyIndex = (skyIndex + 1) % SKIES.length;
    if (key === "a") planeIndex = (planeIndex + AIRCRAFT.length - 1) % AIRCRAFT.length;
    if (key === "d") planeIndex = (planeIndex + 1) % AIRCRAFT.length;
    if (key === "r") screen = "routes";
    if (key === "enter") startFlight();
  } else if (screen === "routes") {
    if (key === "arrowleft") skyIndex = (skyIndex + SKIES.length - 1) % SKIES.length;
    if (key === "arrowright") skyIndex = (skyIndex + 1) % SKIES.length;
    if (key === "enter") startFlight();
    if (key === "t") screen = "title";
  } else if (screen === "flying") {
    if (key === "t") screen = "title";
    if (key === "r") screen = "routes";
  } else if (screen === "ending") {
    if (key === "enter") startFlight();
    if (key === "r") screen = "routes";
    if (key === "t") screen = "title";
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

// Mouse steering: hold and drag toward where you want to go.
let mouse = null;
canvas.addEventListener("pointerdown", (e) => { initSound(); mouse = { x: e.clientX, y: e.clientY }; });
window.addEventListener("pointerup", () => { mouse = null; keys.delete("mousebank"); });
canvas.addEventListener("pointermove", (e) => {
  if (!mouse || screen !== "flying") return;
  const dx = e.clientX - mouse.x;
  const dy = e.clientY - mouse.y;
  if (dx > 24) keys.add("arrowright"); else keys.delete("arrowright");
  if (dx < -24) keys.add("arrowleft"); else keys.delete("arrowleft");
  if (dy < -24) keys.add("arrowup"); else keys.delete("arrowup");
  if (dy > 24) keys.add("arrowdown"); else keys.delete("arrowdown");
});

// --- screenshot staging (?shot=...) ---------------------------------------
function stageShot(name) {
  if (name === "title") {
    drawTitle(ctx, 0, 0, 3.4);
  } else if (name === "routes") {
    drawRoutes(ctx, 0);
  } else if (name === "dive") {
    // Search the real autopilot trajectory for the clearest cover frame:
    // inside (or just fired out of) a gold thermal, a ring ahead, high up.
    let best = { score: -1, seconds: 20 };
    for (let seconds = 8; seconds < 110; seconds += 0.25) {
      const probe = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), seconds);
      if (probe.phase !== "flying") break;
      const gate = nextGate(probe);
      const ringAhead = probe.course.gates.find(
        (g) => g.kind === "ring" && g.passed === null && g.at > probe.distance);
      let score = probe.alt / 500;
      if (probe.inThermal) score += 4 + probe.charge / 40;
      if (probe.inThermal && probe.inThermal.thermal.id === "gold") score += 3;
      if (probe.sling > 0) score += 4;
      if (Math.abs(probe.bank) < 0.55) score += 1.5;
      const fresh = probe.time - probe.messageAt < 2.6;
      if (fresh && !probe.message.startsWith("SLINGSHOT")) score -= 14;
      if (probe.inThermal && probe.inThermal.thermal.id !== "gold") score -= 3;
      if (ringAhead) {
        const ahead = ringAhead.at - probe.distance;
        if (ahead > 760 && ahead < 1400) score += 4 - Math.abs(ahead - 1050) / 400;
        if (ahead <= 760) score -= 16;
        if (Math.abs(ringAhead.lateral - probe.lateral) > 60) score += 1;
      }
      if (gate && gate.kind === "thermal" && gate.at - probe.distance < 700) score += 1.5;
      if (probe.ringsHit > 0) score += 3 + probe.ringsHit * 2;
      if (probe.score > 0) score += 2;
      if (probe.combo > 1) score += 1.5;
      if (probe.alt > 1050) score += 2;
      if (probe.fuel < 35 || probe.hull < 88) score -= 24;
      if (probe.message.includes("MISSED")) score -= 8;
      if (seconds > 58) score -= (seconds - 58) / 12;
      if (score > best.score) best = { score, seconds };
    }
    const s = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), best.seconds);
    state = s;
    drawFlight(ctx, s);
    window.__shotState = { alt: Math.round(s.alt), score: s.score, rings: s.ringsHit,
      phase: s.phase, atSeconds: best.seconds, inThermal: !!s.inThermal, sling: s.sling > 0 };
  } else if (name === "endings") {
    const won = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), 240);
    const lost = newFlight(SKIES[5], AIRCRAFT[0]);
    flySeconds(lost, 60, () => ({ pitch: -1, bank: 0.4, throttleDelta: 0, boost: false }));
    drawEndingsPair(ctx, won, lost);
    window.__shotState = { won: won.phase, lost: lost.phase, score: won.score };
  } else {
    drawTitle(ctx, 0, 0, 3.4);
  }
  window.__shotReady = true;
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(shot);
else requestAnimationFrame(frame);
