// 小項目1つ分のスライドの流れ（テンプレート）。枚数・順番・役割はここだけで決める（ユーザーの指示、2026-12-09）。
// 流れを変えたいときはこの一覧を差し替える（将来は画面から選べるようにできる形にしてある）。
// label は見出しに「<label>｜<小項目名>」の形で付く。無いものは小項目名だけ（プログラム全体を見せる枚）。
// supplement は補足している内容に合わせて AI が label を付ける

export type PageRoleKey = "overview" | "code" | "explain" | "result" | "supplement";

export type PageRole = {
  key: PageRoleKey;
  label?: string;
  focus: string; // AI への指示（何を書く枚か）
  optional?: boolean; // 書くことが無ければ省いてよい
};

export const DEFAULT_PAGE_TEMPLATE: PageRole[] = [
  {
    key: "overview",
    label: "概要説明",
    focus: "プログラムの要件（こんなプログラムを書きたい）と、用語や概念の説明。layout は content。新出単語（新しく出てくるプログラミング用語）は glossary に並べ（bullets には何を作るかの要件だけを書き、用語の説明や「下の用語は」のような用語への言及は書かない）、この小項目のテストプログラムのどの行・どの書き方に当たるかと結びつけて説明する",
  },
  {
    key: "code",
    focus: "テストプログラム全体のソースコード。layout は code-only にし、bullets は空、code に動くプログラムを書く。各行の意味はコード内のコメントで短く書く",
  },
  {
    key: "explain",
    label: "テストプログラムの解説",
    focus: "この小項目のテストプログラムの解説。layout は content にし、処理の流れと大事な行の意味を説明する。概要説明で出た用語が、コードのどの行で使われているかを示す",
  },
  {
    key: "result",
    label: "実行結果の解説",
    focus: "この小項目のテストプログラムの実行結果。layout は code-top にし、code に実行したときの画面の出力をそのまま書く（コメントは書かない）。bullets には何が出力されたか、なぜその結果になるかを短く（コードが上、説明が下に並ぶ）",
  },
  {
    key: "supplement",
    focus: "このプログラムに関連する補足（豆知識・よくある間違い・別の書き方など）。layout は content か bubbles。補足している内容を表す短い名前（全角12文字以内。「補足」「豆知識」のような総称は避け、例: よくある間違い・別の書き方）を supplementLabel に書く。見出し行は2つまで。書くことが無ければ skip を true にする",
    optional: true,
  },
];

export const PAGES_PER_SUB = DEFAULT_PAGE_TEMPLATE.length;

// 見出しに出す形。label が無ければ小項目名だけ
export const headingWithLabel = (heading: string, label?: string): string =>
  label && heading ? `${label}｜${heading}` : heading;
