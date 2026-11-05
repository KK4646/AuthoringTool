import { ARROW, BORDERS, INK, PALE, PASTELS, SLIDE_BG } from "../scene";

// HTML + CSS で図を組む部品（ブラウザ専用。実際の文字の幅・折り返しはブラウザが決める）。
// 図は「W × H の箱」を作って画面の外に置き、実際に並べてから、はみ出し・重なりを測って確かめる。
// 画像にするときは、その箱を <svg><foreignObject> に入れて SVG 文字列にする（描画は svg の画像として pptx 用の PNG にもできる）

export const FONT_LADDER = [28, 24, 21, 18, 16];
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

// 並べる → 測る を、文字の大きさを変えて試す。収まる最初（いちばん大きい）の大きさの SVG 文字列を返す
export function renderFitting(W: number, H: number, build: (f: number) => string): { svg: string; fontSize: number } | null {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;";
  document.body.appendChild(host);
  try {
    for (const f of FONT_LADDER) {
      host.innerHTML = build(f);
      const root = host.firstElementChild as HTMLElement | null;
      if (!root) continue;
      if (fitsInHost(root)) {
        const xhtml = new XMLSerializer().serializeToString(root);
        return {
          fontSize: f,
          svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xhtml}</foreignObject></svg>`,
        };
      }
    }
    return null;
  } finally {
    host.remove();
  }
}
