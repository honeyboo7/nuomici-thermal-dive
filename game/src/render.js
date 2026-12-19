// Mochi Thermal Dive — canvas rendering: sky, terrain, thermals, plane, HUD.
// One mechanism per glance: gold thermal, one ring, one huge altitude.

import { SKIES, AIRCRAFT, TOTALS } from "./data.js";
import { headingLabel, clamp } from "./engine.js";

export const W = 1280;
export const H = 720;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function seeded(n) {
  let s = n >>> 0 || 7;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function drawSky(ctx, sky, time, horizon) {
  const grad = ctx.createLinearGradient(0, 0, 0, horizon + 90);
  grad.addColorStop(0, sky.sky[0]);
  grad.addColorStop(0.62, sky.sky[1]);
  grad.addColorStop(1, sky.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // stars, fixed per sky so the frame never flickers (faint at dawn)
  const rand = seeded(sky.goalAlt * 31);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 60; i++) {
    const x = rand() * W;
    const y = rand() * horizon * 0.92;
    const r = rand() * 1.7 + 0.4;
    ctx.globalAlpha = 0.25 + rand() * 0.75;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // aurora ribbons drifting slowly
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 32) {
      const y = 62 + band * 44 + Math.sin(x / 210 + time * 0.24 + band * 1.7) * 26;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = band === 1 ? "rgba(255,255,255,0.20)" : "rgba(255,214,232,0.22)";
    ctx.lineWidth = 20 - band * 5;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // low sun glow at the right edge, like the dusk concept
  const sun = ctx.createRadialGradient(1260, horizon - 30, 10, 1260, horizon - 30, 340);
  sun.addColorStop(0, "rgba(255,240,205,0.95)");
  sun.addColorStop(0.35, "rgba(255,205,160,0.45)");
  sun.addColorStop(1, "rgba(255,205,160,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(880, 0, W - 880, horizon + 120);
}

export function drawTerrain(ctx, sky, state, horizon) {
  // distant mountain silhouettes, two parallax layers
  for (const [lift, alpha, speed] of [[66, 0.5, 0.012], [34, 0.78, 0.03]]) {
    ctx.beginPath();
    ctx.moveTo(0, horizon + 4);
    const rand = seeded(sky.goalAlt + lift);
    for (let x = 0; x <= W; x += 64) {
      const peak = horizon - lift - rand() * 74;
      ctx.lineTo(x + 32, peak);
      ctx.lineTo(x + 64, horizon - lift * 0.35 - rand() * 22);
    }
    ctx.lineTo(W, horizon + 4);
    ctx.closePath();
    ctx.fillStyle = sky.ground;
    ctx.globalAlpha = alpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    void speed;
  }

  // ground plane with perspective grid rushing under the plane
  const groundGrad = ctx.createLinearGradient(0, horizon, 0, H);
  groundGrad.addColorStop(0, sky.ground);
  groundGrad.addColorStop(1, "#4E6E9E");
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizon, W, H - horizon);

  const vanishX = W / 2 - state.lateral * 0.55;
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  for (let i = -9; i <= 9; i++) {
    ctx.beginPath();
    ctx.moveTo(vanishX + i * 26, horizon);
    ctx.lineTo(W / 2 + i * 190 - state.lateral * 0.9, H);
    ctx.stroke();
  }
  const scroll = (state.distance % 180) / 180;
  for (let i = 0; i < 9; i++) {
    const t = (i + scroll) / 9;
    const y = horizon + Math.pow(t, 2.1) * (H - horizon);
    ctx.strokeStyle = `rgba(255,255,255,${0.04 + t * 0.16})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // frozen lakes / lit islands scattered on the ground
  const rand = seeded(991);
  for (let i = 0; i < 26; i++) {
    const lane = rand() * 2 - 1;
    const depth = ((rand() * 1400 + state.distance) % 1400) / 1400;
    const y = horizon + Math.pow(depth, 2) * (H - horizon - 16) + 6;
    const x = W / 2 + lane * (120 + depth * 760) - state.lateral * depth * 0.8;
    const rx = 14 + depth * 92;
    ctx.fillStyle = i % 3 ? "rgba(255,255,255,0.30)" : "rgba(255,214,232,0.38)";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, rx * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawClouds(ctx, state, horizon) {
  const rand = seeded(4242);
  for (let i = 0; i < 16; i++) {
    const lane = rand() * 2 - 1;
    const depth = ((rand() * 1600 + state.distance * 0.7) % 1600) / 1600;
    const y = horizon + 14 + depth * (H - horizon - 30);
    const x = W / 2 + lane * (180 + depth * 820) - state.lateral * depth * 0.7;
    const r = 20 + depth * 58;
    ctx.fillStyle = `rgba(255,240,244,${0.28 + depth * 0.42})`;
    for (const [dx, dy, rr] of [[-0.8, 0.12, 0.62], [0, -0.12, 0.85], [0.8, 0.1, 0.66], [0.25, 0.22, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * r, y + dy * r, rr * r, rr * r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Project a gate ahead of the plane into screen space.
export function projectGate(state, gate, horizon) {
  const ahead = gate.at - state.distance;
  if (ahead < 60 || ahead > 2600) return null;
  const scale = clamp(800 / Math.max(90, ahead + 240), 0.1, 2.6);
  const x = W / 2 + 150 + (gate.lateral - state.lateral) * scale * 1.25;
  const y = horizon - 150 - (gate.alt - state.alt) * scale * 0.62;
  return { x, y, scale, ahead };
}

export function drawThermal(ctx, p, gate, time, active) {
  const w = 195 * p.scale;
  const top = p.y - 330 * p.scale;
  const bottom = Math.min(H - 40, p.y + 300 * p.scale);
  const tint = gate && gate.thermal ? gate.thermal.color : "#F7C948";
  const grad = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
  grad.addColorStop(0, "rgba(247,201,72,0)");
  grad.addColorStop(0.5, active ? tint + "66" : tint + "40");
  grad.addColorStop(1, "rgba(247,201,72,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(p.x - w, top, w * 2, bottom - top);

  // rising spiral of gold motes — the readable "catch the gold" cue
  for (let i = 0; i < 42; i++) {
    const t = ((i / 42) + time * 0.16) % 1;
    const y = bottom - t * (bottom - top);
    const x = p.x + Math.sin(t * Math.PI * 5 + i) * w * 0.62;
    const r = (2 + t * 5) * Math.min(1.4, p.scale + 0.35);
    ctx.fillStyle = i % 4 ? "rgba(247,227,168,0.9)" : "rgba(255,159,198,0.9)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.scale < 1.5) {
    ctx.strokeStyle = "rgba(247,201,72,0.55)";
    ctx.lineWidth = Math.max(2, 5 * p.scale);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.9, w * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  void gate;
}

export function drawRing(ctx, p, gate, time) {
  const r = Math.max(16, gate.radius * p.scale * 1.02);
  const pulse = 1 + Math.sin(time * 3.2) * 0.025;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = "rgba(247,201,72,0.32)";
  ctx.lineWidth = r * 0.26;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#F7C948";
  ctx.lineWidth = Math.max(4, r * 0.11);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  // four lit pips so the ring reads at thumbnail size
  ctx.fillStyle = "#F7C948";
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + time * 0.7;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(4, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawRunway(ctx, state, horizon) {
  const ahead = state.course.finishAt - state.distance;
  if (ahead > 2400 || ahead < -60) return;
  const scale = clamp(620 / Math.max(120, ahead + 240), 0.1, 2.2);
  const cx = W / 2 - 60 - state.lateral * scale * 0.6;
  const topY = horizon + 8;
  const botY = Math.min(H - 30, horizon + 330 * scale);
  const topW = 26 * scale;
  const botW = 190 * scale;
  ctx.fillStyle = "#1D2A44";
  ctx.beginPath();
  ctx.moveTo(cx - topW, topY);
  ctx.lineTo(cx + topW, topY);
  ctx.lineTo(cx + botW, botY);
  ctx.lineTo(cx - botW, botY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#F7E3A8";
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const y = topY + (botY - topY) * t;
    const w = 3 + t * 16 * scale;
    ctx.fillRect(cx - w / 2, y, w, 4 + t * 14);
  }
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${Math.min(30, Math.max(13, 30 * scale))}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("RUNWAY", cx, topY - 12);
}

// Side-profile mochi plane, small and left of centre like the dusk
// concept, with a golden spiral trail when a thermal is charging her.
export function drawPlane(ctx, state, time) {
  const cx = 430 + state.bank * 60;
  const cy = 478 - state.pitch * 46 + Math.sin(time * 2.1) * 5;
  const plane = state.aircraft;
  const charged = state.inThermal || state.sling > 0 || state.energy > 55;

  // golden spiral trail curling behind the tail
  if (charged) {
    ctx.save();
    ctx.translate(cx - 92, cy + 26);
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const angle = t * Math.PI * 4.4 + arm * 0.55 + time * 1.6;
        const radius = 14 + t * 168;
        const x = -t * 190 + Math.cos(angle) * radius * 0.62;
        const y = Math.sin(angle) * radius * 0.5 + t * 42;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = arm === 0 ? "rgba(247,201,72,0.85)" : "rgba(255,227,168,0.5)";
      ctx.lineWidth = arm === 0 ? 9 : 5;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const t = ((i / 26) + time * 0.22) % 1;
      const x = -t * 330 + Math.sin(t * 9 + i) * 44;
      const y = Math.cos(t * 7 + i * 1.3) * 66 + t * 30;
      ctx.fillStyle = i % 4 ? "rgba(247,227,168,0.95)" : "rgba(255,159,198,0.9)";
      ctx.beginPath();
      ctx.arc(x, y, 2 + t * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.pitch * 0.16 + state.bank * 0.1);
  const s = 1.12;
  ctx.scale(s, s);

  // tail fin + rear wing
  ctx.fillStyle = plane.wing;
  ctx.beginPath();
  ctx.moveTo(-88, 2);
  ctx.lineTo(-112, -34);
  ctx.lineTo(-88, -38);
  ctx.lineTo(-64, -8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-92, 16, 30, 9, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // fuselage, nose to the right
  const body = ctx.createLinearGradient(0, -34, 0, 38);
  body.addColorStop(0, "#FFFFFF");
  body.addColorStop(0.45, plane.body);
  body.addColorStop(1, plane.wing);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 2, 104, 34, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = plane.trim;
  ctx.beginPath();
  ctx.ellipse(74, 10, 34, 20, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // main wing sweeping toward the viewer
  ctx.fillStyle = plane.wing;
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.lineTo(58, 52);
  ctx.lineTo(88, 48);
  ctx.lineTo(30, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = plane.trim;
  ctx.beginPath();
  ctx.ellipse(76, 49, 17, 7, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // cockpit rim with lit instruments, mochi pilot sitting in it
  ctx.fillStyle = "#8A4B6B";
  ctx.beginPath();
  ctx.ellipse(6, -24, 40, 15, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7CF0C8";
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(28 + i * 6, -20 + (i % 2) * 4, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  const head = ctx.createRadialGradient(-8, -72, 6, 0, -52, 42);
  head.addColorStop(0, "#FFFFFF");
  head.addColorStop(1, plane.body);
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(0, -52, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5B3A4A";
  for (const dx of [-11, 13]) {
    ctx.beginPath();
    ctx.arc(dx, -54, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,120,170,0.8)";
  for (const dx of [-22, 24]) {
    ctx.beginPath();
    ctx.ellipse(dx, -44, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#8A4B6B";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(1, -47, 8, 0.3, Math.PI - 0.3);
  ctx.stroke();

  // propeller blur at the nose
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(108, -2, 8, 44, Math.sin(time * 30) * 0.1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#F7C948";
  ctx.beginPath();
  ctx.arc(104, -2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  roundRect(ctx, x, y, w, 7, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, w * clamp(frac, 0, 1), 7, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.shadowColor = "rgba(90,60,120,0.55)";
  ctx.shadowBlur = 6;
  ctx.fillText(label, x, y - 6);
  ctx.shadowBlur = 0;
}

// Minimal HUD: one huge altitude top-right, everything else small text.
export function drawHud(ctx, state) {
  ctx.shadowColor = "rgba(90,60,120,0.45)";
  ctx.shadowBlur = 10;
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 92px system-ui, sans-serif";
  ctx.fillText(Math.round(state.alt).toLocaleString("en-US") + "m", W - 44, 118);
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillText("GOAL " + state.sky.goalAlt.toLocaleString("en-US") + " m", W - 48, 150);

  ctx.textAlign = "left";
  ctx.font = "800 19px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fillText(Math.round(state.speed) + " km/h · " +
    String(Math.round(state.heading)).padStart(3, "0") + "° " + headingLabel(state.heading), 40, 56);
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  const charge = state.inThermal ? Math.round(state.charge) : Math.round(state.energy);
  ctx.fillText(state.score.toLocaleString("en-US") + " pts · x" + state.combo +
    " · rings " + state.ringsHit + "/" + state.sky.rings + " · " +
    (state.inThermal ? "CHARGE " : "SLING ") + charge + "%", 40, 82);
  ctx.shadowBlur = 0;

  bar(ctx, 40, H - 34, 150, state.fuel / state.aircraft.tank, "#7CF0C8",
    "FUEL " + Math.round(state.fuel));
  bar(ctx, W - 190, H - 34, 150, state.hull / 100, "#FF9FC6",
    "HULL " + Math.max(0, Math.round(state.hull)));

  if (state.message && state.time - state.messageAt < 2.6) {
    ctx.textAlign = "center";
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.shadowColor = "rgba(90,60,120,0.6)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#FFF3C4";
    ctx.fillText(state.message, W / 2 + 120, 392);
    ctx.shadowBlur = 0;
  }
}

export function drawFlight(ctx, state) {
  const horizon = 548 - state.pitch * 36;
  drawSky(ctx, state.sky, state.time, horizon);
  drawTerrain(ctx, state.sky, state, horizon);
  drawClouds(ctx, state, horizon);
  drawRunway(ctx, state, horizon);
  // far gates first so near ones overlap correctly
  const visible = state.course.gates
    .map((gate) => ({ gate, p: projectGate(state, gate, horizon) }))
    .filter((v) => v.p && !(v.gate.kind === "ring" && v.gate.passed !== null))
    .sort((a, b) => b.p.ahead - a.p.ahead);
  for (const { gate, p } of visible) {
    if (gate.kind === "thermal") drawThermal(ctx, p, gate, state.time, state.inThermal === gate);
    else drawRing(ctx, p, gate, state.time);
  }
  drawPlane(ctx, state, state.time);
  drawHud(ctx, state);
}

export function drawTitle(ctx, skyIndex, planeIndex, time) {
  const sky = SKIES[skyIndex];
  const fake = { sky, lateral: 0, distance: time * 60, pitch: 0.12, bank: 0.18, energy: 82, inThermal: null, sling: 0,
    aircraft: AIRCRAFT[planeIndex], course: { gates: [], finishAt: 99999 } };
  const horizon = 548;
  drawSky(ctx, sky, time, horizon);
  drawTerrain(ctx, sky, fake, horizon);
  drawClouds(ctx, fake, horizon);
  drawRing(ctx, { x: 920, y: 392, scale: 0.62 }, { radius: 120 }, time);
  drawPlane(ctx, { ...fake, time }, time);

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(90,60,130,0.34)";
  roundRect(ctx, W / 2 - 430, 54, 860, 238, 30);
  ctx.fill();
  ctx.fillStyle = "#F7E3A8";
  ctx.font = "900 76px system-ui, sans-serif";
  ctx.fillText("MOCHI THERMAL DIVE", W / 2, 146);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 34px system-ui, sans-serif";
  ctx.fillText("Dive the gold. Slingshot the sky.", W / 2, 200);
  ctx.fillStyle = "#7CF0C8";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText(
    TOTALS.skies + " SKIES · " + TOTALS.rings + " RINGS · " + TOTALS.thermals +
    " THERMALS · " + TOTALS.aircraft + " AIRCRAFT",
    W / 2, 248);

  ctx.fillStyle = "rgba(90,60,130,0.42)";
  roundRect(ctx, W / 2 - 470, 556, 940, 128, 24);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 27px system-ui, sans-serif";
  ctx.fillText("← → bank · ↑ climb · ↓ dive · SHIFT throttle · SPACE boost", W / 2, 606);
  ctx.fillStyle = "#F1B9E2";
  ctx.font = "700 23px system-ui, sans-serif";
  ctx.fillText("Sky: " + sky.name + "  (←→)     Plane: " + AIRCRAFT[planeIndex].name +
    "  (A/D)     ENTER to fly", W / 2, 648);
}

export function drawRoutes(ctx, skyIndex) {
  const sky = SKIES[skyIndex];
  drawSky(ctx, sky, 4, 640);
  ctx.fillStyle = "rgba(90,60,130,0.45)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 52px system-ui, sans-serif";
  ctx.fillText("SIX SKIES TO CLIMB", W / 2, 84);
  ctx.fillStyle = "#7CF0C8";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText(TOTALS.rings + " rings · " + TOTALS.thermals + " thermals · " +
    TOTALS.kinds + " thermal kinds · " + TOTALS.aircraft + " aircraft", W / 2, 124);

  SKIES.forEach((s, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 70 + col * 400;
    const y = 160 + row * 238;
    const grad = ctx.createLinearGradient(x, y, x, y + 200);
    grad.addColorStop(0, s.sky[0]);
    grad.addColorStop(0.65, s.sky[1]);
    grad.addColorStop(1, s.sky[2]);
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, 370, 204, 22);
    ctx.fill();
    if (i === skyIndex) {
      ctx.strokeStyle = "#F7C948";
      ctx.lineWidth = 5;
      roundRect(ctx, x, y, 370, 204, 22);
      ctx.stroke();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 32px system-ui, sans-serif";
    ctx.fillText(s.name, x + 26, y + 52);
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.fillStyle = "#F7E3A8";
    ctx.fillText("GOAL " + s.goalAlt.toLocaleString("en-US") + " m", x + 26, y + 94);
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(s.rings + " rings · " + s.thermals + " thermals · wind " + s.wind, x + 26, y + 130);
    ctx.font = "600 18px system-ui, sans-serif";
    wrapText(ctx, s.note, x + 26, y + 162, 320, 24);
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#F1B9E2";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText("← → choose sky · ENTER fly · T title", W / 2, 686);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawEnding(ctx, state, won, compact = false) {
  const savedMessage = state.message;
  state.message = "";
  drawFlight(ctx, state);
  state.message = savedMessage;
  ctx.fillStyle = won ? "rgba(10,40,34,0.58)" : "rgba(40,10,26,0.62)";
  ctx.fillRect(0, 0, W, H);
  const k = compact ? 0.58 : 1;
  ctx.textAlign = "center";
  ctx.fillStyle = won ? "#7CF0C8" : "#FF9FC6";
  ctx.font = `900 ${Math.round(84 * k)}px system-ui, sans-serif`;
  ctx.fillText(won ? "MISSION COMPLETE" : "FLIGHT OVER", W / 2, 238);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${Math.round(30 * k)}px system-ui, sans-serif`;
  ctx.fillText(state.endWhy || "", W / 2, 292);
  ctx.font = `900 ${Math.round(56 * k)}px system-ui, sans-serif`;
  ctx.fillText(state.score.toLocaleString("en-US") + " pts", W / 2, 378);
  ctx.font = `700 ${Math.round(26 * k)}px system-ui, sans-serif`;
  ctx.fillStyle = "#F7E3A8";
  ctx.fillText(
    "Peak " + Math.round(state.peakAlt).toLocaleString("en-US") + " m · Rings " +
    state.ringsHit + "/" + state.sky.rings + " · Thermals " + state.thermalsUsed +
    "/" + state.sky.thermals,
    W / 2, 430);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 25px system-ui, sans-serif";
  ctx.fillText("ENTER fly again · R routes · T title", W / 2, 492);
}

export function drawEndingsPair(ctx, wonState, lostState) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W / 2, H);
  ctx.clip();
  ctx.translate(-W / 4, 0);
  drawEnding(ctx, wonState, true, true);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(W / 2, 0, W / 2, H);
  ctx.clip();
  ctx.translate(W / 4, 0);
  drawEnding(ctx, lostState, false, true);
  ctx.restore();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(W / 2 - 3, 0, 6, H);
}
