// print.html: render a run of cards, one per printed page.
// The link holds the template plus a range: { tpl, from, to }.
import { decode } from "./codec.js";
import { normalizeTemplate, templateHash, buildCard } from "./bingo.js";
import { renderCard, fitText } from "./render.js";

const MAX_CARDS = 500;
const out = document.getElementById("out");
document.getElementById("print").onclick = () => window.print();

function fail(msg) {
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = msg;
  out.replaceChildren(p);
}

async function show() {
  let data;
  try {
    data = await decode(location.hash);
  } catch {
    return fail("This link is damaged or incomplete.");
  }
  const t = normalizeTemplate(data.tpl);
  const from = Math.max(1, data.from | 0);
  const to = Math.min(from + MAX_CARDS - 1, data.to | 0);
  if (to < from) return fail("No cards to print.");
  const hash = await templateHash(t);
  const sheets = [];
  for (let n = from; n <= to; n++) {
    const card = await buildCard(t, n, hash);
    if (!card) return fail("This template has no items.");
    const sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.append(renderCard(card));
    sheets.push(sheet);
  }
  out.replaceChildren(...sheets);
  const count = to - from + 1;
  document.getElementById("note").textContent =
    count === 1 ? `Card #${from}` : `Cards #${from}–${to} (${count} pages)`;
  document.title = `${t.title || "Bingo"} #${from}–${to}`;
  await document.fonts.ready;
  for (const s of sheets) fitText(s.firstChild);
}

show();
