// 流れ図の線。角を丸めず、直角にかくっと折る（HTML 版・SVG 版・帯の流れ図で共通）。
// 矢印のラベルは線の上に重ねず、線のそばに置く（ラベルに背景色を付けなくて済むように）:
// 縦の線は右側、横の線は上側。lw・lh はラベルの幅・高さ

type Box = { x: number; y: number; w: number; h: number };
type Label = { x: number; y: number };

const SIDE = 8; // 線とラベルの間

// 箱 a の出口から箱 b の入口まで、直角に1回ずつ折れる線
export function elbowPath(a: Box, b: Box, dir: "TB" | "LR", lw = 0, lh = 0): { d: string; label: Label } {
  const tb = dir === "TB";
  const x1 = tb ? a.x : a.x + a.w / 2;
  const y1 = tb ? a.y + a.h / 2 : a.y;
  const x2 = tb ? b.x : b.x - b.w / 2;
  const y2 = tb ? b.y - b.h / 2 : b.y;
  const cross = tb ? x2 - x1 : y2 - y1; // 折れる側のずれ
  if (Math.abs(cross) < 2) {
    const straight = `M${x1},${y1} L${x2},${y2}`;
    return tb
      ? { d: straight, label: { x: x1 + lw / 2 + SIDE, y: (y1 + y2) / 2 } }
      : { d: straight, label: { x: (x1 + x2) / 2, y: y1 - lh / 2 - SIDE } };
  }
  if (tb) {
    const ym = (y1 + y2) / 2;
    return { d: `M${x1},${y1} V${ym} H${x2} V${y2}`, label: { x: (x1 + x2) / 2, y: ym - lh / 2 - 4 } };
  }
  const xm = (x1 + x2) / 2;
  return { d: `M${x1},${y1} H${xm} V${y2} H${x2}`, label: { x: xm + lw / 2 + SIDE, y: (y1 + y2) / 2 } };
}

// 戻る矢印も直角に折れる線にする。上下に流れる図は右側、左右に流れる図は下側へ回り込む。
// obstacles（全部の箱）を渡すと、横に出る線がほかの箱を突き抜けるときは、箱の下か上から出入りする
// （同じ段の右に別の箱があると、線がその箱の裏を通って「余計な線」に見えていたため）。clear は段と段の間の半分
export function backPath(
  a: Box,
  b: Box,
  dir: "TB" | "LR",
  gap: number,
  bound = -Infinity,
  lw = 0,
  lh = 0,
  obstacles: Box[] = [],
  clear = gap,
): { d: string; label: Label } {
  // 左右に流れる図は x と y を入れ替えて、上下に流れる図と同じ計算にする
  const swap = dir === "LR";
  const t = (q: Box): Box => (swap ? { x: q.y, y: q.x, w: q.h, h: q.w } : q);
  const A = t(a);
  const B = t(b);
  const obs = obstacles.map(t);
  const pad = 4;
  // 高さ y の横線が x の範囲で、箱（except を除く）を突き抜けるか
  const hits = (y: number, xa: number, xb: number, except: Box[]) =>
    obs.some(
      (o) =>
        !except.some((e) => e.x === o.x && e.y === o.y) &&
        y > o.y - o.h / 2 - pad &&
        y < o.y + o.h / 2 + pad &&
        Math.max(xa, xb) > o.x - o.w / 2 &&
        Math.min(xa, xb) < o.x + o.w / 2,
    );
  const xr = Math.max(A.x + A.w / 2, B.x + B.w / 2, bound) + gap; // 全部の箱の右端の外側を通る

  // 箱の出入り口の候補: 右の辺（横線だけ）→ 下の辺 → 上の辺（縦に少し出てから横へ）
  const ends = (q: Box) => [
    { pts: [{ x: q.x + q.w / 2, y: q.y }], y: q.y, x0: q.x + q.w / 2 },
    { pts: [{ x: q.x, y: q.y + q.h / 2 }, { x: q.x, y: q.y + q.h / 2 + clear }], y: q.y + q.h / 2 + clear, x0: q.x },
    { pts: [{ x: q.x, y: q.y - q.h / 2 }, { x: q.x, y: q.y - q.h / 2 - clear }], y: q.y - q.h / 2 - clear, x0: q.x },
  ];
  const pick = (q: Box) => ends(q).find((c) => !hits(c.y, c.x0, xr, [q])) ?? ends(q)[0];
  const out = pick(A);
  const inn = pick(B);
  const pts = [...out.pts, { x: xr, y: out.y }, { x: xr, y: inn.y }, ...[...inn.pts].reverse()];
  const back = (p: { x: number; y: number }) => (swap ? { x: p.y, y: p.x } : p);
  const real = pts.map(back);
  const d = real.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const mid = (out.y + inn.y) / 2;
  const label = swap ? { x: mid, y: xr + lh / 2 + SIDE } : { x: xr + lw / 2 + SIDE, y: mid };
  return { d, label };
}
