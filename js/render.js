// Draw a card payload (see buildCard) into the DOM.

// System font stacks only: nothing to download.
export const FONTS = {
  sans: { label: "Sans", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
  serif: { label: "Serif", stack: 'Charter, "Bitstream Charter", "Iowan Old Style", Georgia, Cambria, "Times New Roman", serif' },
  rounded: { label: "Rounded", stack: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Quicksand", system-ui, sans-serif' },
  narrow: { label: "Narrow", stack: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue Condensed", "Liberation Sans Narrow", sans-serif-condensed, sans-serif' },
  mono: { label: "Mono", stack: 'ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace' },
  casual: { label: "Casual", stack: '"Comic Sans MS", "Comic Neue", "Chalkboard SE", "Chalkboard", "Marker Felt", cursive, sans-serif' },
};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function renderCard(card, { footer = true } = {}) {
  const root = el("article", "card");
  root.style.setProperty("--rows", card.r);
  root.style.setProperty("--cols", card.c);
  root.style.setProperty("--grid", card.g || "#000");
  root.style.setProperty("--text", card.x || "#000");
  root.style.fontFamily = (FONTS[card.font] || FONTS.sans).stack;

  if (card.t) root.append(el("h1", "card-title", card.t));
  const grid = el("div", "card-grid");
  card.cells.forEach((v) => {
    const cell = el("div", v == null ? "cell free" : "cell");
    cell.append(el("span", "cell-text", v == null ? card.f || "FREE" : v));
    grid.append(cell);
  });
  root.append(grid);
  if (footer) root.append(el("p", "card-foot", `#${card.n}${card.s ? " · " + card.s : ""}`));
  return root;
}

// Shrink each cell's text until it fits. Font size is relative to the grid's
// width (cqi units), so the result holds at any size, including print.
export function fitText(root) {
  for (const cell of root.querySelectorAll(".cell")) {
    const span = cell.firstChild;
    cell.style.removeProperty("--fit");
    const cs = getComputedStyle(cell);
    const h = cell.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const w = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let fit = 1;
    const fits = () => span.scrollWidth <= w + 0.5 && span.offsetHeight <= h + 0.5;
    const shrinkTo = (min) => {
      while (!fits() && fit > min) {
        fit = Math.round((fit - 0.05) * 100) / 100;
        cell.style.setProperty("--fit", fit);
      }
    };
    // Shrink a little first; past that, break long words instead of
    // making the text tiny.
    cell.classList.remove("squeezed");
    shrinkTo(0.6);
    if (!fits()) {
      cell.classList.add("squeezed");
      shrinkTo(0.3);
    }
  }
}
