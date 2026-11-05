import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, PALE, PASTELS, SLIDE_BG, esc, frame } from "./common";

type Line = Extract<DiagramSpec, { type: "line" }>;

const num = (v: number, unit: string) => `${Math.round(v * 100) / 100}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + unit;

// 折れ線グラフ：線と下の塗りは SVG、点・値・項目名は HTML（位置は割合で置く）
export function buildLine(spec: Line, f: number, W: number, H: number): string {
  const n = spec.points.length;
  const vs = spec.points.map((p) => p.value);
  const yMin = Math.min(0, ...vs);
  let yMax = Math.max(...vs);
  if (yMax === yMin) yMax = yMin + 1;
  const pctY = (v: number) => ((v - yMin) / (yMax - yMin)) * 100; // 下からの割合
  const xs = spec.points.map((_, i) => ((i + 0.5) / n) * 100);
  const top1 = vs.indexOf(Math.max(...vs));
  const pts = spec.points.map((p, i) => `${xs[i]},${100 - pctY(p.value)}`);
  const svg =
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible">` +
    [1, 2, 3].map((g) => `<line x1="0" x2="100" y1="${100 - (g * 100) / 3}" y2="${100 - (g * 100) / 3}" stroke="#3F557F" stroke-width="2" stroke-dasharray="6 8" vector-effect="non-scaling-stroke"/>`).join("") +
    `<polygon points="${xs[0]},100 ${pts.join(" ")} ${xs[n - 1]},100" fill="${ARROW}" fill-opacity="0.16"/>` +
    `<polyline points="${pts.join(" ")}" fill="none" stroke="${ARROW}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  const marks = spec.points
    .map((p, i) => {
      const k = i === top1 ? 2 : 0;
      const size = f * (i === top1 ? 1.2 : 0.9);
      return (
        `<div style="position:absolute;left:${xs[i]}%;bottom:${pctY(p.value)}%;width:${size}px;height:${size}px;margin:0 0 ${-size / 2}px ${-size / 2}px;border-radius:50%;background:${PASTELS[k]};border:3px solid ${BORDERS[k]};box-sizing:border-box;box-shadow:0 3px 8px rgba(11,20,38,.5)"></div>` +
        `<div data-text style="position:absolute;left:${xs[i]}%;bottom:${pctY(p.value)}%;transform:translate(-50%,0);margin-bottom:${size * 0.7 + 4}px;background:${SLIDE_BG};border-radius:6px;padding:0 ${f * 0.2}px;font-weight:700;font-size:${f * 0.9}px;line-height:1.3;color:${PALE};white-space:nowrap">${esc(num(p.value, spec.unit))}</div>`
      );
    })
    .join("");
  const cats = spec.points
    .map((p) => `<div data-text data-fit style="flex:1 1 0;min-width:0;text-align:center;font-weight:700;font-size:${f * 0.9}px;line-height:1.3;color:${PALE}">${esc(p.label)}</div>`)
    .join("");
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.6}px;display:flex;flex-direction:column;gap:${f * 0.8}px">` +
      `<div style="position:relative;flex:1 1 0;min-height:0;margin-top:${f * 2}px;border-bottom:3px solid ${ARROW}">${svg}${marks}</div>` +
      `<div style="display:flex">${cats}</div></div>`,
  );
}
