// Mochi Thermal Dive — input, screens and the main loop.
// Screenshots stage real flights: an autopilot flies the same physics
// a player does, so every number in a shot was actually flown to.

import { SKIES, AIRCRAFT } from "./data.js";
import { newFlight, stepFlight, clamp } from "./engine.js";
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

// Autopilot used only to stage screenshots through real physics. It flies
// like a combo-chasing player: ring line first (a miss resets the combo),
// gentle dive to charge inside a thermal, pull up to fire the slingshot,
// low cruise throttle plus boost bursts to save fuel for the long route.
function autopilotInput(s) {
  // final approach: goal banked and runway in range — line up on the
  // centre line, glide down the slope, bleed speed for the touchdown
  const toRunway = s.course.finishAt - s.distance;
  if (s.peakAlt >= s.sky.goalAlt && toRunway < 4300) {
    const targetAlt = clamp(toRunway * 0.055, 140, 560);
    const wantVs = clamp((targetAlt - s.alt) * 0.22, -44, 14);
    let pitch = clamp(wantVs / 40, -0.8, 0.6);
    if (s.speed > 245 && s.alt < targetAlt + 120) pitch = Math.max(pitch, 0.25);
    if (s.speed < 150) pitch = Math.min(pitch, -0.2);
    return {
      pitch,
      bank: clamp(-s.lateral / 110, -1, 1),
      throttleDelta: s.speed > 205 ? -0.9 : s.speed < 165 ? 0.9 : 0,
      boost: false,
    };
  }
  const ring = s.course.gates.find(
    (g) => g.kind === "ring" && g.passed === null && g.at > s.distance - 30);
  let pitch = 0.2;
  let bank = 0;
  if (s.inThermal) {
    pitch = s.charge < 75 ? -0.15 : 0.95;
    bank = clamp((s.inThermal.lateral - s.lateral) / 90, -1, 1);
  } else if (ring) {
    const ahead = Math.max(60, ring.at - s.distance);
    const ttg = ahead / Math.max(30, s.speed / 3.6);
    const wantVs = clamp((ring.alt - 80 - s.alt) / Math.max(1.2, ttg * 0.55), -62, 62);
    pitch = clamp(wantVs / 40, -1, 1);
    const wantLatV = clamp((ring.lateral - s.lateral) / Math.max(1.0, ttg * 0.55), -60, 60);
    bank = clamp(wantLatV / 62, -1, 1);
    if (s.speed < 175) pitch = Math.min(pitch, -0.25);
    if (s.speed > 400) pitch = Math.max(pitch, 0.3);
  }
  if (s.alt < 360) pitch = 0.95;
  const throttleTarget = s.time < 8 ? 1.0 : 0.1;
  const throttleDelta = s.throttle < throttleTarget ? 0.9
    : s.throttle > throttleTarget + 0.05 ? -0.9 : 0;
  const boost = s.energy > 45 && !s.inThermal && s.sling <= 0 && s.speed < 330;
  return { pitch, bank, throttleDelta, boost };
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
    // second sky on purpose: Mint Glacier teal vs the cover's pink bay,
    // so the set proves the six skies really look different
    drawTitle(ctx, 4, 0, 3.4);
  } else if (name === "routes") {
    drawRoutes(ctx, 0);
  } else if (name === "dive") {
    // Search the real autopilot trajectory for the burst cover frame:
    // slingshot just fired at a high real combo, rings banked, altitude
    // closing on the goal, big ring ahead, fuel and hull healthy.
    let best = { score: -1e9, seconds: 20 };
    for (let seconds = 8; seconds < 130; seconds += 0.1) {
      const probe = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), seconds);
      if (probe.phase !== "flying") break;
      const freshSling = probe.sling > 0 && probe.message.startsWith("SLINGSHOT") &&
        probe.time - probe.messageAt < 2.55;
      if (!freshSling || probe.fuel < 36 || probe.hull < 95 || probe.speed < 210) continue;
      const ringAhead = probe.course.gates.find(
        (g) => g.kind === "ring" && g.passed === null && g.at > probe.distance);
      let score = probe.slingCombo * 34 + probe.ringsHit * 9 + probe.slingCharge / 7;
      score += probe.alt >= 1500 ? 44 : probe.alt >= 1400 ? 32
        : probe.alt >= 1300 ? 21 : probe.alt >= 1200 ? 12 : probe.alt >= 1100 ? 5 : 0;
      if (ringAhead) {
        const ahead = ringAhead.at - probe.distance;
        if (ahead > 480 && ahead < 1250) score += 10 - Math.abs(ahead - 780) / 120;
        else if (ahead <= 480) score -= 12;
        else score -= 6;
        if (Math.abs(ringAhead.alt - probe.alt) < 340) score += 2;
      } else score -= 6;
      if (probe.fuel < 45) score -= (45 - probe.fuel) * 0.7;
      if (Math.abs(probe.bank) < 0.65) score += 2;
      if (probe.pitch > -0.1) score += 2; // burst reads nose-up
      score += Math.min(8, probe.score / 800);
      score += Math.min(6, probe.distance / 1400); // later = nearer the runway, final-approach feel
      if (score > best.score) best = { score, seconds };
    }
    const s = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), best.seconds);
    state = s;
    drawFlight(ctx, s);
    window.__shotState = { alt: Math.round(s.alt), goal: s.sky.goalAlt, score: s.score,
      rings: s.ringsHit, combo: s.combo, slingCombo: s.slingCombo,
      slingCharge: s.slingCharge, speed: Math.round(s.speed),
      heading: Math.round(s.heading), fuel: Math.round(s.fuel),
      hull: Math.round(s.hull), message: s.message,
      phase: s.phase, atSeconds: best.seconds, inThermal: !!s.inThermal, sling: s.sling > 0 };
  } else if (name === "endings") {
    const won = flySeconds(newFlight(SKIES[0], AIRCRAFT[0]), 240);
    const lost = newFlight(SKIES[5], AIRCRAFT[0]);
    flySeconds(lost, 60, () => ({ pitch: -1, bank: 0.4, throttleDelta: 0, boost: false }));
    drawEndingsPair(ctx, won, lost);
    window.__shotState = { won: won.phase, lost: lost.phase, score: won.score,
      peakAlt: Math.round(won.peakAlt), rings: won.ringsHit,
      landing: won.landing, approach: won.approach };
  } else {
    drawTitle(ctx, 0, 0, 3.4);
  }
  window.__shotReady = true;
}

const shot = new URLSearchParams(location.search).get("shot");
if (shot) stageShot(shot);
else requestAnimationFrame(frame);
