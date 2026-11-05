import type { DiagramSpec } from "../spec";
import { ARROW, BORDERS, INK, PALE, PASTELS, SHADOW, esc, frame } from "./common";

type Cycle = Extract<DiagramSpec, { type: "cycle" }>;

// 循環図：段階のカードを楕円の上に等間隔で置き、カードの間を矢印でつなぐ（最後から最初へも戻る）
export function buildCycle(spec: Cycle, f: number, W: number, H: number): string {
  const n = spec.steps.length;
  const cardW = Math.round(f * (n <= 4 ? 9.5 : 8));
  const margin = f * 0.8;
  // カードの中心を置く楕円。枠の端にカードがはみ出さない大きさ
  const rx = Math.max(10, W / 2 - cardW / 2 - margin);
  const ry = Math.max(10, H / 2 - f * 2.2 - margin);
  const cx = W / 2;
  const cy = H / 2;
  const angle = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const at = (a: number) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const;
  // カードの大きさ分だけ、矢印の端を中心から離す
  const gap = (Math.PI * 2 / n) * 0.3;

  const arrows = spec.steps
    .map((_, i) => {
      const a1 = angle(i) + gap;
      const a2 = angle(i + 1) - gap;
      const [x1, y1] = at(a1);
      const [x2, y2] = at(a2);
      return `<path d="M${x1},${y1} A${rx},${ry} 0 0 1 ${x2},${y2}" fill="none" stroke="${ARROW}" stroke-width="4" stroke-linecap="round" marker-end="url(#cycle-arrow)"/>`;
    })
    .join("");
  const cards = spec.steps
    .map((s, i) => {
      const k = i % PASTELS.length;
      const [x, y] = at(angle(i));
      return (
        `<div data-text data-fit style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:${cardW}px;box-sizing:border-box;background:${PASTELS[k]};border:3px solid ${BORDERS[k]};border-radius:8px;${SHADOW}padding:${f * 0.55}px ${f * 0.8}px;color:${INK}">` +
        `<div style="display:flex;align-items:center;gap:${f * 0.55}px"><div style="flex:0 0 auto;width:${f * 1.7}px;height:${f * 1.7}px;border-radius:50%;background:${INK};color:${PALE};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${f * 0.95}px">${i + 1}</div>` +
        `<div style="font-weight:700;font-size:${f * 1.08}px;line-height:1.3;min-width:0">${esc(s.title)}</div></div>` +
        (s.text ? `<div style="margin-top:${f * 0.35}px;font-size:${f * 0.85}px;line-height:1.4">${esc(s.text)}</div>` : "") +
        `</div>`
      );
    })
    .join("");
  const center = spec.center
    ? `<div data-text style="position:absolute;left:${cx}px;top:${cy}px;transform:translate(-50%,-50%);max-width:${Math.max(rx - cardW * 0.4, f * 5)}px;text-align:center;font-weight:700;font-size:${f * 1.3}px;line-height:1.3;color:${PALE}">${esc(spec.center)}</div>`
    : "";
  return frame(
    W,
    H,
    `<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0"><defs><marker id="cycle-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ARROW}"/></marker></defs>${arrows}</svg>${center}${cards}`,
  );
}
