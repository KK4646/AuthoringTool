import { ACCENT, ARROW, BORDERS, LINE_HEIGHT, PALE, PASTELS, textBox, type Box, type Prim, type Scene } from "./scene";
import { maxLineWidth, textWidth, wrapText } from "./text";
import type { DiagramSpec } from "./spec";

// 数値の図（円・横棒・折れ線・4象限）。枠いっぱいに作るので、内容の大きさは枠と同じ

type Spec<T extends DiagramSpec["type"]> = Extract<DiagramSpec, { type: T }>;

const fmt = (v: number, unit: string) => `${Math.round(v * 100) / 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + unit;

// 円グラフ：円と、名前・値・割合の凡例
export function layoutPie(spec: Spec<"pie">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const pad = f * 0.6;
  const total = spec.items.reduce((s, it) => s + it.value, 0);
  const side = W >= H * 1.1;
  const gap = f * 1.2;
  const D = side ? Math.min(H - pad * 2, W * 0.46) : Math.min(W - pad * 2, H * 0.52);
  if (D < f * 6) return null;
  const cx = side ? pad + D / 2 : W / 2;
  const cy = side ? H / 2 : pad + D / 2;
  const r = D / 2;

  let angle = -Math.PI / 2;
  spec.items.forEach((it, i) => {
    const sweep = (it.value / total) * Math.PI * 2;
    const a2 = angle + sweep;
    const p = (a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
    prims.push({
      k: "path",
      d: `M${cx},${cy} L${p(angle)} A${r},${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${p(a2)} Z`,
      fill: PASTELS[i % PASTELS.length],
      stroke: "#24365A",
      sw: 3,
    });
    angle = a2;
  });

  // 真ん中をくり抜いてドーナツにし、合計を入れる
  const hole = r * 0.52;
  prims.push({ k: "circle", cx, cy, r: hole, fill: "#24365A" });
  const totalText = fmt(total, spec.unit === "%" ? "" : spec.unit);
  if (spec.unit !== "%" && textWidth(totalText, f * 1.1) < hole * 1.6) {
    prims.push({ k: "text", x: cx, y: cy - f * 0.55, lines: ["合計"], size: f * 0.8, weight: 700, fill: "#A9C4EE", anchor: "middle" });
    prims.push({ k: "text", x: cx, y: cy + f * 0.6, lines: [totalText], size: f * 1.1, weight: 700, fill: PALE, anchor: "middle" });
  }

  // 凡例
  const lx = side ? pad + D + gap : pad;
  const lw = W - lx - pad;
  const swatch = f * 0.9;
  const rows = spec.items.map((it) => {
    const pct = Math.round((it.value / total) * 100);
    // 単位がすでに % なら、割合を重ねて出さない
    const text = spec.unit === "%" ? `${it.label}　${fmt(it.value, spec.unit)}` : `${it.label}　${fmt(it.value, spec.unit)}（${pct}%）`;
    return wrapText(text, lw - swatch - f * 0.6, f, 2);
  });
  if (rows.some((x) => !x) || lw < f * 6) return null;
  const heights = rows.map((l) => Math.max(swatch, l!.length * f * LINE_HEIGHT) + f * 0.5);
  const legendH = heights.reduce((a, b) => a + b, 0);
  const room = side ? H - pad * 2 : H - (pad + D + gap) - pad;
  if (legendH > room) return null;
  let y = side ? (H - legendH) / 2 : pad + D + gap;
  rows.forEach((lines, i) => {
    const h = heights[i];
    prims.push({ k: "rect", x: lx, y: y + (h - swatch) / 2, w: swatch, h: swatch, rx: 4, fill: PASTELS[i % PASTELS.length], stroke: BORDERS[i % BORDERS.length], sw: 2 });
    prims.push({ k: "text", x: lx + swatch + f * 0.6, y: y + h / 2, lines: lines!, size: f, weight: 700, fill: PALE, anchor: "start" });
    y += h;
  });
  return { w: W, h: H, prims, blocks: [{ x: cx - r, y: cy - r, w: D, h: D }] };
}

// 横棒グラフ：左に名前、右へ伸びる棒、先に値
export function layoutBar(spec: Spec<"bar">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const pad = f * 0.6;
  const labelMax = Math.min(W * 0.36, f * 11);
  const labels = spec.items.map((it) => wrapText(it.label, labelMax, f, 2));
  if (labels.some((l) => !l)) return null;
  const labelW = Math.max(...labels.map((l) => maxLineWidth(l!, f)));
  const valueTexts = spec.items.map((it) => fmt(it.value, spec.unit));
  const valueW = Math.max(...valueTexts.map((t) => textWidth(t, f))) + f * 0.5;
  const gap = f * 0.8;
  const barX = pad + labelW + gap;
  const barMax = W - pad - barX - valueW;
  if (barMax < W * 0.22) return null;
  const max = Math.max(...spec.items.map((it) => it.value));
  const n = spec.items.length;
  const need = Math.max(...labels.map((l) => l!.length * f * LINE_HEIGHT), f * 1.3) + f * 0.6;
  const rowH = Math.max(need, Math.min((H * 0.9 - pad * 2) / n, f * 3.4));
  const barH = Math.min(f * 1.5, rowH * 0.62);
  const total = rowH * n + pad * 2;
  spec.items.forEach((it, i) => {
    const cy = pad + rowH * (i + 0.5);
    const len = max > 0 ? Math.max(6, (it.value / max) * barMax) : 6;
    const k = i % PASTELS.length;
    prims.push({ k: "text", x: pad + labelW, y: cy, lines: labels[i]!, size: f, weight: 700, fill: PALE, anchor: "end" });
    prims.push({ k: "rect", x: barX, y: cy - barH / 2, w: barMax, h: barH, rx: 8, fill: "#2D4472" });
    prims.push({ k: "rect", x: barX, y: cy - barH / 2, w: len, h: barH, rx: 8, fill: PASTELS[k], stroke: BORDERS[k], sw: 2, shadow: true });
    prims.push({ k: "text", x: barX + barMax + f * 0.5, y: cy, lines: [valueTexts[i]], size: f, weight: 700, fill: PALE, anchor: "start" });
  });
  return { w: W, h: total, prims, blocks: [] };
}

// 折れ線グラフ：点に値を添え、下に項目名
export function layoutLine(spec: Spec<"line">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const pad = f * 0.6;
  const n = spec.points.length;
  const slotW = (W - pad * 2) / n;
  const cats = spec.points.map((p) => wrapText(p.label, slotW - f * 0.3, f * 0.9, 2));
  if (cats.some((c) => !c)) return null;
  const values = spec.points.map((p) => fmt(p.value, spec.unit));
  if (values.some((v) => textWidth(v, f * 0.9) > slotW - f * 0.2)) return null;
  const catH = Math.max(...cats.map((c) => c!.length)) * f * 0.9 * LINE_HEIGHT;
  const top = pad + f * 1.9;
  const bottom = H - pad - catH - f * 0.8;
  if (bottom - top < f * 6) return null;
  const vs = spec.points.map((p) => p.value);
  const yMin = Math.min(0, ...vs);
  let yMax = Math.max(...vs);
  if (yMax === yMin) yMax = yMin + 1;
  const yOf = (v: number) => bottom - ((v - yMin) / (yMax - yMin)) * (bottom - top);
  for (let i = 0; i <= 3; i++) {
    const gy = bottom - ((bottom - top) * i) / 3;
    prims.push({ k: "path", d: `M${pad},${gy} L${W - pad},${gy}`, stroke: i === 0 ? ARROW : "#3F557F", sw: i === 0 ? 3 : 2, dash: i === 0 ? undefined : "6 8" });
  }
  const pts = spec.points.map((p, i) => ({ x: pad + slotW * (i + 0.5), y: yOf(p.value) }));
  // 線の下を薄く塗る
  prims.push({
    k: "path",
    d: `${pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ")} L${pts[n - 1].x},${bottom} L${pts[0].x},${bottom} Z`,
    fill: ARROW,
    opacity: 0.16,
  });
  prims.push({ k: "path", d: pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" "), stroke: ARROW, sw: 4.5 });
  const top1 = vs.indexOf(Math.max(...vs));
  pts.forEach((p, i) => {
    // 一番大きい点だけ橙で大きく見せる
    prims.push({ k: "circle", cx: p.x, cy: p.y, r: f * (i === top1 ? 0.6 : 0.45), fill: i === top1 ? ACCENT.fill : PASTELS[0], stroke: i === top1 ? ACCENT.border : BORDERS[0], sw: 3, shadow: true });
    const vw = textWidth(values[i], f * 0.9) + f * 0.4;
    prims.push({ k: "rect", x: p.x - vw / 2, y: p.y - f * 1.15 - f * 0.55, w: vw, h: f * 1.1, rx: 6, fill: "#24365A" });
    prims.push({ k: "text", x: p.x, y: p.y - f * 1.15, lines: [values[i]], size: f * 0.9, weight: 700, fill: PALE, anchor: "middle" });
    prims.push({ k: "text", x: p.x, y: bottom + f * 0.8 + (cats[i]!.length * f * 0.9 * LINE_HEIGHT) / 2, lines: cats[i]!, size: f * 0.9, weight: 700, fill: PALE, anchor: "middle" });
  });
  return { w: W, h: H, prims, blocks: [] };
}

const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 4象限：縦横の軸の名前と、点とその名前。名前は点の右・左・下・上の順に、重ならず枠に収まる場所を探す
export function layoutQuadrant(spec: Spec<"quadrant">, f: number, W: number, H: number): Scene | null {
  const prims: Prim[] = [];
  const pad = f * 0.6;
  const fs = f * 0.9;
  const yLabels = spec.yAxis.map((l) => wrapText(l, f * 7, fs, 2));
  if (yLabels.some((l) => !l)) return null;
  const leftMargin = Math.max(...yLabels.map((l) => maxLineWidth(l!, fs))) + f * 0.7;
  if (leftMargin > W * 0.3) return null;
  const bottomMargin = fs * LINE_HEIGHT + f * 0.7;
  const px0 = pad + leftMargin;
  const px1 = W - pad;
  const py0 = pad;
  const py1 = H - pad - bottomMargin;
  if (px1 - px0 < f * 8 || py1 - py0 < f * 6) return null;
  const plot: Box = { x: px0, y: py0, w: px1 - px0, h: py1 - py0 };
  prims.push({ k: "rect", x: plot.x, y: plot.y, w: plot.w, h: plot.h, rx: 12, fill: "#2D4472", stroke: ARROW, sw: 2 });
  // 4つの区画に薄く色を敷く（右上が一番濃い）
  const hw = plot.w / 2;
  const hh = plot.h / 2;
  const tints = [["#7FC6DA", 0.1, 0, 0], ["#8FD1B5", 0.22, hw, 0], ["#B4BECE", 0.06, 0, hh], ["#E6B58A", 0.12, hw, hh]] as const;
  for (const [color, opacity, ox, oy] of tints) {
    prims.push({ k: "rect", x: plot.x + ox + 1, y: plot.y + oy + 1, w: hw - 2, h: hh - 2, rx: 10, fill: color, opacity });
  }
  prims.push({ k: "path", d: `M${plot.x + plot.w / 2},${plot.y} L${plot.x + plot.w / 2},${plot.y + plot.h}`, stroke: "#5B76A8", sw: 2, dash: "8 8" });
  prims.push({ k: "path", d: `M${plot.x},${plot.y + plot.h / 2} L${plot.x + plot.w},${plot.y + plot.h / 2}`, stroke: "#5B76A8", sw: 2, dash: "8 8" });
  // 軸の名前
  const ax = (x: number, y: number, label: string, anchor: "start" | "end"): Prim => ({ k: "text", x, y, lines: [label], size: fs, weight: 700, fill: PALE, anchor });
  prims.push(ax(plot.x, py1 + f * 0.35 + (fs * LINE_HEIGHT) / 2, spec.xAxis[0], "start"));
  prims.push(ax(px1, py1 + f * 0.35 + (fs * LINE_HEIGHT) / 2, spec.xAxis[1], "end"));
  const yTop = yLabels[1]!;
  const yBottom = yLabels[0]!;
  prims.push({ k: "text", x: plot.x - f * 0.35, y: py0 + (yTop.length * fs * LINE_HEIGHT) / 2, lines: yTop, size: fs, weight: 700, fill: PALE, anchor: "end" });
  prims.push({ k: "text", x: plot.x - f * 0.35, y: py1 - (yBottom.length * fs * LINE_HEIGHT) / 2, lines: yBottom, size: fs, weight: 700, fill: PALE, anchor: "end" });

  // 点
  const dot = f * 0.45;
  const dots = spec.points.map((p) => ({
    x: plot.x + dot + p.x * (plot.w - dot * 2),
    y: plot.y + plot.h - dot - p.y * (plot.h - dot * 2),
  }));
  const taken: Box[] = [
    ...dots.map((d) => ({ x: d.x - dot, y: d.y - dot, w: dot * 2, h: dot * 2 })),
    // 軸の名前の下地（点の名前が重ならないよう避ける）
    ...prims.flatMap((p) => (p.k === "text" ? [textBox(p)] : [])),
  ];
  for (let i = 0; i < spec.points.length; i++) {
    const lines = wrapText(spec.points[i].label, f * 7, fs, 2);
    if (!lines) return null;
    const w = maxLineWidth(lines, fs);
    const h = lines.length * fs * LINE_HEIGHT;
    const d = dots[i];
    const g = dot + f * 0.3;
    const candidates: { anchor: "start" | "end" | "middle"; x: number; y: number; box: Box }[] = [
      { anchor: "start", x: d.x + g, y: d.y, box: { x: d.x + g, y: d.y - h / 2, w, h } },
      { anchor: "end", x: d.x - g, y: d.y, box: { x: d.x - g - w, y: d.y - h / 2, w, h } },
      { anchor: "middle", x: d.x, y: d.y + g + h / 2, box: { x: d.x - w / 2, y: d.y + g, w, h } },
      { anchor: "middle", x: d.x, y: d.y - g - h / 2, box: { x: d.x - w / 2, y: d.y - g - h, w, h } },
    ];
    const ok = candidates.find(
      (c) =>
        c.box.x >= plot.x + 2 && c.box.y >= plot.y + 2 && c.box.x + c.box.w <= plot.x + plot.w - 2 && c.box.y + c.box.h <= plot.y + plot.h - 2 &&
        !taken.some((t, j) => j !== i && hit(c.box, { x: t.x - 2, y: t.y - 2, w: t.w + 4, h: t.h + 4 })),
    );
    if (!ok) return null;
    taken.push(ok.box);
    prims.push({ k: "circle", cx: d.x, cy: d.y, r: dot, fill: PASTELS[i % PASTELS.length], stroke: BORDERS[i % BORDERS.length], sw: 3, shadow: true });
    prims.push({ k: "text", x: ok.x, y: ok.y, lines, size: fs, weight: 700, fill: PALE, anchor: ok.anchor });
  }
  return { w: W, h: H, prims, blocks: [{ x: plot.x, y: plot.y, w: plot.w, h: plot.h }] };
}

