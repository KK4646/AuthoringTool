"use client";

import { useEffect, useRef, useState } from "react";
import { updateDeckSectionsAction } from "@/app/decks/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DownloadButton } from "@/components/DownloadButton";
import { NotebookButton } from "@/components/NotebookButton";
import { OriginalDropdown } from "@/components/OriginalDropdown";
import { SlideEditor } from "@/components/SlideEditor";
import { SlidePreview } from "@/components/SlidePreview";
import { changeLayout } from "@/lib/slides/changeLayout";
import type { Layout } from "@/lib/slides/layout";
import { renderDeck, type RenderedSlide } from "@/lib/slides/render";
import { canMove, canRemove, duplicateSlide, moveSlide, removeSlide, type SlidePos } from "@/lib/slides/structure";
import { SLIDE_LAYOUT_LABELS, SLIDE_LAYOUTS, type Deck, type Section, type Source, type SlideLayout, type Subsection } from "@/lib/slides/types";

// 元に戻せる回数。画面を開いている間だけ持つ（閉じると消える）
const MAX_HISTORY = 50;

const LAYOUT_OPTIONS = SLIDE_LAYOUTS.map((value) => ({ value, label: SLIDE_LAYOUT_LABELS[value] }));

/**
 * スライドを1枚ずつプレビューで並べる（編集タブと履歴の詳細で使う）。編集タブでは本文スライドの置き方を変えられ
 * （変えたらすぐ保存）、「編集」でプレビューの中の文字を直して色を付けられる（保存ボタンで保存）。
 * スライドの並べ替え・複製・削除もでき、変更は「元に戻す」（Ctrl+Z）で1つずつ戻せる。
 * readOnly（履歴）では見るだけ。ダウンロードはどちらでも、変えた後の内容で作る。
 */
export function DeckSlides({
  id,
  initialDeck,
  layout,
  readOnly = false,
}: {
  id: string;
  initialDeck: Deck;
  layout: Layout;
  readOnly?: boolean;
}) {
  const [deck, setDeck] = useState(initialDeck);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // 編集中の本文スライド（"i" または "i-j"）
  const [editing, setEditing] = useState<string | null>(null);
  // 最後に始めた保存。「保存してダウンロード」はこれが終わるのを待ってから pptx を作る
  const lastSave = useRef<Promise<boolean>>(Promise.resolve(true));

  const slides = renderDeck(deck, layout);

  // 変更前の sections。「元に戻す」で後ろから取り出す
  const [history, setHistory] = useState<Section[][]>([]);
  const [removing, setRemoving] = useState<SlidePos | null>(null);
  const [regenerating, setRegenerating] = useState<SlidePos | null>(null); // 作り直しの確認を出しているスライド
  const [busyKey, setBusyKey] = useState<string | null>(null); // 作り直し中のスライド

  // 1枚だけ調べ直して中身を置き換える（見出しは変えない）。出典は全体の一覧に足す。元に戻せる
  async function regenerate(pos: SlidePos) {
    const section = deck.sections[pos.i];
    const target = pos.j === undefined ? section : (section.subsections ?? [])[pos.j];
    setBusyKey(pos.j === undefined ? `${pos.i}` : `${pos.i}-${pos.j}`);
    setError("");
    try {
      const res = await fetch("/api/research/slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: deck.title,
          heading: section.heading,
          subheading: pos.j === undefined ? undefined : target.heading,
          role: target.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "作り直しに失敗しました。");
      const replace = (slide: Subsection): Subsection => ({
        heading: slide.heading,
        sources: slide.sources,
        ...(slide.role ? { role: slide.role } : {}),
        ...(slide.label ? { label: slide.label } : {}),
        ...data.body,
      });
      const sections = deck.sections.map((s, si) => {
        if (si !== pos.i) return s;
        // 古い項目（置き方ごとの右の段・コードなど）は残さず、新しい中身に置き換える
        if (pos.j === undefined) return { ...replace(s), ...(s.subsections ? { subsections: s.subsections } : {}) };
        return { ...s, subsections: (s.subsections ?? []).map((sub, sj) => (sj === pos.j ? replace(sub) : sub)) };
      });
      const known = new Set(deck.sources.map((src) => src.url));
      await commit(sections, true, [...deck.sources, ...(data.sources as Source[]).filter((src) => !known.has(src.url))]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyKey(null);
    }
  }

  // sections を新しい内容にして保存する。変更前の内容は履歴に積む（undo のときは積まない）
  async function commit(sections: Section[], record = true, sources?: Source[]) {
    if (record) setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), deck.sections]);
    setDeck({ ...deck, sections, ...(sources ? { sources } : {}) });
    setSaving(true);
    setError("");
    const save = updateDeckSectionsAction(id, sections, sources).then((result) => {
      setSaving(false);
      if (result.error) setError(`${result.error} もう一度変えてから保存してください。`);
      return !result.error;
    });
    lastSave.current = save;
    await save;
  }

  // i 番目の中項目（j があればその小項目）を update で置き換えて保存する
  async function updateSlide(update: (slide: Subsection) => Subsection, i: number, j?: number) {
    await commit(
      deck.sections.map((s, si) => {
        if (si !== i) return s;
        if (j === undefined) return { ...s, ...update(s) };
        return {
          ...s,
          subsections: (s.subsections ?? []).map((sub, sj) => (sj === j ? update(sub) : sub)),
        };
      }),
    );
  }

  async function undo() {
    const previous = history[history.length - 1];
    if (!previous || editing !== null) return;
    setHistory(history.slice(0, -1));
    await commit(previous, false);
  }

  // Ctrl+Z / Cmd+Z。文字を直している間や入力欄の中では、ブラウザ標準の取り消しに任せる
  const undoRef = useRef(undo);
  useEffect(() => {
    undoRef.current = undo;
  });
  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      e.preventDefault();
      void undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly]);

  const slideOf = ({ i, j }: NonNullable<RenderedSlide["source"]>): Subsection =>
    j === undefined ? deck.sections[i] : (deck.sections[i].subsections ?? [])[j];
  const keyOf = ({ i, j }: NonNullable<RenderedSlide["source"]>) => (j === undefined ? `${i}` : `${i}-${j}`);

  return (
    <>
      {/* 上に固定する操作欄。長い資料でも、保存・ダウンロード・元に戻すと、各スライドへの移動がいつでも使える */}
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 border-b border-[var(--border)] bg-[var(--background)] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          {readOnly ? (
            <>
              <DownloadButton deck={deck} layout={layout} />
              <NotebookButton deck={deck} />
            </>
          ) : (
            <>
              {/* 置き方・文字の変更はその場で保存しているので、ここでは保存が終わるのを待ってから作る */}
              <DownloadButton
                deck={deck}
                layout={layout}
                label="保存してダウンロード"
                disabled={editing !== null}
                beforeDownload={() => lastSave.current}
              />
              <NotebookButton deck={deck} />
              <button
                type="button"
                onClick={undo}
                disabled={history.length === 0 || editing !== null}
                className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition-transform active:scale-95 disabled:opacity-40"
              >
                元に戻す{history.length > 0 ? `（${history.length}）` : ""}
              </button>
              <span className="text-xs text-[var(--muted)]" aria-live="polite">
                {saving ? "保存中…" : "保存しました"}
              </span>
            </>
          )}
        </div>
        {editing !== null && (
          <p className="text-xs text-[var(--muted)]">編集中のスライドを「保存」するか「キャンセル」してから、ほかの操作ができます。</p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {/* 番号のボタンで、そのスライドへ移る */}
        <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label="スライドへ移動">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() =>
                document.getElementById(`slide-${index + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="min-w-8 shrink-0 rounded-md border border-[var(--border)] px-2 py-1 text-xs transition-transform active:scale-95"
            >
              {index + 1}
            </button>
          ))}
        </nav>
      </div>

      <ol className="flex flex-col gap-6">
        {slides.map((slide, index) => {
          const src = slide.source;
          const content = src ? slideOf(src) : undefined;
          const isEditing = src !== undefined && editing === keyOf(src);
          const btn =
            "shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--foreground)] transition-transform active:scale-95 disabled:opacity-40";
          const idle = editing === null;
          return (
            <li key={index} id={`slide-${index + 1}`} className="flex scroll-mt-28 flex-col gap-2">
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <span className="w-6 shrink-0 text-sm font-semibold text-[var(--foreground)]">{index + 1}</span>
                {!readOnly && src && content && !isEditing && (
                  <>
                    <div className="min-w-0 max-w-xs flex-1">
                      <OriginalDropdown
                        value={content.layout ?? "content"}
                        onChange={(next) => updateSlide((s) => changeLayout(s, next as SlideLayout), src.i, src.j)}
                        options={LAYOUT_OPTIONS}
                      />
                    </div>
                    <button type="button" onClick={() => setEditing(keyOf(src))} className={`${btn} border-[var(--accent)] text-[var(--accent)]`}>
                      文字を直す
                    </button>
                  </>
                )}
              </div>
              {!readOnly && src && content && !isEditing && (
                <div className="flex flex-wrap items-center gap-1.5 pl-8 text-xs">
                  <button type="button" aria-label="1つ前へ" className={btn} disabled={!idle || !canMove(deck.sections, src, -1)} onClick={() => commit(moveSlide(deck.sections, src, -1))}>↑ 前へ</button>
                  <button type="button" aria-label="1つ後ろへ" className={btn} disabled={!idle || !canMove(deck.sections, src, 1)} onClick={() => commit(moveSlide(deck.sections, src, 1))}>↓ 後ろへ</button>
                  <button type="button" className={btn} disabled={!idle} onClick={() => commit(duplicateSlide(deck.sections, src))}>複製</button>
                  <button type="button" className={btn} disabled={!idle || busyKey !== null} onClick={() => setRegenerating(src)}>
                    {busyKey === keyOf(src) ? "作成中…" : "調べ直す"}
                  </button>
                  <button type="button" className={`${btn} border-red-600 text-red-600`} disabled={!idle || !canRemove(deck.sections)} onClick={() => setRemoving(src)}>削除</button>
                </div>
              )}
              {isEditing && content ? (
                <SlideEditor
                  slide={content}
                  layoutDef={layout.layouts[content.layout ?? "content"]}
                  onSave={(next) => {
                    setEditing(null);
                    updateSlide(() => next, src.i, src.j);
                  }}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <SlidePreview slide={slide} />
              )}
            </li>
          );
        })}
      </ol>
      {regenerating && (
        <ConfirmDialog
          message="このスライドの中身を、調べ直して作り直します。Web検索とAIの料金がかかり、1〜2分かかります。「元に戻す」で戻せます。"
          confirmLabel="調べ直す"
          onConfirm={() => {
            const pos = regenerating;
            setRegenerating(null);
            void regenerate(pos);
          }}
          onCancel={() => setRegenerating(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          message="このスライドを削除しますか？（「元に戻す」で戻せます）"
          onConfirm={() => {
            const pos = removing;
            setRemoving(null);
            void commit(removeSlide(deck.sections, pos));
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  );
}
