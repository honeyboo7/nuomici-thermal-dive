// Mochi Thermal Dive — flight physics and mission rules.
// Pure state stepping: no canvas, no DOM, so logic tests can fly it headless.

import { buildCourse } from "./data.js";

export const STALL_SPEED = 92;      // km/h
export const REDLINE_SPEED = 430;   // km/h
export const CEILING = 3200;        // metres

export function newFlight(sky, aircraft, seed = 20261219) {
  const course = buildCourse(sky, seed + sky.goalAlt);
  return {
    sky, aircraft, course,
    phase: "flying",            // flying | won | crashed | stranded
    time: 0,
    distance: 0,                // metres along the route
    lateral: 0,                 // metres from centre line
    alt: 620,                   // metres
    speed: 185,                 // km/h
    heading: 42,                // degrees
    pitch: 0,                   // -1 dive .. 1 climb
    bank: 0,                    // -1 left .. 1 right
    throttle: 0.55,             // 0..1
    vspeed: 0,                  // m/s
    fuel: aircraft.tank,
    hull: 100,
    energy: 30,                 // slingshot charge 0..100
    charge: 0,                  // charge gathered inside current thermal
    inThermal: null,
    sling: 0,                   // seconds of slingshot boost left
    slingGain: 0,               // metres gained by the last slingshot
    slingCombo: 1,              // combo multiplier the last slingshot scored at
    slingCharge: 0,             // charge the last slingshot fired with
    peakAlt: 620,
    approach: false,            // goal banked, lining up on the runway
    landing: null,              // { grade, points, quality } once judged
    score: 0,
    combo: 1,
    ringsHit: 0,
    ringsMissed: 0,
    thermalsUsed: 0,
    message: "",
    messageAt: -9,
    events: [],
  };
}

function say(state, text) {
  state.message = text;
  state.messageAt = state.time;
  state.events.push(text);
}

// input: { pitch:-1..1, bank:-1..1, throttleDelta, boost:boolean }
export function stepFlight(state, input, dt) {
  if (state.phase !== "flying") return state;
  const sky = state.sky;
  const plane = state.aircraft;
  state.time += dt;

  // --- controls ease toward the pilot's hands -----------------------------
  const ease = Math.min(1, dt * 3.2);
  state.pitch += (clamp(input.pitch, -1, 1) - state.pitch) * ease;
  state.bank += (clamp(input.bank, -1, 1) - state.bank) * ease;
  state.throttle = clamp(state.throttle + (input.throttleDelta || 0) * dt, 0, 1);

  // --- airspeed: engine pulls, gravity trades, drag bleeds ----------------
  const enginePull = state.fuel > 0 ? state.throttle * 46 : 0;
  const gravityTrade = -state.pitch * 44;          // dive gains, climb spends
  const drag = (state.speed - 150) * 0.16;
  state.speed = clamp(state.speed + (enginePull + gravityTrade - drag) * dt, 40, 520);

  // --- vertical speed ------------------------------------------------------
  const liftFromSpeed = clamp((state.speed - STALL_SPEED) / 130, -1, 1.6);
  let vs = state.pitch * 44 * plane.climb * Math.max(0.15, liftFromSpeed);
  if (state.speed < STALL_SPEED) vs -= (STALL_SPEED - state.speed) * 0.55; // stall sink
  if (state.sling > 0) {
    state.sling -= dt;
    vs += 38 + state.energy * 0.26;
    state.slingGain += Math.max(0, vs) * dt;
  }

  // --- thermals: real lift while inside, charge for the slingshot ---------
  const thermal = thermalAt(state);
  if (thermal && !state.inThermal) {
    state.inThermal = thermal;
    state.charge = 0;
    say(state, thermal.thermal.name.toUpperCase() + " — DIVE TO CHARGE");
  }
  if (thermal) {
    const diveBonus = 1 + Math.max(0, -state.pitch) * 1.6 + Math.max(0, state.speed - 220) / 160;
    vs += thermal.thermal.lift;
    state.charge = Math.min(100, state.charge + dt * 34 * thermal.thermal.charge * diveBonus);
    state.energy = Math.min(100, state.energy + dt * 9 * thermal.thermal.charge);
  } else if (state.inThermal) {
    // Leaving a charged thermal while pulling up fires the slingshot.
    if (state.charge >= 22 && state.pitch > -0.15) {
      state.sling = 1.1 + state.charge / 55;
      state.slingGain = 0;
      state.slingCombo = state.combo;
      state.slingCharge = Math.round(state.charge);
      state.score += Math.round(state.charge * 4 * state.combo);
      say(state, "SLINGSHOT +" + Math.round(state.charge * 3.2) + " m");
    }
    if (!state.inThermal.used) {
      state.inThermal.used = true;
      state.thermalsUsed += 1;
    }
    state.inThermal = null;
    state.charge = 0;
  }
  vs = clamp(vs, -78, 72);
  state.vspeed = vs;
  state.alt = clamp(state.alt + vs * dt, 0, CEILING);
  state.peakAlt = Math.max(state.peakAlt, state.alt);

  // --- heading, lateral drift, wind ---------------------------------------
  state.heading = (state.heading + state.bank * 26 * plane.grip * dt + 360) % 360;
  state.lateral += (state.bank * 62 * plane.grip + sky.wind * Math.sin(state.time / 7)) * dt;
  state.lateral = clamp(state.lateral, -420, 420);

  // --- travel + gates ------------------------------------------------------
  const before = state.distance;
  state.distance += (state.speed / 3.6) * dt;
  for (const gate of state.course.gates) {
    if (gate.kind !== "ring" || gate.passed !== null) continue;
    if (before < gate.at && state.distance >= gate.at) judgeRing(state, gate);
  }

  // --- fuel, hull, boost ---------------------------------------------------
  if (state.fuel > 0) state.fuel = Math.max(0, state.fuel - dt * (0.55 + state.throttle * 1.5));
  if (input.boost && state.energy > 1) {
    const burn = Math.min(state.energy, dt * 34);
    state.energy -= burn;
    state.speed = clamp(state.speed + burn * 1.15, 40, 520);
    state.vspeed += 6;
  }
  if (state.speed > REDLINE_SPEED) {
    state.hull -= dt * (state.speed - REDLINE_SPEED) * 0.035;
    if (state.time - state.messageAt > 2.5) say(state, "REDLINE — HULL STRAIN");
  }
  if (state.alt <= 2) return endFlight(state, "crashed", "You met the terrain.");
  if (state.hull <= 0) return endFlight(state, "crashed", "The airframe gave up.");
  if (state.fuel <= 0 && state.speed < STALL_SPEED && state.alt < 180) {
    return endFlight(state, "stranded", "Out of fuel, out of sky.");
  }
  // --- approach + light landing judgement --------------------------------
  // Once the goal altitude is banked and the runway is in range she is on
  // approach: line up on the centre line, come down low, bleed speed.
  // Crossing the threshold judges the touchdown from where she actually
  // is — alignment, height and speed — no bounce physics, no new feel.
  if (!state.approach && state.peakAlt >= sky.goalAlt &&
      state.course.finishAt - state.distance < 4300) {
    state.approach = true;
    say(state, "APPROACH — LINE UP, COME DOWN, SLOW DOWN");
  }
  if (state.distance >= state.course.finishAt) {
    const reached = state.peakAlt >= sky.goalAlt;
    if (reached) state.landing = judgeLanding(state);
    return endFlight(state, reached ? "won" : "stranded",
      reached ? "Goal altitude reached — touchdown judged." : "Route flown, goal altitude missed.");
  }
  return state;
}

function judgeRing(state, gate) {
  const offLine = Math.abs(state.lateral - gate.lateral);
  const offAlt = Math.abs(state.alt - gate.alt);
  const centred = offLine < gate.radius && offAlt < gate.radius;
  gate.passed = centred;
  if (centred) {
    state.ringsHit += 1;
    state.combo = Math.min(8, state.combo + 1);
    const points = Math.round(250 * state.combo + Math.max(0, gate.radius - offAlt));
    state.score += points;
    state.energy = Math.min(100, state.energy + 10);
    say(state, "RING +" + points + "  x" + state.combo);
  } else {
    state.ringsMissed += 1;
    state.combo = 1;
    say(state, "RING MISSED");
  }
}

export function thermalAt(state) {
  for (const gate of state.course.gates) {
    if (gate.kind !== "thermal") continue;
    const along = Math.abs(state.distance - gate.at);
    const side = Math.abs(state.lateral - gate.lateral);
    const high = Math.abs(state.alt - gate.alt);
    if (along < 260 && side < gate.radius && high < 460) return gate;
  }
  return null;
}

export function nextGate(state) {
  for (const gate of state.course.gates) {
    if (gate.at > state.distance - 40 && (gate.kind === "thermal" || gate.passed === null)) return gate;
  }
  return null;
}

// Touchdown quality from the real crossing state: centred on the strip,
// low over the threshold, slow enough to settle. Each leg is 0..1.
export function judgeLanding(state) {
  const align = clamp(1 - Math.abs(state.lateral) / 240, 0, 1);
  const height = state.alt <= 240 ? 1
    : clamp(1 - (state.alt - 240) / 760, 0.08, 1);
  const speed = state.speed <= 225 ? 1
    : clamp(1 - (state.speed - 225) / 185, 0.08, 1);
  const quality = align * 0.42 + height * 0.33 + speed * 0.25;
  const grade = quality >= 0.82 ? "PERFECT" : quality >= 0.62 ? "SMOOTH"
    : quality >= 0.42 ? "FIRM" : "BOUNCY";
  return { grade, quality, points: Math.round(500 + 2000 * quality),
    lateral: Math.round(state.lateral), alt: Math.round(state.alt),
    speed: Math.round(state.speed) };
}

function endFlight(state, phase, why) {
  state.phase = phase;
  state.endWhy = why;
  if (phase === "won") {
    state.score += Math.round(state.fuel * 8 + state.hull * 6 + state.ringsHit * 150);
    if (state.landing) state.score += state.landing.points;
  }
  say(state, phase === "won" ? "MISSION COMPLETE" : "FLIGHT OVER");
  return state;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function headingLabel(deg) {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(deg / 45) % 8];
}
