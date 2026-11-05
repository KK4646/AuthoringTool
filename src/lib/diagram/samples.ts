// テストと目視確認に使う図のデータ例
export const SAMPLES: Record<string, object> = {
  flow: {
    type: "flow",
    direction: "TD",
    nodes: [
      { id: "a", label: "利用者がボタンを押す" },
      { id: "b", label: "入力は正しい？", shape: "diamond" },
      { id: "c", label: "サーバーに送る" },
      { id: "d", label: "エラーを表示", shape: "round" },
      { id: "e", label: "結果を画面に出す", shape: "round" },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c", label: "はい" },
      { from: "b", to: "d", label: "いいえ" },
      { from: "c", to: "e" },
      { from: "d", to: "a", label: "やり直し" },
    ],
  },
  relation: {
    type: "flow",
    direction: "LR",
    nodes: [
      { id: "u", label: "利用者" },
      { id: "s", label: "店舗" },
      { id: "p", label: "商品" },
      { id: "o", label: "注文" },
    ],
    edges: [
      { from: "u", to: "o", label: "出す" },
      { from: "o", to: "p", label: "含む" },
      { from: "s", to: "p", label: "売る" },
      { from: "s", to: "o", label: "受ける" },
    ],
  },
  mindmap: {
    type: "mindmap",
    root: "アクセス指定子",
    branches: [
      { label: "public", children: ["外から使える", "窓口になる"] },
      { label: "private", children: ["クラスの中だけ", "データを守る"] },
      { label: "protected", children: ["子クラスまで"] },
    ],
  },
  timeline: {
    type: "timeline",
    events: [
      { when: "1979年", label: "C with Classes が生まれる", detail: "C言語にクラスの考え方を足した" },
      { when: "1998年", label: "最初の国際標準 C++98", detail: "標準ライブラリが決まった" },
      { when: "2011年", label: "C++11 で書き方が進化", detail: "auto やラムダ式が使える" },
      { when: "2020年", label: "C++20 でモジュール", detail: "ヘッダに頼らない分割ができる" },
    ],
  },
  sequence: {
    type: "sequence",
    actors: ["利用者", "画面", "サーバー"],
    messages: [
      { from: "利用者", to: "画面", label: "ボタンを押す" },
      { from: "画面", to: "サーバー", label: "データを送る" },
      { from: "サーバー", to: "画面", label: "結果を返す" },
      { from: "画面", to: "利用者", label: "結果を表示する" },
    ],
  },
  steps: {
    type: "steps",
    steps: [
      { title: "知る", text: "困りごとに気づく" },
      { title: "試す", text: "小さく体験してみる" },
      { title: "続ける", text: "習慣にして成果につなげる" },
    ],
  },
  pie: {
    type: "pie",
    unit: "%",
    items: [
      { label: "公開", value: 45 },
      { label: "非公開", value: 35 },
      { label: "保護", value: 20 },
    ],
  },
  bar: {
    type: "bar",
    unit: "件",
    items: [
      { label: "手作業の集計", value: 120 },
      { label: "自動化後", value: 18 },
      { label: "目標", value: 10 },
    ],
  },
  line: {
    type: "line",
    unit: "人",
    points: [
      { label: "1月", value: 120 },
      { label: "2月", value: 180 },
      { label: "3月", value: 160 },
      { label: "4月", value: 260 },
      { label: "5月", value: 310 },
    ],
  },
  quadrant: {
    type: "quadrant",
    xAxis: ["手間が小さい", "手間が大きい"],
    yAxis: ["効果が小さい", "効果が大きい"],
    points: [
      { label: "テンプレ化", x: 0.2, y: 0.8 },
      { label: "全面刷新", x: 0.85, y: 0.9 },
      { label: "配色の調整", x: 0.15, y: 0.2 },
      { label: "旧機能の整理", x: 0.8, y: 0.25 },
    ],
  },
  swimlane: {
    type: "flow",
    direction: "LR",
    lanes: [
      { id: "u", label: "利用者" },
      { id: "s", label: "画面" },
      { id: "v", label: "サーバー" },
    ],
    nodes: [
      { id: "a", label: "ボタンを押す", lane: "u", shape: "round" },
      { id: "b", label: "入力を確かめる", lane: "s" },
      { id: "c", label: "正しい？", lane: "s", shape: "diamond" },
      { id: "d", label: "データを保存", lane: "v" },
      { id: "e", label: "結果を見る", lane: "u", shape: "round" },
    ],
    edges: [
      { from: "a", to: "b" },
      { from: "b", to: "c" },
      { from: "c", to: "d", label: "はい" },
      { from: "c", to: "a", label: "いいえ" },
      { from: "d", to: "e" },
    ],
  },
};
