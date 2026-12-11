import type { Deck, Subsection } from "@/lib/slides/types";

// 開発用の資料。API（リサーチ）を使わずに、スライド全体の見た目を確かめるための固定の中身。
// 本文の置き方（入れ子の箇条書き・コードなど）を並べている（図解は 2026-11-28 に廃止）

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
          layout: "code",
          bullets: ["private の値を安全に出し入れ", "入力チェックを挟める"],
          code: "class Score {\n  int n;\npublic:\n  void set(int v);\n  int get();\n};",
        }),
      ],
    },
    {
      heading: "リスト（小項目の流れの見本）",
      bullets: [],
      sources: [],
      task: {
        prompt: "値段のリストの合計を求めて表示しよう",
        code: "prices = [100, 250, 80]\ntotal = 0\nfor price in ____①____:\n    total = total + ____②____\nprint(total)",
        answer: "prices = [100, 250, 80]\ntotal = 0\nfor price in prices:\n    total = total + price\nprint(total)",
      },
      subsections: [
        slide({
          heading: "リストの基本",
          layout: "content",
          role: "overview",
          label: "概要説明",
          bullets: [
            "単語解説",
            "\tタプル：中身を変えられない並び",
            "\tリスト：中身を変えられる並び",
            "\tクラス：",
            "\t\tデータと処理をひとまとめにした設計図",
            "\t\tここから作った実物をインスタンスと呼ぶ",
            "要件",
            "\t買い物の合計金額を求めたい",
            "\t値段を並べて、順に足していく",
          ],
        }),
        slide({
          heading: "リストの基本",
          layout: "code-only",
          role: "code",
          bullets: [],
          code: "prices = [100, 250, 80]\ntotal = 0\nfor price in prices:\n    total = total + price\nprint(total)",
        }),
        slide({
          heading: "リストの基本",
          layout: "content",
          role: "explain",
          label: "テストプログラムの解説",
          bullets: ["1行目", "\tprices に3つの値段をリストで入れる", "3〜4行目", "\tfor で1つずつ取り出し、total に足していく"],
        }),
        slide({
          heading: "リストの基本",
          layout: "code-top",
          role: "result",
          label: "実行結果の解説",
          bullets: ["430 と表示される", "100 + 250 + 80 の合計がそのまま出る"],
          code: "430",
        }),
      ],
    },
    {
      heading: "カプセル化",
      bullets: [],
      sources: [],
      subsections: [
        slide({ heading: "カプセル化の基本", layout: "content", bullets: ["データを隠す", "\t中の値は private にして外から直接触らせない", "窓口だけ公開する", "\t決めた関数からだけ読み書きさせる"] }),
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
