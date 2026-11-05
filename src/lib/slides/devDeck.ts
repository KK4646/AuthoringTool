import { SAMPLES } from "@/lib/diagram/samples";
import type { Deck, Subsection } from "@/lib/slides/types";

// 開発用の資料。API（リサーチ）を使わずに、スライド全体の見た目を確かめるための固定の中身。
// 本文の置き方（入れ子の箇条書き・コード・各種の図・全画面の図）を一通り並べている
const json = (key: keyof typeof SAMPLES) => JSON.stringify(SAMPLES[key], null, 2);

const slide = (s: Omit<Subsection, "sources">): Subsection => ({ ...s, sources: [] });

export const DEV_DECK: Deck = {
  title: "アクセス指定子",
  subtitle: "C/C++基礎（開発用の固定資料）",
  sources: [
    { title: "出典の例1", url: "https://example.com/access-specifier", usedIn: ["アクセス指定子の種類"] },
    { title: "出典の例2", url: "https://example.com/encapsulation" },
  ],
  sections: [
    {
      heading: "アクセス指定子",
      bullets: [],
      sources: [],
      subsections: [
        slide({
          heading: "アクセス指定子の種類",
          layout: "content",
          bullets: [
            "public（公開）",
            "\tクラスの内側からも外側からも、どこからでも呼び出せる",
            "\t外から使われる窓口にする部分に付ける",
            "private（非公開）",
            "\t同じクラスの中からだけ使える。外からの直接の書き換えを防ぐ",
            "\t大事なデータを守りたいときの基本の選び方",
            "protected（保護）",
            "\t同じクラスと、継承した子クラスの中からだけ使える",
            "\t子クラスにだけ引き継がせたいデータに使う",
          ],
        }),
        slide({
          heading: "アクセスメソッド（セッターとゲッター）",
          layout: "content-code-diagram",
          bullets: ["private の値を安全に出し入れ", "入力チェックを挟める"],
          code: "class Score {\n  int n;\npublic:\n  void set(int v);\n  int get();\n};",
          diagram: json("chain"),
        }),
      ],
    },
    {
      heading: "カプセル化",
      bullets: [],
      sources: [],
      subsections: [
        slide({ heading: "カプセル化の基本", layout: "content-diagram", bullets: ["データを隠す", "窓口だけ公開する", "中身は後から変えられる"], diagram: json("mindmap") }),
        slide({ heading: "カプセル化の進め方", layout: "diagram-full", bullets: [], diagram: json("steps") }),
        slide({ heading: "入力チェックの流れ", layout: "diagram", bullets: ["範囲外の値はセッターの中で弾く", "弾いた理由を画面に返せる"], diagram: json("flow") }),
        slide({ heading: "処理の担当ごとの流れ", layout: "diagram-full", bullets: [], diagram: json("swimlane") }),
        slide({ heading: "対応の優先度", layout: "diagram-full", bullets: [], diagram: json("quadrant") }),
      ],
    },
    {
      heading: "stringクラス再び",
      bullets: [],
      sources: [],
      subsections: [
        slide({
          heading: "stringクラスのメンバ関数",
          layout: "code",
          bullets: ["append() は末尾に追加", "length() は文字数を返す"],
          code: '#include <string>\nstd::string s = "This is a ";\ns.append("pen.");\nint n = s.length();',
        }),
        slide({ heading: "呼び出しの順番", layout: "diagram-full", bullets: [], diagram: json("sequence") }),
        slide({ heading: "規格の歩み", layout: "content-diagram", bullets: ["書き方が段階的に進化", "標準ライブラリも拡充"], diagram: json("timeline") }),
      ],
    },
    {
      heading: "数字で見る",
      bullets: [],
      sources: [],
      subsections: [
        slide({ heading: "作業量の比較", layout: "diagram-full", bullets: [], diagram: json("bar") }),
        slide({ heading: "内訳", layout: "diagram-full", bullets: [], diagram: json("pie") }),
        slide({ heading: "利用者の推移", layout: "diagram-full", bullets: [], diagram: json("line") }),
        slide({ heading: "改善の回し方", layout: "diagram-full", bullets: [], diagram: json("cycle") }),
        slide({ heading: "利用者の気持ちの変化", layout: "diagram-full", bullets: [], diagram: json("matrix") }),
        slide({ heading: "効果の数字", layout: "diagram-full", bullets: [], diagram: json("stats") }),
        slide({ heading: "契約までの絞り込み", layout: "diagram-full", bullets: [], diagram: json("funnel") }),
        slide({ heading: "向いている仕事の考え方", layout: "diagram-full", bullets: [], diagram: json("venn") }),
        slide({ heading: "要素どうしの関係", layout: "diagram-full", bullets: [], diagram: json("relation") }),
      ],
    },
    {
      heading: "要点まとめ",
      layout: "content",
      bullets: ["private で守って、public の窓口から使う", "\tセッターに入力チェックを入れると不正な値を防げる", "string も同じ考え方で作られている"],
      sources: [],
    },
  ],
};
