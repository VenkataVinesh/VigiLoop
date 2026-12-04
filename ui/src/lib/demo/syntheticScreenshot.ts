/**
 * Draws a SYNTHETIC phone-message screenshot from demo text, in the browser, so the demo can show
 * on-device OCR without using real scam screenshots. The image says it is synthetic.
 */
const W = 750;
const PAD = 40;
const BUBBLE_PAD = 28;
const FONT = '30px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const LINE = 42;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderSyntheticScreenshot(text: string, sender: string): Promise<Blob> {
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = FONT;
  const bubbleMax = W - 2 * PAD - 2 * BUBBLE_PAD - 80;
  const lines = wrap(measure, text, bubbleMax);
  const bubbleW = Math.max(...lines.map((l) => measure.measureText(l).width)) + 2 * BUBBLE_PAD;
  const bubbleH = lines.length * LINE + 2 * BUBBLE_PAD - (LINE - 30);
  const H = 260 + bubbleH + 120;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header: sender
  ctx.fillStyle = "#f2f2f7";
  ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = "#111111";
  ctx.font = 'bold 34px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText(sender, W / 2, 95);
  ctx.textAlign = "left";

  // Timestamp
  ctx.fillStyle = "#8e8e93";
  ctx.font = '24px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("09:41", W / 2, 215);
  ctx.textAlign = "left";

  // Incoming message bubble
  const bx = PAD;
  const by = 245;
  ctx.fillStyle = "#e9e9eb";
  ctx.beginPath();
  ctx.roundRect(bx, by, bubbleW, bubbleH, 28);
  ctx.fill();
  ctx.fillStyle = "#111111";
  ctx.font = FONT;
  lines.forEach((l, i) => ctx.fillText(l, bx + BUBBLE_PAD, by + BUBBLE_PAD + 24 + i * LINE));

  // Honest label
  ctx.fillStyle = "#8e8e93";
  ctx.font = 'italic 22px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("Synthetic demo image", W / 2, H - 40);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw demo image"))), "image/png"),
  );
}
