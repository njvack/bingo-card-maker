// Core card logic: template normalization, seeded shuffling, signatures.
// Everything here must give identical results in every browser, so it uses only
// SHA-256, 32-bit integer math, and code-unit string sorting (no locale rules).

export const MIN_SIZE = 2;
export const MAX_SIZE = 10;

export const DEFAULTS = {
  title: "BINGO",
  items: [],
  rows: 5,
  cols: 5,
  free: true,
  freeText: "FREE",
  grid: "#1f3a93",
  text: "#1a1a1a",
  font: "sans",
};

function clampSize(n) {
  n = Math.round(Number(n));
  if (!Number.isFinite(n)) return 5;
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
}

// Fill in defaults and clean up a template state object.
export function normalizeTemplate(t) {
  const s = { ...DEFAULTS, ...(t || {}) };
  s.rows = clampSize(s.rows);
  s.cols = clampSize(s.cols);
  s.free = Boolean(s.free);
  s.items = Array.isArray(s.items) ? s.items.map(String) : [];
  return s;
}

// An item's identity for seeding and checking: NFC-normalized, lowercased,
// all whitespace removed. toLowerCase() is locale-independent, so this is
// the same in every browser.
export function itemKey(item) {
  return item.normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

function byCodeUnit(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// The items that count, as typed (trimmed), sorted by key so that the list's
// order, spacing and capitalization don't change any card.
export function cleanItems(items) {
  return items
    .map((x) => x.normalize("NFC").trim())
    .filter((x) => itemKey(x))
    .map((x) => [itemKey(x), x])
    .sort((a, b) => byCodeUnit(a[0], b[0]) || byCodeUnit(a[1], b[1]))
    .map(([, x]) => x);
}

// Free cells: the center if there is one, otherwise the four corners.
export function freeCells(rows, cols, free) {
  if (!free) return [];
  if (rows % 2 === 1 && cols % 2 === 1) return [((rows - 1) / 2) * cols + (cols - 1) / 2];
  return [...new Set([0, cols - 1, (rows - 1) * cols, rows * cols - 1])];
}

export function cellsNeeded(t) {
  return t.rows * t.cols - freeCells(t.rows, t.cols, t.free).length;
}

// Only these fields decide which items land where. Title, colors, font, the
// free-space label, and the items' order, spacing and capitalization are
// cosmetic and can change without changing any card.
function seedKey(t) {
  return JSON.stringify(["bingo-v2", cleanItems(t.items).map(itemKey), t.rows, t.cols, t.free]);
}

const cellKeys = (cells) => cells.map((c) => (c == null ? null : itemKey(c)));

async function sha256(str) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)));
}

function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Full template hash (hex). Card holders never see this; it keys signatures.
export async function templateHash(t) {
  return hex(await sha256(seedKey(t)));
}

// Short id used for local storage.
export async function templateId(t) {
  return (await templateHash(t)).slice(0, 16);
}

// sfc32: small, fast, 32-bit-only PRNG. Same output everywhere.
function sfc32(a, b, c, d) {
  return function () {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
}

// Unbiased integer in [0, n) via rejection sampling.
function randInt(next, n) {
  const limit = 0x100000000 - (0x100000000 % n);
  let x;
  do x = next(); while (x >= limit);
  return x % n;
}

function shuffle(arr, next) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(next, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function rngFor(t, n) {
  const d = await sha256(seedKey(t) + "\n" + n);
  const v = new DataView(d.buffer);
  const next = sfc32(v.getUint32(0), v.getUint32(4), v.getUint32(8), v.getUint32(12));
  for (let i = 0; i < 15; i++) next();
  return next;
}

// Cells for card n in row-major order; null marks a free space.
// With fewer items than cells, the list is reshuffled and drawn again.
export async function cardCells(t, n) {
  const items = cleanItems(t.items);
  if (!items.length) return null;
  const next = await rngFor(t, n);
  const need = cellsNeeded(t);
  const pool = [];
  while (pool.length < need) pool.push(...shuffle(items, next));
  const free = new Set(freeCells(t.rows, t.cols, t.free));
  const cells = [];
  let k = 0;
  for (let i = 0; i < t.rows * t.cols; i++) cells.push(free.has(i) ? null : pool[k++]);
  return cells;
}

export async function signCard(hash, n, cells) {
  // Signed by key, so fixing an item's spacing or capitalization later
  // doesn't invalidate cards already handed out.
  return hex(await sha256(JSON.stringify(["bingo-sig-v2", hash, n, cellKeys(cells)]))).slice(0, 12);
}

// The self-contained payload for a card link. No item list, no template link.
export async function buildCard(t, n, hash) {
  const cells = await cardCells(t, n);
  if (!cells) return null;
  hash = hash || (await templateHash(t));
  return {
    t: t.title,
    r: t.rows,
    c: t.cols,
    cells,
    f: t.freeText,
    n,
    g: t.grid,
    x: t.text,
    font: t.font,
    s: await signCard(hash, n, cells),
  };
}

// Check a decoded card against a template.
// Returns { ok, reason } where reason explains a failure.
export async function verifyCard(t, card) {
  if (!card || !Array.isArray(card.cells) || !Number.isInteger(card.n)) {
    return { ok: false, reason: "That link doesn't contain a card." };
  }
  if (card.r !== t.rows || card.c !== t.cols) {
    return { ok: false, reason: `Card is ${card.r}×${card.c}; this template is ${t.rows}×${t.cols}.` };
  }
  const hash = await templateHash(t);
  const expected = await cardCells(t, card.n);
  const sig = await signCard(hash, card.n, card.cells);
  const same = expected && JSON.stringify(cellKeys(expected)) === JSON.stringify(cellKeys(card.cells));
  if (same && sig === card.s) return { ok: true, reason: `Card #${card.n} matches this template.` };
  if (same) return { ok: false, reason: `Card #${card.n} has the right squares but its signature doesn't match.` };
  if (sig === card.s) return { ok: false, reason: "Signature matches but squares differ (this shouldn't happen)." };
  return { ok: false, reason: `Card #${card.n} does not match this template. It was edited or made from a different item list.` };
}
