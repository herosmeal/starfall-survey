// The star system: what each site is, where it orbits, and what it holds.
// Sites drift on fixed circular orbits, so a site's position at any mission
// second is a pure function of time — the same seed always replays the
// same system. The outer belt pays more: richer sites sit further out,
// further from the station's safe refuel.

/** Resource kinds and the cargo they fill. */
export const RESOURCE_LABELS = {
  iron: 'Iron ore',
  bio: 'Biosamples',
  crystal: 'Star crystals',
  salvage: 'Salvage',
  data: 'Precursor data',
  fuel: 'Helium-3',
};

/** Survey points each site is worth once its survey is complete. */
const SITE_DEFS = [
  {
    id: 'haven', name: 'Haven Station', kind: 'station',
    orbit: 520, radius: 34, value: 0,
    blurb: 'Home base. Dock close to refuel and shelter from the flare.',
    resource: null,
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'planet',
    orbit: 820, radius: 46, value: 10,
    blurb: 'A scorched iron world, close and easy — thin pickings.',
    resource: { kind: 'iron', amount: 12 },
  },
  {
    id: 'verdant', name: 'Verdant', kind: 'planet',
    orbit: 1120, radius: 58, value: 12,
    blurb: 'Green continents under white cloud. Biosamples sell well.',
    resource: { kind: 'bio', amount: 10 },
  },
  {
    id: 'mirelle', name: 'Mirelle', kind: 'moon',
    orbit: 1420, radius: 30, value: 15,
    blurb: 'An ice moon with a dark ocean under the crust.',
    resource: { kind: 'bio', amount: 8 },
  },
  {
    id: 'brumal', name: 'Brumal', kind: 'giant',
    orbit: 1800, radius: 92, value: 18,
    blurb: 'A banded gas giant. Skim its clouds to scoop Helium-3 fuel.',
    resource: { kind: 'fuel', amount: 40 },
  },
  {
    id: 'halcyon', name: 'SS Halcyon', kind: 'derelict',
    orbit: 2220, radius: 40, value: 20,
    blurb: 'A drifting colony ship, dark for forty years. Salvage aboard.',
    resource: { kind: 'salvage', amount: 14 },
  },
  {
    id: 'relay', name: 'Precursor Relay', kind: 'anomaly',
    orbit: 2620, radius: 36, value: 25,
    blurb: 'Something older than the colony hums here. It may answer back.',
    resource: { kind: 'data', amount: 10 },
  },
  {
    id: 'hoard', name: "Kestrel's Hoard", kind: 'asteroid',
    orbit: 3020, radius: 52, value: 30,
    blurb: 'The outer belt: star crystals, dense and unguarded — and far.',
    resource: { kind: 'crystal', amount: 16 },
  },
];

/** Palette per site kind: body colour, accent, and ring flag. */
const KIND_STYLE = {
  station: { color: '#c8d2e0', accent: '#7fd4ff', ring: false },
  planet: { color: '#c96a3b', accent: '#e8a06a', ring: false },
  moon: { color: '#9fb8cc', accent: '#dfeef7', ring: false },
  giant: { color: '#d8a95c', accent: '#8a6fb8', ring: true },
  derelict: { color: '#8a8f98', accent: '#ffb347', ring: false },
  anomaly: { color: '#b06fd8', accent: '#7ff0d4', ring: false },
  asteroid: { color: '#a89a80', accent: '#e8d27a', ring: false },
};

/**
 * Build the system's sites from the seeded RNG: each site keeps its orbit
 * radius and size, but its starting angle and drift speed are drawn so the
 * layout differs per seed while the balance stays the same.
 */
export function generateSites(rng) {
  return SITE_DEFS.map((def, index) => {
    const style = KIND_STYLE[def.kind];
    const site = {
      ...def,
      color: style.color,
      accent: style.accent,
      ring: style.ring,
      angle: rng.range(0, Math.PI * 2),
      // Outer sites drift slower; the station barely moves.
      orbitSpeed: (index === 0 ? 0.004 : 0.02) / Math.sqrt(def.orbit / 500),
      scanned: false,
      surveyed: false,
      scanProgress: 0,
    };
    // Verdant reads green, Mirelle reads ocean blue: fixed per-site hues.
    if (def.id === 'verdant') {
      site.color = '#4d9e5f';
      site.accent = '#9fe0ae';
    } else if (def.id === 'mirelle') {
      site.color = '#5f8fd0';
      site.accent = '#bcd8f5';
    }
    return site;
  });
}

/** A site's world position at mission time t (seconds). */
export function sitePosition(site, t) {
  const angle = site.angle + site.orbitSpeed * t;
  return { x: Math.cos(angle) * site.orbit, y: Math.sin(angle) * site.orbit };
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The nearest site to a point, with its distance. */
export function nearestSite(sites, x, y, t) {
  let best = null;
  let bestDist = Infinity;
  for (const site of sites) {
    const pos = sitePosition(site, t);
    const d = distance(x, y, pos.x, pos.y) - site.radius;
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return { site: best, distance: bestDist };
}

/** The site whose body contains a world point, or null. */
export function siteAtPoint(sites, x, y, t) {
  for (const site of sites) {
    const pos = sitePosition(site, t);
    if (distance(x, y, pos.x, pos.y) <= site.radius + 14) return site;
  }
  return null;
}

/** Human-readable resource line for a scanned site, hidden before scanning. */
export function resourceLine(site) {
  if (!site.resource) return 'No resources — a waystation, not a find.';
  const label = RESOURCE_LABELS[site.resource.kind];
  if (!site.scanned) return 'Unscanned — fly close and scan to reveal its yield.';
  return `${label}: ${site.resource.amount} units · Survey +${site.value} pts`;
}

/** Short kind label for the HUD and log. */
export function kindLabel(kind) {
  return {
    station: 'Station', planet: 'Planet', moon: 'Moon', giant: 'Gas giant',
    derelict: 'Derelict', anomaly: 'Anomaly', asteroid: 'Asteroid belt',
  }[kind] ?? kind;
}
