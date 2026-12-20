// Mochi Thermal Dive — skies, aircraft and thermal kinds.
// Every count the title screen prints is computed from these tables.

export const SKIES = [
  { id: "aurora", name: "Lilac Dawn", goalAlt: 1500, rings: 12, thermals: 8,
    sky: ["#141B4D", "#5B2E86", "#FF8F66"], ground: "#1E2A5C", sea: ["#2A4A8C", "#173A6E"], land: "#3E7A5C", sand: "#F2C99B", hill: "#2C5C46", accent: "#F7C948",
    wind: 4, note: "Learn the gold: gentle thermals over a pink bay." },
  { id: "lilac", name: "Frost Lilac", goalAlt: 1800, rings: 12, thermals: 8,
    sky: ["#1D1450", "#5B3FA8", "#F08FC0"], ground: "#2A1E5C", sea: ["#4A3A8C", "#2C2060"], land: "#5C4A8C", sand: "#E8C8E8", hill: "#3E3266", accent: "#FFFFFF",
    wind: 7, note: "Crosswinds push you off the ring line." },
  { id: "gold", name: "Midnight Gold", goalAlt: 2100, rings: 12, thermals: 8,
    sky: ["#10142E", "#4A2E5C", "#D4A84A"], ground: "#2E2440", sea: ["#1E2A4A", "#101A30"], land: "#4A3A28", sand: "#D4A84A", hill: "#33281C", accent: "#F7E3A8",
    wind: 9, note: "Rich thermals, thin air, hungry engine." },
  { id: "coral", name: "Coral Dawn", goalAlt: 1900, rings: 12, thermals: 8,
    sky: ["#160F42", "#8E2E63", "#FF9E66"], ground: "#16264A", sea: ["#7A3A5C", "#4A2440"], land: "#8C5A3E", sand: "#FFC99B", hill: "#66402C", accent: "#FFD9A0",
    wind: 6, note: "Low sun, long shadows, kind lift." },
  { id: "mint", name: "Mint Glacier", goalAlt: 2400, rings: 12, thermals: 8,
    sky: ["#03182E", "#0B4A5C", "#5FD8B4"], ground: "#082A3E", sea: ["#0E5C6E", "#083A4A"], land: "#A8DCD2", sand: "#E8F4EC", hill: "#5FA898", accent: "#7CF0C8",
    wind: 11, note: "Ice towers steal altitude if you dawdle." },
  { id: "plum", name: "Plum Storm", goalAlt: 2700, rings: 12, thermals: 8,
    sky: ["#1B1035", "#5C2A6E", "#E88BC0"], ground: "#241A3E", sea: ["#3A2A6E", "#241A4A"], land: "#4A3266", sand: "#C99BD8", hill: "#36244C", accent: "#F1B9E2",
    wind: 14, note: "The storm sky: dive hard or do not climb." },
];

export const AIRCRAFT = [
  { id: "mochi", name: "Mochi-1", body: "#FFD7E8", wing: "#FF9FC6", trim: "#FFF6FA",
    climb: 1.0, grip: 1.0, tank: 100, note: "Balanced pink trainer." },
  { id: "matcha", name: "Matcha Dart", body: "#D8F3C5", wing: "#7BC96F", trim: "#F4FFF0",
    climb: 1.12, grip: 0.92, tank: 88, note: "Climbs eagerly, sips fuel." },
  { id: "taro", name: "Taro Hauler", body: "#E4DDFB", wing: "#8574EC", trim: "#FFFFFF",
    climb: 0.9, grip: 1.15, tank: 124, note: "Steady in wind, big tank." },
  { id: "yuzu", name: "Yuzu Spark", body: "#FFF3B0", wing: "#F2C14E", trim: "#FFFBEA",
    climb: 1.05, grip: 1.05, tank: 96, note: "Quick roll, bright spark." },
];

export const THERMAL_KINDS = [
  { id: "gold", name: "Gold Thermal", lift: 26, charge: 1.0, color: "#F7C948" },
  { id: "mint", name: "Mint Thermal", lift: 18, charge: 0.7, color: "#7CF0C8" },
  { id: "rose", name: "Rose Thermal", lift: 34, charge: 1.35, color: "#FF9FC6" },
];

export const TOTALS = {
  skies: SKIES.length,
  rings: SKIES.reduce((n, s) => n + s.rings, 0),
  thermals: SKIES.reduce((n, s) => n + s.thermals, 0),
  aircraft: AIRCRAFT.length,
  kinds: THERMAL_KINDS.length,
};

export function skyByIndex(i) {
  return SKIES[((i % SKIES.length) + SKIES.length) % SKIES.length];
}

export function aircraftByIndex(i) {
  return AIRCRAFT[((i % AIRCRAFT.length) + AIRCRAFT.length) % AIRCRAFT.length];
}

// Deterministic course layout: ring and thermal gates along the route.
// Lateral offsets are in metres from the centre line, altitudes in metres.
export function buildCourse(sky, seed) {
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const gates = [];
  for (let i = 0; i < sky.rings; i++) {
    gates.push({
      kind: "ring",
      at: 900 + i * 850,
      lateral: Math.round((rand() * 2 - 1) * 130),
      alt: Math.round(650 + rand() * (sky.goalAlt - 750)),
      radius: 120,
      passed: null,
    });
  }
  for (let i = 0; i < sky.thermals; i++) {
    gates.push({
      kind: "thermal",
      at: 550 + i * 1250 + Math.round(rand() * 300),
      lateral: Math.round((rand() * 2 - 1) * 150),
      alt: Math.round(500 + rand() * (sky.goalAlt - 650)),
      radius: 150,
      thermal: THERMAL_KINDS[i % THERMAL_KINDS.length],
      used: false,
    });
  }
  gates.sort((a, b) => a.at - b.at);
  return { gates, finishAt: 900 + sky.rings * 850 + 700 };
}
