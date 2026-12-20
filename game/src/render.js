// Mochi Thermal Dive — canvas rendering: chase-camera pseudo-3D flight.
// Deep dusk sky, perspective ground, one gold thermal column, one huge
// ring ahead, and the slingshot burst readable in a single glance.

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

// Chase camera: horizon sits near mid-frame, dropping as she climbs
// and rising as she dives, so pitch reads in the whole world.
export function horizonFor(state) {
  return 352 + clamp(state.pitch || 0, -1, 1) * 64;
}

export function planePos(state) {
  return {
    x: W / 2 + clamp(state.bank || 0, -1, 1) * 110,
    y: 492 - clamp(state.pitch || 0, -1, 1) * 54,
  };
}

export function drawSky(ctx, sky, time, horizon) {
  const grad = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  grad.addColorStop(0, sky.sky[0]);
  grad.addColorStop(0.58, sky.sky[1]);
  grad.addColorStop(1, sky.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const rand = seeded(sky.goalAlt * 31);
  ctx.fillStyle = "#FFFFFF";
  for (let i = 0; i < 110; i++) {
    const x = rand() * W;
    const y = rand() * horizon * 0.8;
    ctx.globalAlpha = 0.2 + rand() * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, rand() * 1.8 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // aurora ribbons high up, kept faint so the ring owns the centre
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -40; x <= W + 40; x += 32) {
      const y = 44 + band * 34 + Math.sin(x / 220 + time * 0.22 + band * 1.7) * 20;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = band === 1 ? "rgba(124,240,200,0.16)" : "rgba(255,159,198,0.15)";
    ctx.lineWidth = 16 - band * 4;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // setting sun dead ahead at the vanishing point: the flight line glows
  const sun = ctx.createRadialGradient(W / 2, horizon, 8, W / 2, horizon, 430);
  sun.addColorStop(0, "rgba(255,236,190,0.95)");
  sun.addColorStop(0.22, "rgba(255,170,120,0.5)");
  sun.addColorStop(1, "rgba(255,150,110,0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, horizon + 130);
  ctx.fillStyle = "#FFF3D6";
  ctx.beginPath();
  ctx.arc(W / 2, horizon - 6, 34, 0, Math.PI * 2);
  ctx.fill();
}

// A concrete place below: a pink bay at dusk — sea, sandy island
// shores sliding past on both sides, hills, a lighthouse and little
// houses with lit windows, and the runway island on the horizon.
export function drawTerrain(ctx, sky, state, horizon) {
  const sea = sky.sea || ["#2A4A8C", "#173A6E"];
  const grad = ctx.createLinearGradient(0, horizon, 0, H);
  grad.addColorStop(0, sea[0]);
  grad.addColorStop(1, sea[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizon, W, H - horizon);

  // sun glitter path on the water under the vanishing point
  const glitter = ctx.createLinearGradient(0, horizon, 0, H);
  glitter.addColorStop(0, "rgba(255,205,150,0.55)");
  glitter.addColorStop(1, "rgba(255,170,140,0.05)");
  ctx.fillStyle = glitter;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, horizon);
  ctx.lineTo(W / 2 + 26, horizon);
  ctx.lineTo(W / 2 + 190 - state.lateral * 0.4, H);
  ctx.lineTo(W / 2 - 190 - state.lateral * 0.4, H);
  ctx.closePath();
  ctx.fill();

  // no grid on the water: short broken glints instead, warm and dense
  // inside the sun path, sparse and cool outside it, longer as they
  // rush nearer — seeded so they never flicker between frames
  const wrand = seeded(7331);
  ctx.lineCap = "round";
  for (let i = 0; i < 120; i++) {
    const lane = wrand() * 2 - 1;
    const depth = ((wrand() * 1500 + state.distance) % 1500) / 1500;
    const y = horizon + Math.pow(depth, 2) * (H - horizon - 10) + 4;
    const x = W / 2 + lane * (70 + depth * 800) - state.lateral * depth * 0.8;
    const inSunPath = Math.abs(x - (W / 2 - state.lateral * depth * 0.4)) < 60 + depth * 190;
    if (!inSunPath && wrand() < 0.55) continue;
    const w = (3 + depth * 30) * (inSunPath ? 1 : 0.5);
    ctx.strokeStyle = inSunPath
      ? `rgba(255,214,150,${0.12 + depth * 0.38})`
      : `rgba(190,230,255,${0.05 + depth * 0.14})`;
    ctx.lineWidth = 1.2 + depth * 1.8;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.stroke();
  }

  // island shores: seeded land masses at several depths on both sides,
  // each with a sandy rim, a hill, and (near ones) houses / lighthouse
  const rand = seeded(sky.goalAlt * 7 + 13);
  const islands = [];
  for (let i = 0; i < 14; i++) {
    islands.push({
      side: i % 2 ? 1 : -1,
      lane: 0.55 + rand() * 0.85,
      phase: rand() * 2600,
      size: 0.7 + rand() * 0.9,
      houses: 2 + Math.floor(rand() * 4),
      lighthouse: i % 5 === 2,
      seed: Math.floor(rand() * 1e6),
    });
  }
  const placed = islands.map((isle) => {
    const depth = ((isle.phase + state.distance) % 2600) / 2600;
    return { isle, depth };
  }).sort((a, b) => a.depth - b.depth);
  for (const { isle, depth } of placed) {
    const y = horizon + Math.pow(depth, 1.9) * (H - horizon + 90) + 2;
    const x = W / 2 + isle.side * isle.lane * (150 + depth * 780) - state.lateral * depth * 0.85;
    const rx = Math.min(215, (22 + depth * 210) * isle.size);
    const ry = rx * 0.2;
    if (x + rx < -60 || x - rx > W + 60) continue;
    // shallow-water ring, sandy rim, two-tone land, hill: the island
    // has an edge and a lit side instead of reading as a flat sticker
    ctx.fillStyle = "rgba(190,240,235,0.28)";
    ctx.beginPath(); ctx.ellipse(x, y + ry * 0.12, rx * 1.14, ry * 1.18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky.sand || "#F2C99B";
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky.land || "#3E7A5C";
    ctx.beginPath(); ctx.ellipse(x, y - ry * 0.22, rx * 0.88, ry * 0.82, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,230,180,0.20)"; // sunlit side, sun dead ahead
    ctx.beginPath(); ctx.ellipse(x - rx * 0.2, y - ry * 0.34, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky.hill || "#2C5C46";
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.18, y - ry * 0.55, rx * 0.42, ry * 0.85, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    if (depth > 0.3) { // tree-shadow clusters on nearer islands
      const tr = seeded(isle.seed + 99);
      ctx.fillStyle = "rgba(16,52,38,0.55)";
      for (let tIdx = 0; tIdx < 9; tIdx++) {
        const tx = x + (tr() * 2 - 1) * rx * 0.62;
        const ty = y - ry * (0.2 + tr() * 0.55);
        ctx.beginPath();
        ctx.ellipse(tx, ty, 3 + depth * 9, 2 + depth * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (depth > 0.34) {
      const hr = seeded(isle.seed);
      for (let hIdx = 0; hIdx < isle.houses; hIdx++) {
        const hx = x + (hr() * 2 - 1) * rx * 0.55;
        const hy = y - ry * (0.25 + hr() * 0.4);
        const hw = 5 + depth * 17;
        ctx.fillStyle = "#FFF3E2";
        ctx.fillRect(hx - hw / 2, hy - hw * 0.7, hw, hw * 0.7);
        ctx.fillStyle = "#C65B7C";
        ctx.beginPath();
        ctx.moveTo(hx - hw * 0.62, hy - hw * 0.7);
        ctx.lineTo(hx, hy - hw * 1.25);
        ctx.lineTo(hx + hw * 0.62, hy - hw * 0.7);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#FFE9A8";
        ctx.fillRect(hx - hw * 0.14, hy - hw * 0.45, hw * 0.28, hw * 0.3);
      }
      if (isle.lighthouse) {
        const lx = x + rx * 0.34, ly = y - ry * 0.4, lh = 26 + depth * 96;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.moveTo(lx - lh * 0.13, ly); ctx.lineTo(lx - lh * 0.08, ly - lh);
        ctx.lineTo(lx + lh * 0.08, ly - lh); ctx.lineTo(lx + lh * 0.13, ly);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#E85D7C";
        ctx.fillRect(lx - lh * 0.105, ly - lh * 0.68, lh * 0.21, lh * 0.2);
        ctx.fillRect(lx - lh * 0.12, ly - lh * 0.3, lh * 0.24, lh * 0.18);
        const beam = ctx.createRadialGradient(lx, ly - lh, 2, lx, ly - lh, lh * 0.9);
        beam.addColorStop(0, "rgba(255,240,180,0.95)");
        beam.addColorStop(1, "rgba(255,240,180,0)");
        ctx.fillStyle = beam;
        ctx.beginPath(); ctx.arc(lx, ly - lh, lh * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#FFF3C4";
        ctx.beginPath(); ctx.arc(lx, ly - lh, Math.max(2.5, lh * 0.07), 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // far headlands hugging the horizon on both sides
  for (const side of [-1, 1]) {
    const rand2 = seeded(sky.goalAlt + (side > 0 ? 500 : 0));
    ctx.beginPath();
    ctx.moveTo(side < 0 ? 0 : W, horizon + 4);
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const x = W / 2 + side * (W / 2) * Math.pow(1 - t, 1.3);
      const peak = horizon - 74 * Math.pow(1 - t, 1.7) - rand2() * 30 * (1 - t);
      ctx.lineTo(x, peak);
    }
    ctx.lineTo(W / 2, horizon + 4);
    ctx.closePath();
    ctx.fillStyle = sky.hill || sky.ground;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

export function drawClouds(ctx, state, horizon) {
  // cloud towers flanking the flight line, near ones big and low
  const rand = seeded(4242);
  for (let i = 0; i < 18; i++) {
    const lane = (rand() * 2 - 1) * 1.25;
    if (Math.abs(lane) < 0.34) continue;
    const depth = ((rand() * 1700 + state.distance * 0.75) % 1700) / 1700;
    const y = horizon - 30 + depth * (H - horizon - 40);
    const x = W / 2 + lane * (170 + depth * 760) - state.lateral * depth * 0.7;
    const r = 16 + depth * 66;
    ctx.fillStyle = `rgba(255,214,232,${0.16 + depth * 0.4})`;
    for (const [dx, dy, rr] of [[-0.8, 0.14, 0.62], [0, -0.16, 0.88], [0.8, 0.1, 0.66], [0.2, 0.26, 0.72]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * r, y + dy * r, rr * r, rr * r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Project a gate ahead of the plane into chase-camera screen space.
export function projectGate(state, gate, horizon) {
  const ahead = gate.at - state.distance;
  if (ahead < 50 || ahead > 2800) return null;
  const scale = clamp(950 / (ahead + 320), 0.07, 2.2);
  const x = W / 2 + (gate.lateral - state.lateral) * scale * 1.35;
  const y = horizon + 14 - (gate.alt - state.alt) * scale * 0.58;
  return { x, y, scale, ahead };
}

export function drawThermal(ctx, p, gate, time, active) {
  const w = Math.max(26, 155 * p.scale);
  const top = Math.max(-40, p.y - 400 * p.scale);
  const bottom = Math.min(H - 26, p.y + 340 * p.scale);
  const tint = gate && gate.thermal ? gate.thermal.color : "#F7C948";
  const grad = ctx.createLinearGradient(p.x - w, 0, p.x + w, 0);
  grad.addColorStop(0, "rgba(247,201,72,0)");
  grad.addColorStop(0.5, active ? tint + "59" : tint + "33");
  grad.addColorStop(1, "rgba(247,201,72,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(p.x - w, top, w * 2, bottom - top);

  // stacked spiral rings climbing the column
  for (let i = 0; i < 7; i++) {
    const t = ((i / 7) + time * 0.14) % 1;
    const y = bottom - t * (bottom - top);
    ctx.strokeStyle = `rgba(247,227,168,${0.08 + t * 0.26})`;
    ctx.lineWidth = Math.max(2, 4 * p.scale);
    ctx.beginPath();
    ctx.ellipse(p.x, y, w * (0.55 + t * 0.3), w * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // rising gold motes
  for (let i = 0; i < 40; i++) {
    const t = ((i / 40) + time * 0.2) % 1;
    const y = bottom - t * (bottom - top);
    const x = p.x + Math.sin(t * Math.PI * 5 + i) * w * 0.66;
    ctx.fillStyle = i % 4 ? "rgba(247,227,168,0.95)" : "rgba(255,159,198,0.95)";
    ctx.beginPath();
    ctx.arc(x, y, (1.6 + t * 4.4) * Math.min(1.5, p.scale + 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
}

// The column wrapped around the plane herself while she charges inside it.
export function drawThermalWrap(ctx, state, time) {
  if (!state.inThermal) return;
  const { x, y } = planePos(state);
  const tint = state.inThermal.thermal.color;
  const w = 215;
  const grad = ctx.createLinearGradient(x - w, 0, x + w, 0);
  grad.addColorStop(0, "rgba(247,201,72,0)");
  grad.addColorStop(0.5, tint + "38");
  grad.addColorStop(1, "rgba(247,201,72,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(x - w, 30, w * 2, H - 60);
  for (let i = 0; i < 6; i++) {
    const t = ((i / 6) + time * 0.18) % 1;
    const yy = y + 190 - t * 460;
    ctx.strokeStyle = `rgba(247,227,168,${0.2 + t * 0.45})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, yy, w * (0.6 + t * 0.28), 30, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawRing(ctx, p, gate, time) {
  const r = clamp(gate.radius * p.scale * 1.05, 15, 235);
  const pulse = 1 + Math.sin(time * 3.2) * 0.025;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = "rgba(247,201,72,0.3)";
  ctx.lineWidth = r * 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#F7C948";
  ctx.lineWidth = Math.max(4, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#FFE9A8";
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + time * 0.7;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(4, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// One geometry for the strip, shared by the runway, the guide line and
// the approach lights. The destination is BIG in frame from the start:
// a lit strip filling the lower centre, swelling on final approach, so
// the cover reads "flying home to that runway" at thumbnail size.
export function runwayGeom(state, horizon) {
  const ahead = state.course.finishAt - state.distance;
  const scale = clamp(1250 / Math.max(140, ahead + 320), 0.95, 2.5);
  return {
    ahead, scale,
    cx: W / 2 - state.lateral * scale * 0.55,
    topY: horizon + 16,
    botY: Math.min(H - 64, horizon + 292 * scale),
    topW: 36 * scale,
    botW: 238 * scale,
  };
}

export function drawRunway(ctx, state, horizon) {
  const { ahead, scale, cx, topY, botY, topW, botW } = runwayGeom(state, horizon);
  if (ahead < -60) return;
  // island the runway sits on, sandy rim first
  ctx.fillStyle = state.sky.sand || "#F2C99B";
  ctx.beginPath();
  ctx.ellipse(cx, botY + 6 * scale, botW * 1.5, 26 * scale + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = state.sky.land || "#3E7A5C";
  ctx.beginPath();
  ctx.ellipse(cx, botY + 2 * scale, botW * 1.32, 20 * scale + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#24365E";
  ctx.beginPath();
  ctx.moveTo(cx - topW, topY);
  ctx.lineTo(cx + topW, topY);
  ctx.lineTo(cx + botW, botY);
  ctx.lineTo(cx - botW, botY);
  ctx.closePath();
  ctx.fill();
  // threshold bars at the near end: this end is where she touches down
  ctx.fillStyle = "#FFFFFF";
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(cx + i * botW * 0.36 - 6 * scale, botY - 52 * scale, 12 * scale, 30 * scale);
  }
  ctx.fillStyle = "#F7E3A8";
  for (let i = 0; i < 6; i++) {
    const t = i / 6;
    const y = topY + (botY - topY) * t;
    const w = 3 + t * 16 * scale;
    ctx.fillRect(cx - w / 2, y, w, 4 + t * 14);
  }
  // approach light path: a dotted line of light running from the
  // threshold back toward the viewer, guiding her eye (and the plane)
  ctx.save();
  ctx.shadowColor = "rgba(255,214,110,1)";
  ctx.shadowBlur = 24;
  ctx.fillStyle = "#FFF3C4";
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const y = botY + t * (H - 52 - botY);
    ctx.beginPath();
    ctx.arc(cx, y, 4.5 + t * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // edge lights so the strip glows as a destination from far away:
  // bright cores with a warm halo, readable even at thumbnail size
  ctx.save();
  ctx.shadowColor = "rgba(255,214,110,1)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = "#FFFBEA";
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const y = topY + (botY - topY) * t;
    const w = topW + (botW - topW) * t;
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + sd * w, y, Math.max(4.4, 7.2 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (!state.suppressRunwayLabel) {
    // lit pointer from the label down-left to the threshold, so the
    // destination is the second thing the eye lands on
    ctx.save();
    ctx.shadowColor = "rgba(255,214,110,1)";
    ctx.shadowBlur = 18;
    ctx.strokeStyle = "#FFE9A8";
    ctx.lineWidth = 5;
    ctx.setLineDash([2, 13]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + botW * 0.62, botY + 2);
    ctx.quadraticCurveTo(cx + botW * 0.46, botY + 22, cx + botW * 0.3, botY - 18);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#FFF3C4";
    ctx.beginPath();
    ctx.moveTo(cx + botW * 0.3 - 18, botY - 18);
    ctx.lineTo(cx + botW * 0.3 + 8, botY - 32);
    ctx.lineTo(cx + botW * 0.3 + 8, botY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(10,8,50,0.85)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `900 ${Math.min(38, Math.max(24, 34 * scale))}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    // label on a dark pill low beside the strip, clear of ring/banner/plane
    const labelW = ctx.measureText("RUNWAY").width + 28;
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(10,12,44,0.55)";
    roundRect(ctx, cx + botW * 0.52, botY - 48, labelW, 44, 12);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText("RUNWAY", cx + botW * 0.52 + 14, botY - 16);
    ctx.restore();
  }
}


// Faint gold route line threading the next rings down to the runway:
// one glance reads "slingshot, through the rings, land there".
export function drawGuideLine(ctx, state, horizon) {
  const pts = [];
  const rings = state.course.gates
    .filter((g) => g.kind === "ring" && g.passed === null && g.at > state.distance)
    .slice(0, 4);
  for (const g of rings) {
    const p = projectGate(state, g, horizon);
    if (p) pts.push(p);
  }
  const rg = runwayGeom(state, horizon);
  pts.push({ x: rg.cx, y: rg.topY + 30 });
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = "rgba(255,233,168,0.5)";
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  const { x, y } = planePos(state);
  ctx.moveTo(x, y - 70);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.restore();
}

// Dashed predicted arc from the plane to the next ring while charging
// or slingshotting: "release and you fly THERE" in one curve.
export function drawPredictedArc(ctx, state, horizon) {
  if (!state.inThermal && state.sling <= 0) return;
  const ring = state.course.gates.find(
    (g) => g.kind === "ring" && g.passed === null && g.at > state.distance);
  if (!ring) return;
  const p = projectGate(state, ring, horizon);
  if (!p) return;
  const { x, y } = planePos(state);
  const midX = (x + p.x) / 2;
  const midY = Math.min(y, p.y) - 150;
  ctx.save();
  ctx.strokeStyle = "rgba(255,233,168,0.9)";
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(x, y - 60);
  ctx.quadraticCurveTo(midX, midY, p.x, p.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#FFE9A8";
  ctx.beginPath();
  ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Soft shadow on the water below her: smaller and fainter the higher
// she flies, big and dark on approach — height you can see.
export function drawPlaneShadow(ctx, state) {
  const { x, y } = planePos(state);
  const hFrac = clamp(state.alt / 1800, 0, 1);
  const rx = 150 - hFrac * 62;
  const sy = Math.min(H - 70, y + 178 + hFrac * 30);
  const grad = ctx.createRadialGradient(x + 26, sy, 6, x + 26, sy, rx);
  grad.addColorStop(0, `rgba(8,16,52,${0.42 - hFrac * 0.2})`);
  grad.addColorStop(1, "rgba(8,16,52,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x + 26, sy, rx, rx * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Chase / three-quarter rear view: wings spread wide (about a fifth of
// the frame), mochi pilot peeking over the canopy, gold sling bands
// pulled taut behind the wingtips when the burst fires.
export function drawPlane(ctx, state, time) {
  const { x: cx, y: cy } = planePos(state);
  const plane = state.aircraft;
  const pitch = clamp(state.pitch || 0, -1, 1);
  const bank = clamp(state.bank || 0, -1, 1);
  const burst = state.sling > 0;
  const charged = state.inThermal || burst || state.energy > 55;

  // speed lines rushing past during the burst
  if (burst) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineCap = "round";
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.sin(i * 7.3) * 0.2;
      const r0 = 210 + ((i * 53 + time * 620) % 190);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(cx + Math.cos(a) * (r0 + 64), cy + Math.sin(a) * (r0 + 64) * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }

  // golden slingshot bands: taut arcs from wingtips sweeping down-back
  if (charged) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bank * 0.42);
    for (const side of [-1, 1]) {
      for (let arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        const sag = burst ? 150 + arm * 34 : 104 + arm * 30;
        ctx.moveTo(side * 138, 6 + arm * 5);
        ctx.quadraticCurveTo(side * (150 + arm * 26), sag, side * 26, 128 + arm * 16);
        ctx.strokeStyle = arm === 0 ? "rgba(247,201,72,0.92)" : "rgba(255,227,168,0.5)";
        ctx.lineWidth = arm === 0 ? 9 : 5;
        ctx.lineCap = "round";
        ctx.stroke();
      }
    }
    for (let i = 0; i < 30; i++) {
      const t = ((i / 30) + time * 0.3) % 1;
      const side = i % 2 ? 1 : -1;
      const x = side * (140 - t * 118) + Math.sin(t * 9 + i) * 16;
      const y = 10 + Math.sin(t * Math.PI) * (burst ? 168 : 118) + t * 108;
      ctx.fillStyle = i % 4 ? "rgba(247,227,168,0.95)" : "rgba(255,159,198,0.95)";
      ctx.beginPath();
      ctx.arc(x, y, 2 + t * 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.1) * 4);
  ctx.rotate(bank * 0.42);
  // pitch squash: diving stretches the tail up, climbing tucks it down
  ctx.scale(1, 1 - pitch * 0.08);
  const noseY = -pitch * 30;

  // main wings swept back toward the camera, tips nearest the viewer:
  // we are BEHIND her, following her toward the ring and the runway
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, -30, side * 155, 55);
    grad.addColorStop(0, plane.body);
    grad.addColorStop(1, plane.wing);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 12, -52 + noseY * 0.5);
    ctx.lineTo(side * 118, -6);
    ctx.lineTo(side * 158, 34);
    ctx.lineTo(side * 150, 58);
    ctx.lineTo(side * 34, 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(138,75,107,0.35)";
    ctx.lineWidth = 3;
    ctx.stroke();
    // shaded trailing half + warm rim light on the leading edge:
    // one sun, ahead of her, so both wings catch it the same way
    ctx.fillStyle = "rgba(120,50,90,0.18)";
    ctx.beginPath();
    ctx.moveTo(side * 30, 6);
    ctx.lineTo(side * 150, 48);
    ctx.lineTo(side * 150, 58);
    ctx.lineTo(side * 34, 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,150,0.9)";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(side * 14, -50 + noseY * 0.5);
    ctx.lineTo(side * 118, -6);
    ctx.lineTo(side * 156, 32);
    ctx.stroke();
    // wing stripe + tip light
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 44, -22 + noseY * 0.3);
    ctx.lineTo(side * 140, 34);
    ctx.stroke();
    ctx.fillStyle = side < 0 ? "#FF6B8A" : "#7CF0C8";
    ctx.beginPath();
    ctx.arc(side * 154, 46, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // fuselage tapering AWAY from camera to a small nose cone on the
  // flight line: tail wide and near, nose small and far. Lit across
  // its width — bright spine, shaded flanks — so it reads round.
  const body = ctx.createLinearGradient(-56, 0, 56, 0);
  body.addColorStop(0, plane.wing);
  body.addColorStop(0.32, plane.body);
  body.addColorStop(0.5, plane.trim);
  body.addColorStop(0.68, plane.body);
  body.addColorStop(1, plane.wing);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118 + noseY);
  ctx.bezierCurveTo(30, -92 + noseY * 0.7, 52, -30, 54, 34);
  ctx.bezierCurveTo(55, 78, 34, 104, 0, 106);
  ctx.bezierCurveTo(-34, 104, -55, 78, -54, 34);
  ctx.bezierCurveTo(-52, -30, -30, -92 + noseY * 0.7, 0, -118 + noseY);
  ctx.fill();
  ctx.strokeStyle = "rgba(138,75,107,0.3)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // warm rim light down both flanks, from the sun she flies toward
  ctx.strokeStyle = "rgba(255,214,150,0.85)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 26, -88 + noseY * 0.7);
    ctx.bezierCurveTo(side * 50, -30, side * 52, 30, side * 40, 82);
    ctx.stroke();
  }
  // spine stripe running away to the nose
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, -108 + noseY);
  ctx.lineTo(0, -58 + noseY * 0.6);
  ctx.stroke();
  ctx.fillStyle = "#F7C948";
  ctx.beginPath();
  ctx.arc(0, -118 + noseY, 6, 0, Math.PI * 2);
  ctx.fill();

  // canopy seen from behind, lit instruments inside
  ctx.fillStyle = "#3A2A6E";
  ctx.beginPath();
  ctx.ellipse(0, -52 + noseY * 0.55, 22, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(160,225,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(-7, -60 + noseY * 0.55, 8, 11, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7CF0C8";
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-9 + (i % 2) * 18, -44 + Math.floor(i / 2) * 11 + noseY * 0.55, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // mochi pilot from behind: round white head, no face, pink cheeks
  // just peeking at the edges, gold scarf streaming back past camera
  const head = ctx.createRadialGradient(-8, -6, 6, 0, 14, 40);
  head.addColorStop(0, "#FFFFFF");
  head.addColorStop(1, plane.body);
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(0, -4 + noseY * 0.3, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(138,75,107,0.35)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,120,170,0.75)";
  for (const dx of [-29, 29]) {
    ctx.beginPath();
    ctx.ellipse(dx, 4 + noseY * 0.3, 6, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // little sprout on top of her head, bobbing in the slipstream
  ctx.strokeStyle = "#5FA86E";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -34 + noseY * 0.3);
  ctx.quadraticCurveTo(3, -48 + noseY * 0.3, 10, -52 + noseY * 0.3 + Math.sin(time * 5) * 2);
  ctx.stroke();
  ctx.fillStyle = "#7BC96F";
  ctx.beginPath();
  ctx.ellipse(14, -54 + noseY * 0.3 + Math.sin(time * 5) * 2, 8, 5, 0.6, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#F7C948";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(side * 18, 20 + noseY * 0.3);
    ctx.quadraticCurveTo(side * 58, 52 + Math.sin(time * 6 + side) * 8,
      side * 92, 92 + Math.cos(time * 5 + side) * 10);
    ctx.stroke();
  }

  // tailplane + tall vertical fin, nearest the camera, drawn last so
  // the tail reads big and close: unmistakably a rear chase view
  for (const side of [-1, 1]) {
    const tg = ctx.createLinearGradient(0, 70, side * 84, 112);
    tg.addColorStop(0, plane.body);
    tg.addColorStop(1, plane.wing);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(side * 8, 72);
    ctx.lineTo(side * 84, 96);
    ctx.lineTo(side * 78, 116);
    ctx.lineTo(side * 14, 100);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(138,75,107,0.3)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  const fin = ctx.createLinearGradient(0, 18, 0, 112);
  fin.addColorStop(0, plane.wing);
  fin.addColorStop(1, plane.body);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.bezierCurveTo(15, 64, 17, 88, 13, 112);
  ctx.lineTo(-13, 112);
  ctx.bezierCurveTo(-17, 88, -15, 64, 0, 46);
  ctx.fill();
  ctx.strokeStyle = "rgba(138,75,107,0.35)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "#F7C948";
  ctx.beginPath();
  ctx.arc(0, 72, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(0, 72, 3, 0, Math.PI * 2);
  ctx.fill();

  // engine glow at the tail, closest point to camera
  const glow = ctx.createRadialGradient(0, 116, 2, 0, 116, 46);
  glow.addColorStop(0, burst ? "rgba(255,233,168,0.95)" : "rgba(255,190,120,0.8)");
  glow.addColorStop(1, "rgba(255,160,90,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, 120, 27, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  roundRect(ctx, x, y, w, 7, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x, y, Math.max(2, w * clamp(frac, 0, 1)), 7, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y - 6);
}

// Slim instruments: compass strip on top, one huge altitude, thin
// bottom band. Altitude / speed / heading always readable (judge rule).
export function drawHud(ctx, state) {
  // compass strip
  const cw = 440;
  const cx0 = W / 2 - cw / 2;
  ctx.fillStyle = "rgba(10,12,44,0.45)";
  roundRect(ctx, cx0, 18, cw, 34, 10);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, cx0, 18, cw, 34, 10);
  ctx.clip();
  ctx.textAlign = "center";
  for (let d = -75; d <= 75; d += 15) {
    const heading = ((Math.round(state.heading / 15) * 15 + d) % 360 + 360) % 360;
    const delta = ((heading - state.heading + 540) % 360) - 180;
    const x = W / 2 + delta * 2.9;
    if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
    const major = heading % 45 === 0;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = major ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.lineTo(x, major ? 30 : 37);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = heading === 0 ? "#F7C948" : "#FFFFFF";
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText(headingLabel(heading), x, 28);
    }
  }
  ctx.restore();
  ctx.fillStyle = "#F7C948";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 14);
  ctx.lineTo(W / 2 + 8, 14);
  ctx.lineTo(W / 2, 26);
  ctx.closePath();
  ctx.fill();

  // one task line: where she is going and why
  ctx.textAlign = "center";
  ctx.font = "800 20px system-ui, sans-serif";
  const task = state.approach
    ? "APPROACH — line up, come down, land home"
    : state.peakAlt >= state.sky.goalAlt
      ? "Goal reached — runway ahead, bring her home"
      : "Climb to " + state.sky.goalAlt.toLocaleString("en-US") + " m — then land home";
  const tw = ctx.measureText(task).width + 36;
  ctx.fillStyle = "rgba(10,12,44,0.45)";
  roundRect(ctx, W / 2 - tw / 2, 60, tw, 32, 10);
  ctx.fill();
  ctx.fillStyle = "#FFE9A8";
  ctx.fillText(task, W / 2, 82);

  ctx.shadowColor = "rgba(10,8,50,0.65)";
  ctx.shadowBlur = 12;
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 98px system-ui, sans-serif";
  ctx.fillText(Math.round(state.alt).toLocaleString("en-US") + "m", W - 40, 122);
  ctx.font = "800 21px system-ui, sans-serif";
  ctx.fillStyle = state.alt >= state.sky.goalAlt ? "#7CF0C8" : "rgba(255,255,255,0.92)";
  ctx.fillText("GOAL " + state.sky.goalAlt.toLocaleString("en-US") + " m", W - 44, 154);

  const charge = state.inThermal ? Math.round(state.charge) : Math.round(state.energy);
  ctx.shadowBlur = 0;

  // light route minimap: rings ahead as gold dots, runway at the top,
  // speed + heading as one line inside the bottom of the same box
  // (altitude is the big number top-right)
  const mx = 40, my = 58, mw = 168, mh = 168, boxH = mh + 34;
  ctx.fillStyle = "rgba(10,12,44,0.42)";
  roundRect(ctx, mx, my, mw, boxH, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, mx, my, mw, boxH, 14);
  ctx.stroke();
  const routeT = (at) => 1 - clamp(at / state.course.finishAt, 0, 1);
  ctx.strokeStyle = "rgba(255,233,168,0.45)";
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(mx + mw / 2, my + mh - 16);
  ctx.lineTo(mx + mw / 2, my + 20);
  ctx.stroke();
  ctx.setLineDash([]);
  for (const g of state.course.gates) {
    if (g.kind !== "ring") continue;
    const gy = my + 20 + routeT(g.at) * (mh - 40);
    const gx = mx + mw / 2 + clamp(g.lateral / 220, -1, 1) * (mw / 2 - 14);
    ctx.fillStyle = g.passed === true ? "#7CF0C8"
      : g.passed === false ? "rgba(255,255,255,0.3)" : "#F7C948";
    ctx.beginPath();
    ctx.arc(gx, gy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // runway marker + plane marker
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(mx + mw / 2 - 3, my + 8, 6, 14);
  const py = my + 20 + routeT(state.distance) * (mh - 40);
  const px = mx + mw / 2 + clamp(state.lateral / 220, -1, 1) * (mw / 2 - 14);
  ctx.fillStyle = "#FF9FC6";
  ctx.beginPath();
  ctx.moveTo(px, py - 8);
  ctx.lineTo(px + 7, py + 6);
  ctx.lineTo(px, py + 2);
  ctx.lineTo(px - 7, py + 6);
  ctx.closePath();
  ctx.fill();
  // speed + heading, tucked into the minimap box bottom
  ctx.textAlign = "center";
  ctx.font = "800 16px system-ui, sans-serif";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(Math.round(state.speed) + " km/h · " +
    String(Math.round(state.heading)).padStart(3, "0") + "° " +
    headingLabel(state.heading), mx + mw / 2, my + boxH - 12);

  // thin bottom instrument band
  ctx.fillStyle = "rgba(10,12,44,0.5)";
  ctx.fillRect(0, H - 46, W, 46);
  bar(ctx, 40, H - 18, 170, state.fuel / state.aircraft.tank, "#7CF0C8",
    "FUEL " + Math.round(state.fuel));
  bar(ctx, W / 2 - 85, H - 18, 170,
    (state.inThermal ? state.charge : state.energy) / 100, "#F7C948",
    (state.inThermal ? "CHARGE " : "SLING ") + charge + "%");
  bar(ctx, W - 210, H - 18, 170, state.hull / 100, "#FF9FC6",
    "HULL " + Math.max(0, Math.round(state.hull)));

  // event banner: the burst is the headline, rings are the subhead
  if (state.message && state.time - state.messageAt < 2.6) {
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(10,8,50,0.7)";
    ctx.shadowBlur = 16;
    if (state.message.startsWith("SLINGSHOT")) {
      ctx.fillStyle = "#FFE9A8";
      ctx.font = "900 88px system-ui, sans-serif";
      // banner rides high so the runway stays clear beneath it
      ctx.fillText("SLINGSHOT x" + (state.slingCombo || state.combo), W / 2, 196);
      // subhead on a dark pill so ring glare can't eat the white text
      const sub = state.message.replace("SLINGSHOT", "burst") +
        " · " + state.score.toLocaleString("en-US") + " pts";
      ctx.font = "800 27px system-ui, sans-serif";
      const sw = ctx.measureText(sub).width + 40;
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(10,12,44,0.55)";
      roundRect(ctx, W / 2 - sw / 2, 208, sw, 40, 12);
      ctx.fill();
      ctx.shadowColor = "rgba(10,8,50,0.9)";
      ctx.shadowBlur = 6;
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(10,8,50,0.65)";
      ctx.strokeText(sub, W / 2, 236);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(sub, W / 2, 236);
    } else {
      ctx.fillStyle = "#FFF3C4";
      ctx.font = "900 40px system-ui, sans-serif";
      ctx.fillText(state.message, W / 2, 250);
    }
    ctx.shadowBlur = 0;
  }
}

export function drawFlight(ctx, state, showHud = true) {
  const horizon = horizonFor(state);
  drawSky(ctx, state.sky, state.time, horizon);
  drawTerrain(ctx, state.sky, state, horizon);
  drawClouds(ctx, state, horizon);
  drawRunway(ctx, state, horizon);
  const visible = state.course.gates
    .map((gate) => ({ gate, p: projectGate(state, gate, horizon) }))
    .filter((v) => v.p && !(v.gate.kind === "ring" && v.gate.passed !== null))
    .sort((a, b) => b.p.ahead - a.p.ahead);
  for (const { gate, p } of visible) {
    if (gate.kind === "thermal") drawThermal(ctx, p, gate, state.time, state.inThermal === gate);
    else drawRing(ctx, p, gate, state.time);
  }
  drawGuideLine(ctx, state, horizon);
  drawThermalWrap(ctx, state, state.time);
  drawPredictedArc(ctx, state, horizon);
  drawPlaneShadow(ctx, state);
  drawPlane(ctx, state, state.time);
  // faint vignette to settle the frame; focus stays plane/ring/number
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, "rgba(16,8,48,0)");
  vig.addColorStop(1, "rgba(16,8,48,0.22)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  if (showHud) drawHud(ctx, state);
}

export function drawTitle(ctx, skyIndex, planeIndex, time) {
  const sky = SKIES[skyIndex];
  // staged chase scene: thermal column ahead, big ring beyond it,
  // sling bands taut — the same burst the cover sells
  const fake = {
    sky, lateral: 0, distance: 0, alt: 1180, speed: 342, heading: 42,
    pitch: 0.32, bank: 0.14, energy: 88, charge: 74, inThermal: null,
    sling: 1.4, slingCombo: 3, slingCharge: 74, combo: 3, score: 2410,
    ringsHit: 2, fuel: 76, hull: 100, throttle: 0.8, time,
    message: "", messageAt: -9, aircraft: AIRCRAFT[planeIndex],
    course: {
      finishAt: 5400,
      gates: [
        { kind: "thermal", at: 620, lateral: -40, alt: 1180, radius: 150,
          thermal: { color: "#F7C948" }, used: false },
        { kind: "ring", at: 1050, lateral: 30, alt: 1300, radius: 120, passed: null },
        { kind: "ring", at: 1850, lateral: -60, alt: 1420, radius: 120, passed: null },
      ],
    },
  };
  const horizon = horizonFor(fake);
  drawSky(ctx, sky, time, horizon);
  drawTerrain(ctx, sky, fake, horizon);
  drawClouds(ctx, fake, horizon);
  for (const gate of [...fake.course.gates].reverse()) {
    const p = projectGate(fake, gate, horizon);
    if (!p) continue;
    if (gate.kind === "thermal") drawThermal(ctx, p, gate, time, true);
    else drawRing(ctx, p, gate, time);
  }
  drawPlane(ctx, fake, time);

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(10,10,44,0.52)";
  roundRect(ctx, W / 2 - 450, 40, 900, 216, 30);
  ctx.fill();
  ctx.fillStyle = "#F7E3A8";
  ctx.font = "900 78px system-ui, sans-serif";
  ctx.fillText("MOCHI THERMAL DIVE", W / 2, 132);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 35px system-ui, sans-serif";
  ctx.fillText("Dive the gold. Slingshot the sky. Land home.", W / 2, 186);
  ctx.fillStyle = "#7CF0C8";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText(
    TOTALS.skies + " SKIES · " + TOTALS.rings + " RINGS · " + TOTALS.thermals +
    " THERMALS · " + TOTALS.aircraft + " AIRCRAFT",
    W / 2, 230);

  ctx.fillStyle = "rgba(10,10,44,0.58)";
  roundRect(ctx, W / 2 - 480, 584, 960, 112, 24);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 27px system-ui, sans-serif";
  ctx.fillText("← → bank · ↑ climb · ↓ dive · SHIFT throttle · SPACE boost", W / 2, 632);
  ctx.fillStyle = "#F1B9E2";
  ctx.font = "700 23px system-ui, sans-serif";
  ctx.fillText("Sky: " + sky.name + "  (←→)     Plane: " + AIRCRAFT[planeIndex].name +
    "  (A/D)     ENTER to fly", W / 2, 672);
}

export function drawRoutes(ctx, skyIndex) {
  const sky = SKIES[skyIndex];
  drawSky(ctx, sky, 4, 640);
  ctx.fillStyle = "rgba(8,8,40,0.62)";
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
    const grad = ctx.createLinearGradient(x, y, x, y + 204);
    grad.addColorStop(0, s.sky[0]);
    grad.addColorStop(0.62, s.sky[1]);
    grad.addColorStop(1, s.sky[2]);
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, 370, 204, 22);
    ctx.fill();
    // mini ring + thermal glyph in the top-right corner, kept clear of
    // the wind line and note text below it
    ctx.strokeStyle = "rgba(247,201,72,0.9)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x + 332, y + 42, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(247,227,168,0.55)";
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x + 332, y + 74 + k * 13, 16 - k * 3, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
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
    wrapText(ctx, s.note, x + 26, y + 162, 300, 24);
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
  // no HUD and no runway label behind the ending panel: edge text
  // crops in the pair shot (the old RUNWAY cut down to an "R")
  state.suppressRunwayLabel = true;
  drawFlight(ctx, state, false);
  state.suppressRunwayLabel = false;
  state.message = savedMessage;
  // deep enough that no background runway text ghosts through
  ctx.fillStyle = won ? "rgba(6,34,30,0.8)" : "rgba(34,8,26,0.84)";
  ctx.fillRect(0, 0, W, H);
  const k = compact ? 0.58 : 1;
  ctx.fillStyle = "rgba(8,8,40,0.72)";
  roundRect(ctx, W / 2 - 400 * k - 40, 140, 800 * k + 80, 404, 30);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = won ? "#7CF0C8" : "#FF9FC6";
  ctx.font = `900 ${Math.round(84 * k)}px system-ui, sans-serif`;
  ctx.fillText(won ? "MISSION COMPLETE" : "FLIGHT OVER", W / 2, 224);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 ${Math.round(30 * k)}px system-ui, sans-serif`;
  ctx.fillText(state.endWhy || "", W / 2, 278);
  ctx.font = `900 ${Math.round(58 * k)}px system-ui, sans-serif`;
  ctx.fillText(state.score.toLocaleString("en-US") + " pts", W / 2, 362);
  // the closed loop, judged: touchdown grade and its real points
  if (won && state.landing) {
    ctx.font = `900 ${Math.round(40 * k)}px system-ui, sans-serif`;
    ctx.fillStyle = "#FFE9A8";
    ctx.fillText("TOUCHDOWN · " + state.landing.grade + " +" +
      state.landing.points.toLocaleString("en-US"), W / 2, 418);
  }
  ctx.font = `700 ${Math.round(26 * k)}px system-ui, sans-serif`;
  ctx.fillStyle = "#F7E3A8";
  ctx.fillText(
    "Peak " + Math.round(state.peakAlt).toLocaleString("en-US") + " m · Rings " +
    state.ringsHit + "/" + state.sky.rings + " · Thermals " + state.thermalsUsed +
    "/" + state.sky.thermals,
    W / 2, 462);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 25px system-ui, sans-serif";
  ctx.fillText("ENTER fly again · R routes · T title", W / 2, 512);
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
