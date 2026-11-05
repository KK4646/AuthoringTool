// 流れ図の線。角を丸めず、直角にかくっと折る（HTML 版・SVG 版・帯の流れ図で共通）

type Box = { x: number; y: number; w: number; h: number };

// 箱 a の出口から箱 b の入口まで、直角に1回ずつ折れる線（角は丸めず、かくっと折る）。ラベルは線の真ん中に置く
export function elbowPath(a: Box, b: Box, dir: "TB" | "LR"): { d: string; label: { x: number; y: number } } {
  const tb = dir === "TB";
  const x1 = tb ? a.x : a.x + a.w / 2;
  const y1 = tb ? a.y + a.h / 2 : a.y;
  const x2 = tb ? b.x : b.x - b.w / 2;
  const y2 = tb ? b.y - b.h / 2 : b.y;
  const cross = tb ? x2 - x1 : y2 - y1; // 折れる側のずれ
  if (Math.abs(cross) < 2) return { d: `M${x1},${y1} L${x2},${y2}`, label: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } };
  if (tb) {
    const ym = (y1 + y2) / 2;
    return { d: `M${x1},${y1} V${ym} H${x2} V${y2}`, label: { x: (x1 + x2) / 2, y: ym } };
  }
  const xm = (x1 + x2) / 2;
  return { d: `M${x1},${y1} H${xm} V${y2} H${x2}`, label: { x: xm, y: (y1 + y2) / 2 } };
}

// 戻る矢印も直角に折れる線にする。上下に流れる図は右側、左右に流れる図は下側へ回り込む
export function backPath(a: Box, b: Box, dir: "TB" | "LR", gap: number, bound = -Infinity): { d: string; label: { x: number; y: number } } {
  if (dir === "TB") {
    const x1 = a.x + a.w / 2;
    const x2 = b.x + b.w / 2;
    const xr = Math.max(x1, x2, bound) + gap; // bound: 全部の箱の右端（間にある箱の脇を通らないため）
    return { d: `M${x1},${a.y} H${xr} V${b.y} H${x2}`, label: { x: xr, y: (a.y + b.y) / 2 } };
  }
  const y1 = a.y + a.h / 2;
  const y2 = b.y + b.h / 2;
  const yb = Math.max(y1, y2, bound) + gap;
  return { d: `M${a.x},${y1} V${yb} H${b.x} V${y2}`, label: { x: (a.x + b.x) / 2, y: yb } };
}

