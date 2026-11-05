import type { DiagramSpec } from "../spec";
import { BORDERS, INK, esc, frame } from "./common";

type Funnel = Extract<DiagramSpec, { type: "funnel" }>;

const TINTS = ["#DCE8FA", "#C9DCF7", "#B5CEF3", "#9FBEEC", "#89AEE5"];

// ファネル：上が広く下が狭い台形の段を積む。段の名前は台形の中、値は名前の右に添える
export function buildFunnel(spec: Funnel, f: number, W: number, H: number): string {
  const n = spec.levels.length;
  const top = 100;
  const bottom = 38; // いちばん下の段の下辺の幅（%）
  const widthAt = (i: number) => top - ((top - bottom) * i) / n;
  const rows = spec.levels
    .map((lv, i) => {
      const w1 = widthAt(i);
      const w2 = widthAt(i + 1);
      const inset1 = (100 - w1) / 2;
      const inset2 = (100 - w2) / 2;
      const poly = `polygon(${inset1}% 0, ${100 - inset1}% 0, ${100 - inset2}% 100%, ${inset2}% 100%)`;
      // 文字を置ける幅は、段の下辺の幅
      return (
        `<div style="flex:1 1 0;min-height:0;position:relative;margin-top:${i === 0 ? 0 : f * 0.2}px">` +
        `<div style="position:absolute;inset:0;background:${TINTS[i % TINTS.length]};clip-path:${poly}"></div>` +
        `<div data-text data-fit style="position:absolute;left:${inset2 + 2}%;right:${inset2 + 2}%;top:0;bottom:0;display:flex;align-items:center;justify-content:center;gap:${f * 0.6}px;text-align:center;color:${INK};font-weight:700;font-size:${f * 1.1}px;line-height:1.3">` +
        `<span>${esc(lv.label)}</span>${lv.value ? `<span style="background:${INK};color:#F5F7FB;border-radius:999px;padding:${f * 0.1}px ${f * 0.6}px;font-size:${f * 0.9}px;white-space:nowrap;border:2px solid ${BORDERS[0]}">${esc(lv.value)}</span>` : ""}</div></div>`
      );
    })
    .join("");
  return frame(W, H, `<div style="position:absolute;inset:${f * 0.6}px;display:flex;flex-direction:column">${rows}</div>`);
}
