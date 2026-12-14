// card.html: render one card from the link.
import { decode } from "./codec.js";
import { renderCard, fitText } from "./render.js";

const out = document.getElementById("out");
document.getElementById("print").onclick = () => window.print();

function fail(msg) {
  out.innerHTML = "";
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = msg;
  out.append(p);
}

async function show() {
  if (location.hash.length < 2) return fail("This link has no card in it.");
  let card;
  try {
    card = await decode(location.hash);
  } catch {
    return fail("This card link is damaged or incomplete.");
  }
  if (!card || !Array.isArray(card.cells) || card.cells.length !== card.r * card.c) {
    return fail("This card link is damaged or incomplete.");
  }
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  const node = renderCard(card);
  sheet.append(node);
  out.replaceChildren(sheet);
  document.title = `${card.t || "Bingo"} #${card.n}`;
  await document.fonts.ready;
  fitText(node);
}

window.addEventListener("hashchange", show);
show();
