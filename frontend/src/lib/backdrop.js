/**
 * Turns an item's photo into the soft backdrop behind the glass: tiny, blurred,
 * and pushed light or dark so text on the panes stays readable.
 */
const W = 48, H = 30, made = new Map();

function blur(px, radius) {
  const src = Float32Array.from(px), out = new Float32Array(px.length);
  const pass = (from, to, dx, dy) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.min(W - 1, Math.max(0, x + k * dx)), sy = Math.min(H - 1, Math.max(0, y + k * dy));
        sum += from[(sy * W + sx) * 4 + c];
      }
      to[(y * W + x) * 4 + c] = sum / (radius * 2 + 1);
    }
  };
  for (let i = 0; i < 3; i++) { pass(src, out, 1, 0); pass(out, src, 0, 1); }
  return src;
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d")];
}

export async function photoBackdrop(url, dark) {
  const key = `${dark}${url}`;
  if (made.has(key)) return made.get(key);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();

  const [small, ctx] = canvas(W, H);
  const scale = Math.max(W / img.width, H / img.height);
  ctx.drawImage(img, (W - img.width * scale) / 2, (H - img.height * scale) / 2, img.width * scale, img.height * scale);
  const data = ctx.getImageData(0, 0, W, H), px = blur(data.data, 4);
  for (let i = 0; i < px.length; i += 4) {
    const grey = px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    for (let c = 0; c < 3; c++) {
      const v = Math.min(255, Math.max(0, grey + (px[i + c] - grey) * 1.75));
      data.data[i + c] = dark ? (12 + v * 0.22) * 0.62 + [18, 30, 48][c] * 0.38 : 150 + v * 0.41;
    }
    data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);

  const [large, big] = canvas(640, 400);
  big.imageSmoothingQuality = "high";
  big.drawImage(small, 0, 0, 640, 400);
  // A little grain keeps the wide gradients from showing bands.
  const grain = big.getImageData(0, 0, 640, 400);
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 3;
    for (let c = 0; c < 3; c++) grain.data[i + c] += n;
  }
  big.putImageData(grain, 0, 0);
  const out = large.toDataURL("image/webp", 0.92);
  made.set(key, out);
  return out;
}
