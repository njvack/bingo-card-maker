// index.html: the template editor.
import { encode, decode } from "./codec.js";
import {
  DEFAULTS, normalizeTemplate, cleanItems, itemKey, cellsNeeded, freeCells,
  templateHash, buildCard, verifyCard,
} from "./bingo.js";
import { FONTS, renderCard, fitText } from "./render.js";

const STORE_KEY = "bingo-card-maker:v1";
const PALETTE = [
  "#1a1a1a", "#5f6b73", "#1f3a93", "#2a6fdb", "#0f7c80", "#2e7d32",
  "#8a6d00", "#d35400", "#c0392b", "#b0306a", "#6a3d9a", "#7b4a2d",
];

const $ = (id) => document.getElementById(id);
const form = $("form");

let state = normalizeTemplate(DEFAULTS);
let hash = "";   // full template hash of the current state
let id = "";     // short id, the storage key

// ---------- storage ----------

function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveStore(store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (e) {
    console.warn("Could not save to localStorage", e);
  }
}

function maxCard() {
  return loadStore()[id]?.maxCard || 0;
}

// Save the current template. Optionally raise its highest card number.
function saveCurrent(madeUpTo = 0) {
  if (!cleanItems(state.items).length) return;
  const store = loadStore();
  const prev = store[id] || { maxCard: 0 };
  store[id] = { state, maxCard: Math.max(prev.maxCard, madeUpTo), updated: Date.now() };
  saveStore(store);
  renderSaved();
}

// Cosmetic edits (title, colors) keep the same id: refresh a saved copy in place.
function refreshSaved() {
  const store = loadStore();
  if (!store[id]) return;
  store[id].state = state;
  saveStore(store);
  renderSaved();
}

function renderSaved() {
  const store = loadStore();
  const list = $("saved");
  const entries = Object.entries(store).sort((a, b) => b[1].updated - a[1].updated);
  list.replaceChildren();
  if (!entries.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "Nothing saved yet.";
    list.append(li);
    return;
  }
  for (const [key, entry] of entries) {
    const t = normalizeTemplate(entry.state);
    const li = document.createElement("li");
    if (key === id) li.className = "current";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "linkish";
    open.textContent = t.title || "Untitled";
    open.onclick = () => loadState(t, true);
    const meta = document.createElement("span");
    meta.className = "muted";
    const n = cleanItems(t.items).length;
    meta.textContent = ` ${t.cols}×${t.rows} · ${n} item${n === 1 ? "" : "s"} · ${entry.maxCard} card${entry.maxCard === 1 ? "" : "s"} made · ${new Date(entry.updated).toLocaleDateString()}`;
    const del = document.createElement("button");
    del.type = "button";
    del.className = "linkish danger";
    del.textContent = "Remove";
    del.onclick = () => {
      if (!confirm(`Remove “${t.title || "Untitled"}” from this browser? Its links keep working.`)) return;
      const s = loadStore();
      delete s[key];
      saveStore(s);
      renderSaved();
      updateMade();
    };
    li.append(open, meta, " ", del);
    list.append(li);
  }
}

// ---------- form <-> state ----------

function buildSwatches() {
  for (const box of document.querySelectorAll(".swatches")) {
    const key = box.dataset.for;
    for (const color of PALETTE) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = color;
      b.dataset.color = color;
      b.title = color;
      b.setAttribute("aria-label", color);
      b.onclick = () => { state[key] = color; syncSwatches(); changed(); };
      box.append(b);
    }
    const custom = document.createElement("label");
    custom.className = "swatch custom";
    custom.title = "Pick any color";
    const input = document.createElement("input");
    input.type = "color";
    input.setAttribute("aria-label", "Custom color");
    input.oninput = () => { state[key] = input.value; syncSwatches(); changed(); };
    custom.append(input);
    box.append(custom);
  }
}

function syncSwatches() {
  for (const box of document.querySelectorAll(".swatches")) {
    const value = state[box.dataset.for].toLowerCase();
    let matched = false;
    for (const b of box.querySelectorAll("button.swatch")) {
      const on = b.dataset.color === value;
      matched ||= on;
      b.setAttribute("aria-pressed", on);
    }
    const custom = box.querySelector(".custom");
    const input = custom.querySelector("input");
    input.value = value;
    custom.style.setProperty("--c", value);
    custom.classList.toggle("on", !matched);
  }
}

function writeForm() {
  const f = form.elements;
  f.title.value = state.title;
  f.items.value = state.items.join("\n");
  f.rows.value = state.rows;
  f.cols.value = state.cols;
  f.free.checked = state.free;
  f.freeText.value = state.freeText;
  f.font.value = state.font in FONTS ? state.font : "sans";
  syncSwatches();
}

function readForm() {
  const f = form.elements;
  state = normalizeTemplate({
    ...state,
    title: f.title.value,
    items: f.items.value.split("\n"),
    rows: f.rows.value,
    cols: f.cols.value,
    free: f.free.checked,
    freeText: f.freeText.value,
    font: f.font.value,
  });
}

// ---------- derived UI ----------

function updateCounts() {
  const items = cleanItems(state.items);
  const need = cellsNeeded(state);
  const unique = new Set(items.map(itemKey)).size;
  $("item-count").textContent = `${items.length} item${items.length === 1 ? "" : "s"} · ${need} squares to fill per card`;
  const warn = $("item-warn");
  const msgs = [];
  if (items.length && items.length < need) {
    msgs.push(`Fewer items than squares: some items will appear twice on a card. Add ${need - items.length} more to avoid repeats.`);
  }
  if (unique < items.length) msgs.push(`${items.length - unique} duplicate line${items.length - unique === 1 ? "" : "s"} in the list.`);
  warn.textContent = msgs.join(" ");
  warn.hidden = !msgs.length;

  const free = freeCells(state.rows, state.cols, state.free);
  $("free-hint").textContent = !state.free ? "" :
    free.length === 1 ? "The free space goes in the center." :
    "This grid has no center square, so the four corners are free.";
  form.elements.freeText.disabled = !state.free;
}

function updateMade() {
  const made = maxCard();
  $("made").textContent = made ? `You've made cards up to #${made} from this template.` : "No cards made from this template yet.";
  const from = $("from");
  if (!from.dataset.touched) from.value = made + 1;
  updateDupWarn();
}

function range() {
  const from = Math.max(1, parseInt($("from").value, 10) || 1);
  const count = Math.min(500, Math.max(1, parseInt($("count").value, 10) || 1));
  return { from, to: from + count - 1 };
}

function updateDupWarn() {
  const { from } = range();
  const made = maxCard();
  const w = $("dup-warn");
  w.hidden = !(from <= made);
  w.textContent = `Cards #${from}–${Math.min(made, range().to)} were already made. Those numbers will produce the same cards as before.`;
}

let previewToken = 0;
async function updatePreview() {
  const token = ++previewToken;
  const box = $("preview");
  // Card #0 is the sample: real cards start at #1, so it never collides.
  const card = await buildCard(state, 0, hash);
  if (token !== previewToken) return;
  if (!card) {
    $("preview-label").textContent = "";
    box.innerHTML = '<p class="muted">Add some items to see a card.</p>';
    return;
  }
  $("preview-label").textContent = "sample card #0";
  const node = renderCard(card);
  box.replaceChildren(node);
  fitText(node);
}

// ---------- change handling ----------

let hashTimer = 0;
// Resolves once `hash` and `id` match `state`; actions wait on it.
let pending = Promise.resolve();
function changed(opts) {
  pending = applyChange(opts);
  return pending;
}
async function applyChange({ updateUrl = true } = {}) {
  updateCounts();
  const newHash = await templateHash(state);
  const idChanged = newHash !== hash;
  hash = newHash;
  id = hash.slice(0, 16);
  if (idChanged) {
    $("from").dataset.touched = "";
    updateMade();
    renderSaved();
  } else {
    refreshSaved();
  }
  updatePreview();
  if (updateUrl) {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(async () => {
      history.replaceState(null, "", "#" + (await encode(state)));
    }, 300);
  }
}

async function loadState(t, push = false) {
  state = normalizeTemplate(t);
  writeForm();
  hash = "";
  await changed({ updateUrl: false });
  const url = "#" + (await encode(state));
  if (push) history.pushState(null, "", url);
  else history.replaceState(null, "", url);
  window.scrollTo({ top: 0 });
}

async function loadFromHash() {
  if (location.hash.length > 2) {
    try {
      return await loadState(await decode(location.hash));
    } catch {
      console.warn("Could not read template from URL");
    }
  }
  const recent = Object.values(loadStore()).sort((a, b) => b.updated - a.updated)[0];
  await loadState(recent ? recent.state : DEFAULTS);
}

// ---------- actions ----------

function cardBase() {
  return new URL("card.html", location.href).href.split("#")[0];
}

async function makeLinks() {
  await pending;
  if (!cleanItems(state.items).length) return;
  const { from, to } = range();
  const lines = [];
  for (let n = from; n <= to; n++) {
    const card = await buildCard(state, n, hash);
    lines.push(`#${n}\t${cardBase()}#${await encode(card)}`);
  }
  saveCurrent(to);
  $("links-text").value = lines.join("\n");
  $("links-out").hidden = false;
  $("copy-status").textContent = "";
  advance();
}

async function openPrint() {
  if (!cleanItems(state.items).length) return;
  // Open the tab now, while the click still counts as a user gesture, so
  // popup blockers allow it; fill in the address once the link is built.
  const win = window.open("", "_blank");
  await pending;
  const { from, to } = range();
  const url = new URL("print.html", location.href).href.split("#")[0] + "#" + (await encode({ tpl: state, from, to }));
  saveCurrent(to);
  if (win) win.location.href = url;
  else location.href = url;
  advance();
}

// After making cards, move the start number past the highest one made.
function advance() {
  $("from").dataset.touched = "";
  updateMade();
}

async function verify() {
  const out = $("verify-out");
  const text = $("verify-in").value.trim();
  out.hidden = false;
  out.className = "";
  const i = text.indexOf("#");
  if (i < 0) {
    out.textContent = "That doesn't look like a card link.";
    out.className = "warn";
    return;
  }
  let card;
  try {
    card = await decode(text.slice(i + 1));
  } catch {
    out.textContent = "That link is damaged or incomplete.";
    out.className = "warn";
    return;
  }
  await pending;
  const r = await verifyCard(state, card);
  out.textContent = (r.ok ? "✓ " : "✗ ") + r.reason;
  out.className = r.ok ? "ok" : "warn";
}

// ---------- setup ----------

for (const [key, { label }] of Object.entries(FONTS)) {
  form.elements.font.append(new Option(label, key));
}
buildSwatches();

// The item list updates on a new line, a paste or cut, or leaving the box
// (the change event), so the preview doesn't reshuffle on every keystroke.
const ITEM_COMMITS = new Set(["insertLineBreak", "insertParagraph", "insertFromPaste", "insertFromDrop", "deleteByCut"]);
form.addEventListener("input", (e) => {
  if (e.target.name === "items" && !ITEM_COMMITS.has(e.inputType)) return;
  readForm();
  changed();
});
form.addEventListener("change", () => { readForm(); changed(); });
$("from").addEventListener("input", (e) => { e.target.dataset.touched = "1"; updateDupWarn(); });
$("count").addEventListener("input", updateDupWarn);
$("print").onclick = openPrint;
$("links").onclick = makeLinks;
$("verify").onclick = verify;
$("verify-in").addEventListener("keydown", (e) => { if (e.key === "Enter") verify(); });
$("save").onclick = async () => {
  await pending;
  if (!cleanItems(state.items).length) {
    $("save-status").textContent = "Add some items first.";
    return;
  }
  saveCurrent();
  $("save-status").textContent = "Saved.";
  setTimeout(() => ($("save-status").textContent = ""), 2000);
};
$("copy-links").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("links-text").value);
    $("copy-status").textContent = "Copied.";
  } catch {
    $("links-text").select();
    $("copy-status").textContent = "Press Ctrl/⌘+C to copy.";
  }
};
$("new-template").onclick = () => loadState(DEFAULTS, true);
window.addEventListener("popstate", loadFromHash);
window.addEventListener("resize", () => {
  const node = $("preview").firstChild;
  if (node?.classList?.contains("card")) fitText(node);
});

loadFromHash();
