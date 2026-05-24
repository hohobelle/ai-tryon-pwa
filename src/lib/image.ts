import sharp from "sharp";

export function parseDataUrl(dataUrl: string): Buffer {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Buffer.from(base64, "base64");
}

export function toDataUrl(buffer: Buffer, mime: "image/png" | "image/jpeg" = "image/png"): string {
  return "data:" + mime + ";base64," + buffer.toString("base64");
}

export async function urlToDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch output image: ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "image/png";
  const arrayBuffer = await response.arrayBuffer();
  return toDataUrl(Buffer.from(arrayBuffer), contentType.includes("jpeg") ? "image/jpeg" : "image/png");
}

export async function normalizeImage(dataUrl: string, width = 1024): Promise<Buffer> {
  const input = parseDataUrl(dataUrl);
  return sharp(input)
    .rotate()
    .resize({ width, withoutEnlargement: true, fit: "inside" })
    .jpeg({ quality: 90 })
    .toBuffer();
}

export async function blendImages(personDataUrl: string, clothDataUrl: string, opacity: number): Promise<string> {
  const person = await normalizeImage(personDataUrl);
  const cloth = await normalizeImage(clothDataUrl);
  const personMeta = await sharp(person).metadata();
  const width = personMeta.width ?? 768;
  const height = personMeta.height ?? 1024;
  const clothResized = await sharp(cloth)
    .resize({ width: Math.floor(width * 0.66), height: Math.floor(height * 0.55), fit: "inside" })
    .png()
    .toBuffer();
  const overlayMeta = await sharp(clothResized).metadata();
  const left = Math.floor((width - (overlayMeta.width ?? 100)) / 2);
  const top = Math.floor(height * 0.24);
  const clothWithAlpha = await sharp(clothResized).ensureAlpha(opacity).png().toBuffer();
  const mixed = await sharp(person)
    .composite([{ input: clothWithAlpha, left, top, blend: "over" }])
    .jpeg({ quality: 92 })
    .toBuffer();
  return toDataUrl(mixed, "image/jpeg");
}

export async function createBinaryMask(
  width: number,
  height: number,
  strokes: { points: { x: number; y: number }[]; brushSize: number; mode: "draw" | "erase" }[]
): Promise<string> {
  const channels = new Uint8ClampedArray(width * height);
  const drawCircle = (cx: number, cy: number, radius: number, value: number) => {
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= radius * radius) channels[y * width + x] = value;
      }
    }
  };
  for (const stroke of strokes) {
    const value = stroke.mode === "draw" ? 255 : 0;
    const radius = Math.max(2, Math.floor(stroke.brushSize / 2));
    for (let i = 0; i < stroke.points.length - 1; i += 1) {
      const p0 = stroke.points[i];
      const p1 = stroke.points[i + 1];
      const steps = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y), 1);
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        drawCircle(p0.x + (p1.x - p0.x) * t, p0.y + (p1.y - p0.y) * t, radius, value);
      }
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < channels.length; i += 1) {
    const value = channels[i];
    const k = i * 4;
    rgba[k] = value;
    rgba[k + 1] = value;
    rgba[k + 2] = value;
    rgba[k + 3] = 255;
  }
  const buffer = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return toDataUrl(buffer, "image/png");
}
