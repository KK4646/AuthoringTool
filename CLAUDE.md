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
- **図解は 2026-11-28 に廃止した**（ユーザーの決定）。AI は図解の置き方を作らない。図解の置き方で保存された古い履歴は、
  読むときに図を外して文字だけの置き方に読み替える（`types.ts` の `withoutDiagram`。コード＋図解はコード、ほかは1つのコンテンツ、
  箇条書きも無い全画面の図はタイトルのみ）。保存されたデータは書き換えない。自由編集の図解の要素も読むときに外す。
  Storage のバケット `slideapp-diagrams`（0120）は使わない。ポリシーは 0133 で外し、バケットはダッシュボードで消す
- スライドの「枠と中身」は `renderDeck()`（`src/lib/slides/render.ts`）が正本。pptx（`pptx.ts`）と詳細画面の
  プレビュー（`SlidePreview`）はどちらもこれを描くので、枠を足すときは render.ts を直す

- 小項目1つ分の流れ（2026-12-09 ユーザー指示）は `src/lib/slides/pageTemplate.ts` のテンプレートだけで決める。順番は
  概要説明 → テストプログラム（全体のコード） → テストプログラムの解説 → 実行結果の解説 → 補足（補足は AI が内容に合った名前を付け、無ければ省く）。
  各枚は `role`（役割）と `label`（見出しの前の名前）を持ち、見出しは表示のときだけ「名前｜小項目名」にする（`headingWithLabel`。保存する `heading` は小項目名のまま）。
  コードの枚は名前なし。1枚作り直すときは `role` の指示で作る。中項目の区切りスライドは 2026-12-09 に復活（小項目の前に1枚）。
  「1つのコンテンツ」の見出し行が3つ以上なら、生成時に2つずつ別の枚へ分ける（`splitNested`）。箇条書きの行末の「。」は付けない（`stripPeriod`）。
  どちらも保存済みの資料には効かない
  - 流れ（2026-12-09 に確定）: 概要説明（要件＋新出単語）→ テストプログラム（`code-only`）→ その解説 → 実行結果（`code-top`。上にコード、下に説明）→ 補足。
    実行結果の枚は「結果が先、解説が後」にするため、コードが上
  - コード枠の高さは行数に合わせて縮め（`compactCode`。1行の結果に広い枠を取らない）、下に説明があればコード枠のすぐ下に詰める。実行結果の枠はターミナル風（黒い塗り・細い枠線・上に「実行結果」の帯。`config/layout.json` の `code-top` の `line` / `bar`）
  - まとめ課題（2026-12-10）: 中項目ごとに1つ（その中のテストプログラムを内包）。形は「コードの穴埋めのみ」（空欄 `____①____` を1〜3か所）。
    `sections[].task`（`prompt` / 空欄入りの `code` / 完全な `answer`）に持ち、中項目の小項目スライドの後ろに1枚（`code` の置き方）、同じ内容を .ipynb（`notebook.ts`。
    ブラウザで作ってダウンロード。Colab・VS Code で開ける）にする。AI は資料づくりの最後に Haiku で1回だけ呼ぶ（`composeTasks`）。失敗しても資料づくりは止めず、課題なしで返す。
    **解説のコードは穴あきにしない**（課題にだけ使う）。ノートは Python 前提。自分で調べる課題は今は入れない（必要になったら足す）
  - 新出単語は概要説明の枚に「単語解説：」の見出し行＋用語の行で並べる（`glossaryLines`）。説明が短ければ「用語：説明」の1行、長ければ「用語：」の下に2段目の行
    （行頭のタブ2つ。`nesting.ts` の `levelOf`）。単語解説のまとまりの後ろは1行ぶん空ける。説明が長い単語を含む単語解説は1枚を使う
  - コードだけを見せる置き方 `code-only`（2026-12-09）: 見出し＋コード枠だけ（箇条書きなし）。行数の上限は `maxCodeOnlyLines`（20。ふつうの `code` は10）。テンプレートのテストプログラムの枚はこれを使い、枠に収まらないときはコードの文字が小さくなる
- 参考資料の文字（2026-12-09、完全には合わせない）: 書体 Noto Sans JP、見出し 32、本文は見出し行 28 太字・最後に「：」・説明行 24・最小 20。
  入れ子の見出し行は 28pt から始めて枠に収まるまで小さくし、説明行は4pt小さい。「：」は表示と pptx にだけ付け、保存する文字には付けない（`withColon`）

- クライアント（`clients`）→ 授業（`courses`）→ 回（`decks.course_id` + `session_no`）の3段（0131、2026-11-28）。授業は全回の内容を
  `curriculum` (jsonb、`[{theme, topics, excludes}]`、配列の順番が第何回か) に持ち、読むときは `parseCurriculum()` を通す。
  回を作るときは `courseContext()`（`src/lib/slides/courses.ts`）で、その回の範囲・前の回までの要約・次の回の予定を調べる指示に足す。
  要約（`decks.summary`）は AI を使わず見出しの一覧から作る（`summarizeDeck()`）。クライアント・授業を消しても資料は消さず、つながりだけ外れる
  - 画面で入れるのはクライアント名と、授業名・全回数だけ（2026-11-28 ユーザー指示で簡素化）。`language` / `minutes` / `template_id` / `curriculum` の列は
    残すが画面では入れない（入っていれば指示に使う）。回を作るときは、前の回までの要約に加えて、直前の回の中身（見出しと箇条書き、
    `deckDetail()`）を読ませ、深さ・言葉づかい・用語をそろえる
  - 前期・後期（0134、2026-12-01）: 授業は `first_term_sessions` / `second_term_sessions` と、前期の `curriculum`・後期の `curriculum_second` を持つ。
    資料は `decks.term`（`first`/`second`）＋ `session_no`（期ごとに第1回から）。`total_sessions` は残すが使わない。期の扱いは `termPlans()` / `termSessions()` を通す。
    回ごとの内容は配列の順番が第何回かなので、保存時は末尾の空の回だけを落とす（`trimPlans()`）

- 質感（2026-12-01 ユーザー指示）: 背景はアイボリー（`#f7f5f0`）にごく薄いノイズ、文字は暖かみのある濃い灰色、線は細く薄く、角丸は小さく、
  影はごく控えめ、動きは 400ms で減速。値は `globals.css` に集めた。書体と配置・情報量は変えない（明朝体や雑誌風の配置は入れない）
- 書体: 画面の文字は全アプリ共通の角ゴシック体（Noto Sans JP）。左のタブ・下部のタブバーの文字だけ、少し遊び心のある
  M PLUS 1 にする（ユーザーの指示、2026-11-28。`layout.tsx` の `--font-mplus1`）

## 対象外

スライド枚数の自動調整（箇条書きの手直し画面は 2026-10-21 に入れた）

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
