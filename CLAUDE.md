共通ルールは ../CLAUDE.md を参照。
DB（共有Supabase）のルールは ../db-schemas/CLAUDE.md を参照。

# slide-app

テーマ（1枚目のタイトル）と中項目を入れると、Claude API で1回の依頼にまとめて Web 検索して要点をまとめ、
あらかじめ用意した背景画像の上に文字を配置した .pptx を作る。作ったスライド案は履歴に残る。
設計は `DESIGN.md` が正典。

- スキーマ: `slideapp` ／ ポート: `3009`
- `ANTHROPIC_API_KEY` を使う（サーバー側のみ。`NEXT_PUBLIC_` を付けない）。
  リサーチ・pptx の API はログイン必須
- モデルは調べる部分が `claude-sonnet-5-5`、箇条書きに整える部分が `claude-haiku-5-5`（API 料金を抑えるため。2026-10-08 に Opus 5.5 から変更）。
  Sonnet は安全判定で断られたとき `fallbacks: "default"` で別モデルに自動で切り替える。Haiku にはこの仕組みが無い
- `src/lib/database.types.ts` は 0103 から手書きした仮の型（Supabase CLI が未導入のため）。
  列を足したらここも直す。CLI を入れたら `supabase gen types typescript --schema slideapp` で置き換える

- テーマカラーはブルー（`DEFAULT_ACCENT_COLOR`）で固定。設定画面に選ぶ項目は置かない（共通ルールの例外。
  `../CLAUDE.md` の「既知の差異」）。`user_settings` 表は残っているが読み書きしない

## データモデルの決定事項

- 中項目ごとの中身（見出し・箇条書き・出典、任意で小項目 `subsections`）は `decks.sections` (jsonb) に持つ。
  中項目単位で検索・集計しないため列に分けない。読むときは `parseSections()` で形を確かめる。
  `subsections` は後から足した項目なので、無い履歴は小項目なしとして扱う
- 出典は `decks.sources` (jsonb) に全体で1つの一覧として持つ（0106 から）。古い履歴は `sections` の中に
  出典があるので、出典を出すときは必ず `allSources()` を通す
- 中項目・小項目・本文スライドの枚数に上限は置かない（2026-10-12 に撤廃）。代わりに AI の返事の長さの上限を枚数に合わせて増やす（`research.ts` の `outputTokens()`）。
  1回の依頼にまとめる形は変えていないので、本番の300秒（`maxDuration`）を超える量では失敗しうる
- 背景画像はアプリに同梱した `public/backgrounds/`（素材の番号つき5ファイル）だけを使う。アップロードは
  2026-10-08 に外した。Storage のバケット `slideapp-backgrounds`（0104）は残すが使わない
- 背景画像と文字枠の位置（`config/layout.json`）はアプリ共通。どちらもサーバーで fs から読むので、
  `next.config.ts` の `outputFileTracingIncludes` で Vercel にも同梱している
- 中項目のテンプレートは `templates` 表（`headings` jsonb、中身は `[{heading, subheadings}]`）。名前は本人の中で
  一意で、同じ名前の保存は上書き。読むときは `parseTemplateSections()` で形を確かめる（古い文字列の配列も読む）
- 箇条書きの数・1項目の文字数の上限は `config/layout.json` の `maxBullets` / `maxCharsPerBullet`。
  AI への指示にも同じ値を使う
- 文字の色（強調）は本文の文字列の中に `[[色|語]]` の印として持つ（`src/lib/slides/emphasis.ts`）。列は足さない。
  文字を画面に出す・pptx に書くときは必ず `splitRuns()` を通す（印が文字として出てしまうため）
- 「1つのコンテンツ」の箇条書きは入れ子（見出し行＋その下の説明行）で、参考資料（`19_アクセス指定子.pptx`）の密度に合わせる（2026-11-05）。
  保存の形は `bullets: string[]` のままで、説明行だけ行頭にタブを付ける。列は足さない。扱うときは必ず
  `src/lib/slides/nesting.ts` を通す（`isSub` / `lineText`）。枠に収まらないときは `render.ts` が文字を小さくする（11pt まで）。
  上限は `config/layout.json` の `maxHeadings` / `maxHeadingChars` / `maxDetails` / `maxDetailChars`。ほかの置き方は平らなまま
- 図解の見た目・文字・置き方の規則は `src/lib/diagram/DESIGN.md` が正典。**図解を直す前に必ず読む**（同じ指示を二度させないため）
- 図解（`diagram`）は、データ（JSON）で持つ。AI は座標を書かず、種類ごとの決まった形のデータだけを返し、座標は `src/lib/diagram/` が
  決まった計算で出して SVG にする（2026-11-05）。種類は flow（流れ図・相関図・帯つき）・mindmap・timeline・sequence・steps・pie・bar・line・quadrant・cycle・matrix・stats・funnel・venn。
  cycle/matrix/stats/funnel/venn は HTML 版だけ（`HTML_ONLY_TYPES`。SVG 版・サーバーの描画検査は持たず、データの形だけ確かめる）。
  データの形は `spec.ts` が正本。描いたあとに崩れ（文字のはみ出し・重なり）を検査し、読めない大きさになる図は失敗にする。
  画面では HTML+CSS の箱をブラウザで並べて測る版（`src/lib/diagram/html/`、全種類）で描き、収まらなければ文字を小さくし、それでも駄目なら
  計算で描く SVG 版（`render.ts`）に任せる。HTML 版は `<svg><foreignObject>` に入れて SVG 文字列にし、PNG もそれから作る（`lang="ja"` と
  `word-break: auto-phrase` で句のまとまりで折り返す。Chrome 系のみ）。サーバーとテストには DOM が無いので、AI の返したデータは
  `normalizeSlide` が SVG 版で描けるか確かめ、描けなければ図なしの置き方に戻す。`{` で始まらない記法は古い履歴の Mermaid として今までどおり描く
- スライドの「枠と中身」は `renderDeck()`（`src/lib/slides/render.ts`）が正本。pptx（`pptx.ts`）と詳細画面の
  プレビュー（`SlidePreview`）はどちらもこれを描くので、枠を足すときは render.ts を直す

- クライアント（`clients`）→ 授業（`courses`）→ 回（`decks.course_id` + `session_no`）の3段（0131、2026-11-28）。授業は全回の内容を
  `curriculum` (jsonb、`[{theme, topics, excludes}]`、配列の順番が第何回か) に持ち、読むときは `parseCurriculum()` を通す。
  回を作るときは `courseContext()`（`src/lib/slides/courses.ts`）で、その回の範囲・前の回までの要約・次の回の予定を調べる指示に足す。
  要約（`decks.summary`）は AI を使わず見出しの一覧から作る（`summarizeDeck()`）。クライアント・授業を消しても資料は消さず、つながりだけ外れる
  - 画面で入れるのはクライアント名と、授業名・全回数だけ（2026-11-28 ユーザー指示で簡素化）。`language` / `minutes` / `template_id` / `curriculum` の列は
    残すが画面では入れない（入っていれば指示に使う）。回を作るときは、前の回までの要約に加えて、直前の回の中身（見出しと箇条書き、
    `deckDetail()`）を読ませ、深さ・言葉づかい・用語をそろえる

## 対象外

スライド枚数の自動調整（箇条書きの手直し画面は 2026-10-21 に入れた）

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
