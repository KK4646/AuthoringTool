import { textWidth } from "./text";

// 図を描く部品（座標は計算済み）。layout/ が作り、toSvg が SVG の文字にし、validate が崩れを調べる

export const SLIDE_BG = "#24365A";
export const INK = "#1F2A44"; // 箱の中の文字
export const PALE = "#F5F7FB"; // 背景の上の文字
export const ARROW = "#A9C4EE";
// 背景の青と同系色（明るさと色味を少しずつ変えた青）。色相はそろえ、強調だけ補色の ACCENT を使う
export const PASTELS = ["#DCE8FA", "#B5CEF3", "#D3EAF5", "#C2C9F2", "#E6EEFB", "#9FBEEC", "#CBE4EE", "#D8D3F5"];
export const BORDERS = ["#9DB9E6", "#7FA0DA", "#8CC4DC", "#9AA3E0", "#B4C8EC", "#6F93D2", "#86BCCB", "#A9A0DB"];
// 強調に使う補色（青の反対側のオレンジ）。1つの図で1〜2か所だけ
export const ACCENT = { fill: "#FBE8D8", border: "#E6B58A" };

export type Prim =
  // shadow は柔らかい影（浮いて見せる）、opacity は塗りの透け具合
  | { k: "rect"; x: number; y: number; w: number; h: number; rx: number; fill: string; stroke?: string; sw?: number; shadow?: boolean; opacity?: number }
  | { k: "polygon"; points: [number, number][]; fill: string; stroke?: string; sw?: number; shadow?: boolean; opacity?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill: string; stroke?: string; sw?: number; shadow?: boolean; opacity?: number }
  | { k: "path"; d: string; fill?: string; stroke?: string; sw?: number; arrow?: boolean; dash?: string; opacity?: number }
  // y は文字の塊の中心。複数行は lines に分けて持つ
  | {
      k: "text";
      x: number;
      y: number;
      lines: string[];
      size: number;
      weight: 400 | 700;
      fill: string;
      anchor: "start" | "middle" | "end";
    };

export type Scene = {
  w: number; // 内容の大きさ（この大きさを枠に収まるよう拡大・縮小する）
  h: number;
  prims: Prim[];
  // 互いに重なってはいけない図形（箱・円など）。文字の入った箱は、箱だけを入れる
  blocks: { x: number; y: number; w: number; h: number }[];
};

export const LINE_HEIGHT = 1.3;

export type Box = { x: number; y: number; w: number; h: number };

// 文字の塊が占める四角
export function textBox(p: Extract<Prim, { k: "text" }>): Box {
  const w = Math.max(0, ...p.lines.map((l) => textWidth(l, p.size)));
  const h = p.lines.length * p.size * LINE_HEIGHT;
  const x = p.anchor === "start" ? p.x : p.anchor === "end" ? p.x - w : p.x - w / 2;
  return { x, y: p.y - h / 2, w, h };
}

const overlap = (a: Box, b: Box, gap = 0) =>
  a.x < b.x + b.w - gap && b.x < a.x + a.w - gap && a.y < b.y + b.h - gap && b.y < a.y + a.h - gap;
const inside = (a: Box, b: Box, tol = 0.5) =>
  a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;

/**
 * 崩れの検査。見つかった問題の一覧を返す（空なら問題なし）。
 * - 文字が内容の範囲から出ていない
 * - 文字どうしが重なっていない
 * - 文字が図形の縁をまたいでいない（図形の中に収まっているか、まったく離れている）
 * - 図形どうしが重なっていない
 */
export function validate(scene: Scene): string[] {
  const problems: string[] = [];
  const bounds: Box = { x: 0, y: 0, w: scene.w, h: scene.h };
  const texts = scene.prims.flatMap((p) => (p.k === "text" ? [textBox(p)] : []));
  texts.forEach((t, i) => {
    if (!inside(t, bounds, 1)) problems.push(`文字が範囲から出ています: ${i}`);
    texts.slice(i + 1).forEach((u, j) => {
      if (overlap(t, u, 1)) problems.push(`文字が重なっています: ${i}/${i + 1 + j}`);
    });
    for (const b of scene.blocks) {
      if (overlap(t, b, 1) && !inside(t, b)) problems.push(`文字が図形の縁をまたいでいます: ${i}`);
    }
  });
  scene.blocks.forEach((a, i) => {
    scene.blocks.slice(i + 1).forEach((b, j) => {
      if (overlap(a, b, 1)) problems.push(`図形が重なっています: ${i}/${i + 1 + j}`);
    });
  });
  return problems;
}

// 一番小さい文字の大きさ
export const minFont = (scene: Scene): number =>
  Math.min(Infinity, ...scene.prims.flatMap((p) => (p.k === "text" ? [p.size] : [])));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => String(Math.round(v * 100) / 100);

const fx = (p: { shadow?: boolean; opacity?: number }) =>
  `${p.shadow ? ' filter="url(#shadow)"' : ""}${p.opacity !== undefined ? ` fill-opacity="${p.opacity}"` : ""}`;

function primSvg(p: Prim): string {
  switch (p.k) {
    case "rect":
      return `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(p.rx)}" fill="${p.fill}"${fx(p)}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw ?? 2}"` : ""}/>`;
    case "polygon":
      return `<polygon points="${p.points.map(([x, y]) => `${n(x)},${n(y)}`).join(" ")}" fill="${p.fill}"${fx(p)}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw ?? 2}" stroke-linejoin="round"` : ""}/>`;
    case "circle":
      return `<circle cx="${n(p.cx)}" cy="${n(p.cy)}" r="${n(p.r)}" fill="${p.fill}"${fx(p)}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw ?? 2}"` : ""}/>`;
    case "path":
      return `<path d="${p.d}" fill="${p.fill ?? "none"}"${p.opacity !== undefined ? ` fill-opacity="${p.opacity}"` : ""}${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.sw ?? 3.5}" stroke-linecap="round" stroke-linejoin="round"` : ""}${p.dash ? ` stroke-dasharray="${p.dash}"` : ""}${p.arrow ? ' marker-end="url(#arrow)"' : ""}/>`;
    case "text": {
      const lh = p.size * LINE_HEIGHT;
      const top = p.y - (p.lines.length * lh) / 2 + lh / 2;
      return p.lines
        .map(
          (line, i) =>
            `<text x="${n(p.x)}" y="${n(top + i * lh)}" font-size="${n(p.size)}" font-weight="${p.weight}" fill="${p.fill}" text-anchor="${p.anchor}" dominant-baseline="central" font-family="Noto Sans JP, sans-serif">${esc(line)}</text>`,
        )
        .join("");
    }
  }
}

// 内容を枠（W × H）の真ん中に、縦横比を保って収めた SVG にする。余白があれば大きく表示する（重なり・見切れのない範囲で最大）。
// ただし文字が大きくなりすぎないよう、一番小さい文字が FONT_CAP（1インチ = 100 の単位で 44 ≒ 32pt）を超えるところまでは拡大しない
export const FONT_CAP = 44;
export function fitScale(scene: Scene, W: number, H: number): number {
  return Math.min(W / scene.w, H / scene.h, FONT_CAP / Math.max(minFont(scene), 1));
}

// align は余った横の空きの置き方（right なら右に寄せ、左の文との間をあける。left なら左に寄せ、すぐ左にあるコードに近づける）
export type DiagramAlign = "left" | "center" | "right";

export function toSvg(scene: Scene, W: number, H: number, align: DiagramAlign = "center"): string {
  const s = fitScale(scene, W, H);
  const free = W - scene.w * s;
  const tx = align === "left" ? 0 : align === "right" ? free : free / 2;
  const ty = (H - scene.h * s) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}">` +
    `<defs><filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0B1426" flood-opacity="0.45"/></filter><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ARROW}"/></marker></defs>` +
    `<g transform="translate(${n(tx)} ${n(ty)}) scale(${n(s)})">${scene.prims.map(primSvg).join("")}</g></svg>`
  );
}
