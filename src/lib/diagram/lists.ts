import { BORDERS, INK, LINE_HEIGHT, PALE, PASTELS, ARROW, type Prim, type Scene } from "./scene";
import { maxLineWidth, textWidth, wrapText } from "./text";
import type { DiagramSpec } from "./spec";

// 並びで見せる図（年表・段階・やり取りの順番）。位置は文字の量から計算する

type Spec<T extends DiagramSpec["type"]> = Extract<DiagramSpec, { type: T }>;

// 年表：横長の枠なら横一列、それ以外は縦に並べる
export function layoutTimeline(spec: Spec<"timeline">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const blocks: Scene["blocks"] = [];
  const n = spec.events.length;
  const pad = f * 0.5;
  if (W >= H * 1.5 && n <= 6) {
    const colW = (W - pad * 2) / n;
    const textW = colW - f * 0.8;
    const labels = spec.events.map((e) => wrapText(e.label, textW, f * 0.9, 5));
    if (labels.some((l) => !l)) return null;
    if (spec.events.some((e) => textWidth(e.when, f) > textW)) return null;
    const lineH = Math.max(...labels.map((l) => l!.length)) * f * 0.9 * LINE_HEIGHT;
    const whenH = f * LINE_HEIGHT;
    const axisY = pad + whenH + f * 0.9;
    const total = axisY + f * 0.9 + lineH + pad;
    prims.push({ k: "path", d: `M${pad},${axisY} L${W - pad},${axisY}`, stroke: ARROW, sw: 4 });
    spec.events.forEach((e, i) => {
      const cx = pad + colW * (i + 0.5);
      const c = i % PASTELS.length;
      const pw = textWidth(e.when, f) + f * 1.2;
      prims.push({ k: "rect", x: cx - pw / 2, y: pad, w: pw, h: whenH, rx: whenH / 2, fill: PASTELS[c], shadow: true });
      prims.push({ k: "text", x: cx, y: pad + whenH / 2, lines: [e.when], size: f, weight: 700, fill: INK, anchor: "middle" });
      blocks.push({ x: cx - pw / 2, y: pad, w: pw, h: whenH });
      prims.push({ k: "circle", cx, cy: axisY, r: f * 0.55, fill: PASTELS[c], stroke: BORDERS[c], sw: 4, shadow: true });
      prims.push({ k: "text", x: cx, y: axisY + f * 0.9 + (labels[i]!.length * f * 0.9 * LINE_HEIGHT) / 2, lines: labels[i]!, size: f * 0.9, weight: 700, fill: PALE, anchor: "middle" });
      blocks.push({ x: cx - f * 0.5, y: axisY - f * 0.5, w: f, h: f });
    });
    return { w: W, h: total, prims, blocks };
  }
  // 縦：左に時期、真ん中に線と点、右に説明
  const whenW = Math.max(...spec.events.map((e) => textWidth(e.when, f))) + f * 0.4;
  const lineX = pad + whenW + f * 1.2;
  const textX = lineX + f * 1.2;
  const textW = W - textX - pad;
  if (textW < f * 4) return null;
  let y = pad;
  const rows: { y: number; h: number; lines: string[]; e: (typeof spec.events)[number] }[] = [];
  for (const e of spec.events) {
    const lines = wrapText(e.label, textW, f, 3);
    if (!lines) return null;
    const h = Math.max(f * LINE_HEIGHT, lines.length * f * LINE_HEIGHT);
    rows.push({ y, h, lines, e });
    y += h + f * 1.1;
  }
  const total = y - f * 1.1 + pad;
  prims.push({ k: "path", d: `M${lineX},${pad} L${lineX},${total - pad}`, stroke: ARROW, sw: 4 });
  rows.forEach((r, i) => {
    const cy = r.y + r.h / 2;
    const c = i % PASTELS.length;
    const pw = textWidth(r.e.when, f) + f * 1.2;
    prims.push({ k: "rect", x: pad + whenW + f * 0.3 - pw, y: cy - f * 0.8, w: pw, h: f * 1.6, rx: f * 0.8, fill: PASTELS[c], shadow: true });
    prims.push({ k: "text", x: pad + whenW, y: cy, lines: [r.e.when], size: f, weight: 700, fill: INK, anchor: "end" });
    blocks.push({ x: pad + whenW + f * 0.3 - pw, y: cy - f * 0.8, w: pw, h: f * 1.6 });
    prims.push({ k: "circle", cx: lineX, cy, r: f * 0.55, fill: PASTELS[c], stroke: BORDERS[c], sw: 4, shadow: true });
    prims.push({ k: "text", x: textX, y: cy, lines: r.lines, size: f, weight: 700, fill: PALE, anchor: "start" });
    blocks.push({ x: lineX - f * 0.5, y: cy - f * 0.5, w: f, h: f });
  });
  return { w: W, h: total, prims, blocks };
}

// 段階の図：番号付きのカードを並べる。横長の枠なら横に、それ以外は縦に
export function layoutSteps(spec: Spec<"steps">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const blocks: Scene["blocks"] = [];
  const n = spec.steps.length;
  const pad = f * 0.5;
  const gap = f * 1.3;
  const horizontal = W >= H * 1.4 && n <= 4;
  const cardW = horizontal ? (W - pad * 2 - gap * (n - 1)) / n : W - pad * 2;
  const inner = cardW - f * 1.6;
  const cards = spec.steps.map((s) => {
    const title = wrapText(s.title, horizontal ? inner : inner - f * 2.4, f * 1.05, 2);
    const text = s.text ? wrapText(s.text, horizontal ? inner : inner - f * 2.4, f * 0.85, horizontal ? 5 : 3) : [];
    return title && text ? { title, text } : null;
  });
  if (cards.some((c) => !c)) return null;
  const heightOf = (c: { title: string[]; text: string[] }) =>
    c.title.length * f * 1.05 * LINE_HEIGHT + (c.text.length ? f * 0.4 + c.text.length * f * 0.85 * LINE_HEIGHT : 0) + f * 1.2 + (horizontal ? f * 2.4 : 0);
  const cardH = Math.max(...cards.map((c) => heightOf(c!)));
  cards.forEach((c, i) => {
    const x = horizontal ? pad + i * (cardW + gap) : pad;
    const y = horizontal ? pad : pad + i * (cardH + gap);
    const k = i % PASTELS.length;
    prims.push({ k: "rect", x, y, w: cardW, h: cardH, rx: 14, fill: PASTELS[k], stroke: BORDERS[k], sw: 3, shadow: true });
    blocks.push({ x, y, w: cardW, h: cardH });
    // 番号の丸：横並びは上、縦並びは左
    const r = f * 0.85;
    const nx = horizontal ? x + cardW / 2 : x + f * 0.8 + r;
    const ny = horizontal ? y + f * 0.6 + r : y + cardH / 2;
    prims.push({ k: "circle", cx: nx, cy: ny, r, fill: INK, stroke: BORDERS[k], sw: 3 });
    prims.push({ k: "text", x: nx, y: ny, lines: [String(i + 1)], size: f, weight: 700, fill: PALE, anchor: "middle" });
    const tx = horizontal ? x + cardW / 2 : nx + r + f * 0.8;
    const anchor = horizontal ? "middle" : "start";
    const bodyH = c!.title.length * f * 1.05 * LINE_HEIGHT + (c!.text.length ? f * 0.4 + c!.text.length * f * 0.85 * LINE_HEIGHT : 0);
    const top = horizontal ? ny + r + f * 0.6 : y + (cardH - bodyH) / 2;
    prims.push({ k: "text", x: tx, y: top + (c!.title.length * f * 1.05 * LINE_HEIGHT) / 2, lines: c!.title, size: f * 1.05, weight: 700, fill: INK, anchor });
    if (c!.text.length) {
      const ty = top + c!.title.length * f * 1.05 * LINE_HEIGHT + f * 0.4;
      prims.push({ k: "text", x: tx, y: ty + (c!.text.length * f * 0.85 * LINE_HEIGHT) / 2, lines: c!.text, size: f * 0.85, weight: 400, fill: INK, anchor });
    }
    // 次のカードへの矢印
    if (i < n - 1) {
      const d = horizontal
        ? `M${x + cardW + f * 0.2},${y + cardH / 2} L${x + cardW + gap - f * 0.2},${y + cardH / 2}`
        : `M${x + cardW / 2},${y + cardH + f * 0.2} L${x + cardW / 2},${y + cardH + gap - f * 0.2}`;
      prims.push({ k: "path", d, stroke: ARROW, sw: 4, arrow: true });
    }
  });
  const w = horizontal ? W : W;
  const h = horizontal ? cardH + pad * 2 : pad * 2 + n * cardH + (n - 1) * gap;
  return { w, h, prims, blocks };
}

// やり取りの順番：上に登場者、縦の点線、上から下へ矢印
export function layoutSequence(spec: Spec<"sequence">, f: number, W: number): Scene | null {
  const prims: Prim[] = [];
  const blocks: Scene["blocks"] = [];
  const n = spec.actors.length;
  const pad = f * 0.5;
  const colW = (W - pad * 2) / n;
  const cx = (name: string) => pad + colW * (spec.actors.indexOf(name) + 0.5);
  const actorLines = spec.actors.map((a) => wrapText(a, colW - f * 0.8, f, 2));
  if (actorLines.some((l) => !l)) return null;
  const actorH = Math.max(...actorLines.map((l) => l!.length)) * f * LINE_HEIGHT + f * 1.1;
  const rows = spec.messages.map((m) => {
    const span = Math.abs(cx(m.to) - cx(m.from));
    const lines = wrapText(m.label, Math.max(span - f * 0.6, f * 5), f * 0.9, 3);
    return lines ? { m, lines } : null;
  });
  if (rows.some((r) => !r)) return null;
  let y = pad + actorH + f * 1.2;
  const lifeTop = pad + actorH;
  const placed: { y: number; r: NonNullable<(typeof rows)[number]> }[] = [];
  for (const r of rows) {
    const h = r!.lines.length * f * 0.9 * LINE_HEIGHT;
    placed.push({ y: y + h, r: r! });
    y += h + f * 1.3;
  }
  const bottom = y - f * 0.3;
  spec.actors.forEach((a, i) => {
    const x = cx(a);
    const k = i % PASTELS.length;
    prims.push({ k: "path", d: `M${x},${lifeTop} L${x},${bottom}`, stroke: ARROW, sw: 2, dash: "8 8" });
    const w = Math.min(colW - f * 0.4, maxLineWidth(actorLines[i]!, f) + f * 1.2);
    prims.push({ k: "rect", x: x - w / 2, y: pad, w, h: actorH, rx: 10, fill: PASTELS[k], stroke: BORDERS[k], sw: 3, shadow: true });
    prims.push({ k: "text", x, y: pad + actorH / 2, lines: actorLines[i]!, size: f, weight: 700, fill: INK, anchor: "middle" });
    blocks.push({ x: x - w / 2, y: pad, w, h: actorH });
  });
  for (const { y: ay, r } of placed) {
    const x1 = cx(r.m.from);
    const x2 = cx(r.m.to);
    const dir = Math.sign(x2 - x1);
    prims.push({ k: "path", d: `M${x1 + dir * 4},${ay} L${x2 - dir * 4},${ay}`, stroke: ARROW, sw: 3.5, arrow: true });
    prims.push({ k: "text", x: (x1 + x2) / 2, y: ay - f * 0.2 - (r.lines.length * f * 0.9 * LINE_HEIGHT) / 2, lines: r.lines, size: f * 0.9, weight: 700, fill: PALE, anchor: "middle" });
  }
  return { w: W, h: bottom + pad, prims, blocks };
}
