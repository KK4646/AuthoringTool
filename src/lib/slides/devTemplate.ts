import type { Outline } from "@/lib/slides/types";

// 開発用のテンプレート。作成画面のタイトルに「dev」と入れて Enter を押すと、一度に全部入る。
// 参考資料（19_アクセス指定子.pptx）の目次に合わせた中身
export const DEV_TRIGGER = "dev";

export const DEV_TEMPLATE: {
  title: string;
  subtitle: string;
  target: string;
  urls: string[];
  sections: Outline[];
} = {
  title: "アクセス指定子",
  subtitle: "C/C++基礎",
  target: "C/C++を学び始めた専門学校生",
  urls: [],
  sections: [
    { heading: "アクセス指定子", subheadings: ["アクセス指定子の種類", "アクセスメソッド（セッターとゲッター）"] },
    { heading: "カプセル化", subheadings: ["カプセル化の基本", "カプセル化の利点"] },
    { heading: "stringクラス再び", subheadings: ["stringクラスのメンバ関数", "サンプルプログラム（stringクラスの利用法）"] },
    { heading: "要点まとめ", subheadings: [] },
    { heading: "総まとめプログラム", subheadings: [] },
  ],
};

// タイトルが開発用の合図か（前後の空白と大文字小文字は問わない）
export const isDevTrigger = (title: string): boolean => title.trim().toLowerCase() === DEV_TRIGGER;
