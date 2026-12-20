// Deterministic artwork geometry for the design templates. The same trip
// always draws the same route, contours and stamp, on the web and in the PDF.
// Pure maths: no DOM, no React, safe on server and client.

export type Pt = { x: number; y: number };

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small seeded PRNG (mulberry32): returns numbers in [0, 1). */
export function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export type RouteStop = { city: string; nights: number; firstDay: number };

/**
 * Consecutive days in the same city collapse into one stop. Days without a
 * city attach to the previous stop. Falls back to the destination.
 */
export function routeStops(
  days: { city?: string | null }[],
  destination: string
): RouteStop[] {
  const stops: RouteStop[] = [];
  days.forEach((d, i) => {
    const city = d.city?.trim();
    const last = stops[stops.length - 1];
    if (city && (!last || last.city.toLowerCase() !== city.toLowerCase())) {
      stops.push({ city, nights: 1, firstDay: i + 1 });
    } else if (last) {
      last.nights += 1;
    } else {
      stops.push({ city: destination.trim() || "Your trip", nights: 1, firstDay: 1 });
    }
  });
  if (stops.length === 0) stops.push({ city: destination.trim() || "Your trip", nights: 1, firstDay: 1 });
  // The last day is usually departure, not a night.
  const last = stops[stops.length - 1];
  if (days.length > 1 && last.nights > 1) last.nights -= 1;
  return stops;
}

/** Smooth path through points (Catmull-Rom converted to cubic Béziers). */
export function smoothPath(points: Pt[], closed = false): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${r1(points[0].x)} ${r1(points[0].y)}`;
  const p = closed ? [points[points.length - 1], ...points, points[0], points[1]] : [points[0], ...points, points[points.length - 1]];
  let d = `M${r1(p[1].x)} ${r1(p[1].y)}`;
  const end = closed ? p.length - 2 : p.length - 2;
  for (let i = 1; i < end; i++) {
    const p0 = p[i - 1], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${r1(c1.x)} ${r1(c1.y)} ${r1(c2.x)} ${r1(c2.y)} ${r1(p2.x)} ${r1(p2.y)}`;
  }
  return closed ? d + " Z" : d;
}

/**
 * Lay stops out as a meandering route inside a w×h box, left to right with a
 * seeded wave so different trips get different shapes.
 */
export function routeLayout(count: number, w: number, h: number, seed: number) {
  const rand = rng(seed);
  const n = Math.max(1, count);
  const padX = w * 0.12;
  const padY = h * 0.2;
  const points: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const wave = Math.sin(t * Math.PI * 1.6 + rand() * 0.8);
    points.push({
      x: padX + t * (w - padX * 2),
      y: h / 2 + wave * (h / 2 - padY) * 0.85 + (rand() - 0.5) * h * 0.12,
    });
  }
  return { points, path: smoothPath(points) };
}

/**
 * Topographic contour rings around one or two seeded peaks, for the
 * Expedition cover. Returns closed SVG paths in a w×h box.
 */
export function contourPaths(seed: number, w: number, h: number, rings = 9): string[] {
  const rand = rng(seed);
  const peaks = [
    { x: w * (0.62 + rand() * 0.2), y: h * (0.3 + rand() * 0.25), r: Math.min(w, h) * 0.95 },
    { x: w * (0.1 + rand() * 0.2), y: h * (0.65 + rand() * 0.2), r: Math.min(w, h) * 0.55 },
  ];
  const out: string[] = [];
  for (const peak of peaks) {
    const phase = rand() * Math.PI * 2;
    const wobble = 0.1 + rand() * 0.08;
    for (let k = 1; k <= rings; k++) {
      const radius = (peak.r * k) / rings;
      const pts: Pt[] = [];
      const steps = 18;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const noise = 1 + wobble * Math.sin(a * 3 + phase + k * 0.35) + wobble * 0.6 * Math.cos(a * 5 - phase);
        pts.push({ x: peak.x + Math.cos(a) * radius * noise, y: peak.y + Math.sin(a) * radius * noise * 0.72 });
      }
      out.push(smoothPath(pts, true));
    }
  }
  return out;
}

/** Centres of the perforation holes around a stamp of size w×h. */
export function perforation(w: number, h: number, step = 9): Pt[] {
  const pts: Pt[] = [];
  const nx = Math.max(2, Math.round(w / step));
  const ny = Math.max(2, Math.round(h / step));
  for (let i = 0; i <= nx; i++) {
    const x = (w * i) / nx;
    pts.push({ x, y: 0 }, { x, y: h });
  }
  for (let j = 1; j < ny; j++) {
    const y = (h * j) / ny;
    pts.push({ x: 0, y }, { x: w, y });
  }
  return pts;
}

/** Postmark cancellation waves: `rows` parallel sine lines across width w. */
export function postmarkWaves(w: number, rows = 4, gap = 7, amp = 3): string[] {
  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    const y = r * gap + amp;
    let d = `M0 ${y}`;
    const seg = 12;
    for (let x = seg; x <= w; x += seg) {
      d += ` Q${x - seg / 2} ${y + (((x / seg) % 2) ? -amp : amp)} ${x} ${y}`;
    }
    lines.push(d);
  }
  return lines;
}

/** Two-letter mark for a destination: "Bali" → "BA", "New Zealand" → "NZ". */
export function placeInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? "T").slice(0, 2).toUpperCase();
}
