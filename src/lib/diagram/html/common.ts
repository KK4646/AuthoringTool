import { ARROW, BORDERS, INK, PALE, PASTELS, SLIDE_BG } from "../scene";

// HTML + CSS で図を組む部品（ブラウザ専用。実際の文字の幅・折り返しはブラウザが決める）。
// 図は「W × H の箱」を作って画面の外に置き、実際に並べてから、はみ出し・重なりを測って確かめる。
// 画像にするときは、その箱を <svg><foreignObject> に入れて SVG 文字列にする（描画は svg の画像として pptx 用の PNG にもできる）

// 文字の大きさの候補（大きいほうから試す）。余白があるなら、重なり・見切れのない範囲でいちばん大きくする。
// 上限 44 ≒ 32pt（大きすぎる文字にならないように）。位置の計算が要る図は計算が重いので、少ない候補で試す
export const FONT_LADDER = [44, 40, 36, 33, 30, 28, 26, 24, 22, 21, 20, 19, 18, 17, 16];
export const FONT_LADDER_ADJUST = [44, 36, 30, 26, 22, 18, 16];
export const FONT_CAP = 44;
// システムの書体だけを指す（画像にしたあとは Web フォントが使えないため、測るときも同じ書体にそろえる）
export const FONT = `'Hiragino Sans','Yu Gothic','Noto Sans CJK JP','Meiryo',sans-serif`;

export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export { ARROW, BORDERS, INK, PALE, PASTELS, SLIDE_BG };

// 文字の折り返しの決まり。単語・句のまとまりで折り返し（Chrome）、行頭・行末の禁則を厳しめにする
export const TEXT_RULES = "line-break:strict;word-break:auto-phrase;overflow-wrap:break-word;text-wrap:balance;";

export const SHADOW = "box-shadow:0 4px 10px rgba(11,20,38,.45);";

// 一番外側の箱。W × H で固定し、はみ出した分は隠す（はみ出しは測って検出する）
export function frame(W: number, H: number, inner: string, style = ""): string {
  return `<div data-root lang="ja" style="position:relative;box-sizing:border-box;width:${W}px;height:${H}px;overflow:hidden;font-family:${FONT};${TEXT_RULES}${style}">${inner}</div>`;
}

// 画面の外で並べて、はみ出し・重なりを調べる。問題がなければ true
export function fitsInHost(root: HTMLElement): boolean {
  if (root.scrollHeight > root.clientHeight + 1 || root.scrollWidth > root.clientWidth + 1) return false;
  for (const el of root.querySelectorAll<HTMLElement>("[data-fit]")) {
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) return false;
  }
  // 文字どうしが重なっていないこと（入れ子の関係の要素は除く）
  const texts = [...root.querySelectorAll<HTMLElement>("[data-text]")].map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const overlap = a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1;
      if (overlap) return false;
    }
  }
  return true;
}

// 並べたあとの調整（位置の計算など）。実際の文字の大きさを測ってから動かしたい図（流れ図・4象限）で使う。
// 戻り値は、画面に出るときの文字の大きさ（pt 相当の px）。置けない（読めない）なら false
export type Built = { html: string; adjust?: (root: HTMLElement) => number | false };

// 並べる → 測る を、文字の大きさを変えて試す。収まるもののうち、読める文字がいちばん大きいものの SVG 文字列を返す
export function renderFitting(W: number, H: number, build: (f: number) => string | Built): { svg: string; fontSize: number } | null {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;";
  document.body.appendChild(host);
  try {
    let best: { svg: string; fontSize: number } | null = null;
    // 位置の計算が要る図（adjust あり）かは、1つ目の候補を作ってみて決める
    const probe = build(FONT_LADDER[0]);
    const ladder = typeof probe !== "string" && probe.adjust ? FONT_LADDER_ADJUST : FONT_LADDER;
    for (const f of ladder) {
      const built = build(f);
      const html = typeof built === "string" ? built : built.html;
      host.innerHTML = html;
      const root = host.firstElementChild as HTMLElement | null;
      if (!root) continue;
      let effective: number | false = f;
      if (typeof built !== "string" && built.adjust) effective = built.adjust(root);
      if (effective === false || effective < MIN_EFFECTIVE) continue;
      if (!fitsInHost(root)) continue;
      if (!best || effective > best.fontSize) {
        const xhtml = new XMLSerializer().serializeToString(root);
        best = {
          fontSize: effective,
          svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xhtml}</foreignObject></svg>`,
        };
      }
      // 調整が要らない図は、いちばん大きい大きさで収まった時点で決める
      if (typeof built === "string" || !built.adjust) break;
    }
    return best;
  } finally {
    host.remove();
  }
}

// 読める文字の下限（10pt 相当）。これより小さくなる図は失敗にする
export const MIN_EFFECTIVE = 14;

// 要素の「画面上の四角」
export type Rect = { left: number; top: number; right: number; bottom: number };
export const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};
export const hit = (a: Rect, b: Rect, gap = 2): boolean =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
