// Pack JSON into a compact URL-safe string: JSON -> UTF-8 -> deflate-raw -> base64url.
// A version prefix ("1.") leaves room to change the format later.

const PREFIX = "1.";

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encode(obj) {
  const json = new TextEncoder().encode(JSON.stringify(obj));
  return PREFIX + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

export async function decode(str) {
  str = decodeURIComponent(str.replace(/^#/, ""));
  if (!str.startsWith(PREFIX)) throw new Error("Unrecognized link format");
  const raw = await pipe(fromBase64Url(str.slice(PREFIX.length)), new DecompressionStream("deflate-raw"));
  return JSON.parse(new TextDecoder().decode(raw));
}
