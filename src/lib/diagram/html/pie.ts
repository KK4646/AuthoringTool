import type { DiagramSpec } from "../spec";
import { BORDERS, PALE, PASTELS, SLIDE_BG, esc, frame } from "./common";

type Pie = Extract<DiagramSpec, { type: "pie" }>;

const num = (v: number, unit: string) => `${Math.round(v * 100) / 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + unit;

// 円グラフ（ドーナツ）：円は SVG、凡例は HTML。横長の枠は円の右に、それ以外は円の下に凡例を置く
export function buildPie(spec: Pie, f: number, W: number, H: number): string {
  const side = W >= H * 1.1;
  const pad = f * 0.6;
  const D = Math.round(side ? Math.min(H - pad * 2, W * 0.46) : Math.min(W - pad * 2, H * 0.5));
  const total = spec.items.reduce((s, it) => s + it.value, 0);
  const r = 50;
  let angle = -Math.PI / 2;
  const slices = spec.items
    .map((it, i) => {
      const sweep = (it.value / total) * Math.PI * 2;
      const a2 = angle + sweep;
      const p = (a: number) => `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`;
      const d = `M50,50 L${p(angle)} A${r},${r} 0 ${sweep > Math.PI ? 1 : 0} 1 ${p(a2)} Z`;
      angle = a2;
      return `<path d="${d}" fill="${PASTELS[i % PASTELS.length]}" stroke="${SLIDE_BG}" stroke-width="1.2"/>`;
    })
    .join("");
  const centerText =
    spec.unit !== "%"
      ? `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:${PALE};font-weight:700"><div style="font-size:${f * 0.8}px;color:#A9C4EE">合計</div><div style="font-size:${f * 1.1}px">${esc(num(total, spec.unit))}</div></div>`
      : "";
  const donut =
    `<div style="position:relative;flex:0 0 auto;width:${D}px;height:${D}px"><svg viewBox="0 0 100 100" width="${D}" height="${D}">${slices}<circle cx="50" cy="50" r="26" fill="${SLIDE_BG}"/></svg>${centerText}</div>`;
  const legend =
    `<div data-fit style="min-width:0;display:flex;flex-direction:column;gap:${f * 0.5}px;${side ? "flex:1 1 0" : "width:100%"}">` +
    spec.items
      .map((it, i) => {
        const pct = Math.round((it.value / total) * 100);
        const text = spec.unit === "%" ? `${it.label}　${num(it.value, spec.unit)}` : `${it.label}　${num(it.value, spec.unit)}（${pct}%）`;
        return (
          `<div style="display:flex;align-items:center;gap:${f * 0.6}px"><div style="flex:0 0 auto;width:${f * 0.9}px;height:${f * 0.9}px;border-radius:5px;background:${PASTELS[i % PASTELS.length]};border:2px solid ${BORDERS[i % BORDERS.length]};box-sizing:border-box"></div>` +
          `<div data-text style="font-weight:700;font-size:${f}px;line-height:1.3;color:${PALE}">${esc(text)}</div></div>`
        );
      })
      .join("") +
    `</div>`;
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${pad}px;display:flex;flex-direction:${side ? "row" : "column"};align-items:center;justify-content:center;gap:${f * 1.2}px">${donut}${legend}</div>`,
  );
}
