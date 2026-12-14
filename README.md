# Bingo Card Maker

A static, dependency-free bingo card generator. Plain HTML, CSS and JavaScript; no build step, no CDNs. GitHub Pages serves it straight from the root of `main`.

## How it works

- **Template page (`index.html`):** enter items (one per line), grid size, free space, colors and font. The whole template is stored in the URL hash, so a bookmark or a shared link reopens it. Templates are also saved in `localStorage`, along with the highest card number made, so you can come back and make more cards without duplicates.
- **Cards:** make a batch either as a printable page (`print.html`, one card per printed page) or as individual links (`card.html`). A card link carries only that card's squares, title and styling. It has no link back to the template and doesn't reveal the rest of the item list.
- **Checking a card:** paste a card link into the template page to confirm it came from that template unchanged.

## Details

- **Encoding:** JSON, compressed with the browser's `CompressionStream("deflate-raw")`, then base64url. Links start with `1.` as a format version.
- **Stable randomness:** each card's seed is SHA-256 of the template's item list, grid size and free-space setting, plus the card number. That seeds an `sfc32` PRNG feeding a Fisher-Yates shuffle with rejection sampling. Results are identical in every browser.
- **What affects the cards:** only the items, rows, columns and whether there is a free space. Each item is compared by a key (NFC-normalized, lowercased, whitespace removed) and the keys are sorted, so reordering lines, changing spacing or fixing capitalization doesn't change any card. Title, colors, font and free-space text can also be changed freely.
- **Fewer items than squares:** the list is reshuffled and drawn again, so items repeat. The editor warns when this happens.
- **Free space:** the center square; if the grid has no center (an even dimension), the four corners.
- **Signature:** each card carries a 12-hex-digit SHA-256 signature over the full template hash, card number and squares. The full template hash is never on the card, so it can't be recomputed without the item list.
- **Fonts:** system font stacks only, nothing to download.

## Running locally

Any static server works, e.g. `python3 -m http.server`. `CompressionStream` and `crypto.subtle` need a secure context, which `localhost` counts as.
