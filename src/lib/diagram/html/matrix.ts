import type { DiagramSpec } from "../spec";
import { BORDERS, INK, PALE, esc, frame } from "./common";

type Matrix = Extract<DiagramSpec, { type: "matrix" }>;

const TINTS = ["#DCE8FA", "#C9DCF7", "#B5CEF3", "#9FBEEC", "#89AEE5"];

// ジャーニー表：上に段階の見出し（矢じり形の帯）、左に行の見出し、真ん中に各段階の中身。1つの図は青の濃淡で統一する
export function buildMatrix(spec: Matrix, f: number, W: number, H: number): string {
  const n = spec.columns.length;
  const tip = Math.round(f * 1.1);
  const head = spec.columns
    .map((c, i) => {
      const poly = `polygon(0 0, calc(100% - ${tip}px) 0, 100% 50%, calc(100% - ${tip}px) 100%, 0 100%${i === 0 ? "" : `, ${tip}px 50%`})`;
      return `<div data-fit style="margin-left:${i === 0 ? 0 : -Math.round(tip * 0.5)}px;background:${TINTS[i % TINTS.length]};clip-path:${poly};display:flex;align-items:center;justify-content:center;padding:${f * 0.6}px ${tip + f * 0.2}px;text-align:center;color:${INK};font-weight:700;font-size:${f}px;line-height:1.25">${esc(c)}</div>`;
    })
    .join("");
  const rows = spec.rows
    .map(
      (r) =>
        `<div data-text data-fit style="display:flex;align-items:center;justify-content:center;background:${BORDERS[0]};border-radius:6px;padding:${f * 0.5}px ${f * 0.7}px;color:${INK};font-weight:700;font-size:${f * 0.95}px;line-height:1.3;text-align:center">${esc(r.label)}</div>` +
        r.cells
          .map(
            (c) =>
              `<div data-text data-fit style="display:flex;align-items:center;border:2px solid ${BORDERS[0]};border-radius:6px;padding:${f * 0.5}px ${f * 0.7}px;color:${PALE};font-size:${f * 0.9}px;line-height:1.45">${esc(c)}</div>`,
          )
          .join(""),
    )
    .join("");
  return frame(
    W,
    H,
    `<div style="position:absolute;inset:${f * 0.5}px;display:grid;grid-template-columns:max-content repeat(${n},minmax(0,1fr));grid-template-rows:auto repeat(${spec.rows.length},minmax(0,1fr));gap:${f * 0.45}px">` +
      `<div></div>${head}${rows}</div>`,
  );
}
