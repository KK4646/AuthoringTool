import type { DiagramSpec } from "../spec";
import { BORDERS, INK, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Stats = Extract<DiagramSpec, { type: "stats" }>;

// 数字の強調：大きな丸の中に数字、その下に名前と補足。どの丸も同じ大きさ
export function buildStats(spec: Stats, f: number, W: number, H: number): string {
  const n = spec.items.length;
  // 丸の大きさは、幅から決まる大きさと、高さの半分（下に名前と補足が3行ほど入る分を残す）の小さいほう
  const size = Math.min((W - f * 1.5 * (n + 1)) / n, H * 0.5);
  // 数字の文字の大きさは、丸の幅に収まる大きさにする（全角は1em、半角は0.6em として見積もる）
  const emOf = (text: string) => [...text].reduce((a, ch) => a + (ch.charCodeAt(0) < 0x2000 ? 0.72 : 1.12), 0);
  const items = spec.items
    .map((it, i) => {
      const k = i % PASTELS.length;
      const valueSize = Math.max(f * 0.9, Math.min(size * 0.3, f * 3.4, (size * 0.78) / emOf(it.value)));
      return (
        `<div data-fit style="flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:${f * 0.7}px">` +
        `<div data-text data-fit style="width:${size}px;height:${size}px;border-radius:50%;background:${PASTELS[k]};border:5px solid ${BORDERS[k]};${SHADOW}box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${INK};font-weight:700;font-size:${valueSize}px;line-height:1;text-align:center;white-space:nowrap;padding:0 ${size * 0.05}px">${esc(it.value)}</div>` +
        `<div data-text style="font-weight:700;font-size:${f * 1.1}px;line-height:1.3;text-align:center;color:${PALE}">${esc(it.label)}</div>` +
        (it.note ? `<div data-text style="font-size:${f * 0.85}px;line-height:1.4;text-align:center;color:#C9D6EC">${esc(it.note)}</div>` : "") +
        `</div>`
      );
    })
    .join("");
  return frame(W, H, `<div style="position:absolute;inset:${f * 0.5}px;display:flex;flex-direction:row;align-items:center;justify-content:center;gap:${f * 1.5}px">${items}</div>`);
}
