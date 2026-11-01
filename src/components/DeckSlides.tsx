"use client";

import { useEffect, useRef, useState } from "react";
import { updateDeckSectionsAction } from "@/app/decks/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DownloadButton } from "@/components/DownloadButton";
import { OriginalDropdown } from "@/components/OriginalDropdown";
import { SlideEditor } from "@/components/SlideEditor";
import { SlidePreview } from "@/components/SlidePreview";
import { changeLayout } from "@/lib/slides/changeLayout";
import type { Layout } from "@/lib/slides/layout";
import { renderDeck, type RenderedSlide } from "@/lib/slides/render";
import { canMove, canRemove, duplicateSlide, moveSlide, removeSlide, type SlidePos } from "@/lib/slides/structure";
import { SLIDE_LAYOUT_LABELS, SLIDE_LAYOUTS, type Deck, type Section, type SlideLayout, type Subsection } from "@/lib/slides/types";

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

  // sections を新しい内容にして保存する。変更前の内容は履歴に積む（undo のときは積まない）
  async function commit(sections: Section[], record = true) {
    if (record) setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), deck.sections]);
    setDeck({ ...deck, sections });
    setSaving(true);
    setError("");
    const save = updateDeckSectionsAction(id, sections).then((result) => {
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
      <div className="flex flex-col gap-1">
        {readOnly ? (
          <DownloadButton deck={deck} layout={layout} />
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
            {editing !== null && (
              <p className="text-xs text-[var(--muted)]">編集中のスライドを「保存」してから押してください。</p>
            )}
            <button
              type="button"
              onClick={undo}
              disabled={history.length === 0 || editing !== null}
              className="w-fit rounded-full border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95 disabled:opacity-40"
            >
              元に戻す（{history.length}）
            </button>
          </>
        )}
        {saving && <p className="text-xs text-[var(--muted)]">保存中…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      <ol className="flex flex-col gap-5">
        {slides.map((slide, index) => {
          const src = slide.source;
          const content = src ? slideOf(src) : undefined;
          const isEditing = src !== undefined && editing === keyOf(src);
          return (
            <li key={index} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                <span className="w-6 shrink-0">{index + 1}</span>
                {!readOnly && src && content && !isEditing && (
                  <>
                    <div className="w-full max-w-xs">
                      <OriginalDropdown
                        value={content.layout ?? "content"}
                        onChange={(next) => updateSlide((s) => changeLayout(s, next as SlideLayout), src.i, src.j)}
                        options={LAYOUT_OPTIONS}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(keyOf(src))}
                      className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--foreground)] transition-transform active:scale-95"
                    >
                      編集
                    </button>
                    {(() => {
                      const btn =
                        "shrink-0 rounded-md border border-[var(--border)] px-2 py-1.5 text-xs text-[var(--foreground)] transition-transform active:scale-95 disabled:opacity-40";
                      const idle = editing === null;
                      return (
                        <>
                          <button type="button" aria-label="1つ前へ" className={btn} disabled={!idle || !canMove(deck.sections, src, -1)} onClick={() => commit(moveSlide(deck.sections, src, -1))}>↑</button>
                          <button type="button" aria-label="1つ後ろへ" className={btn} disabled={!idle || !canMove(deck.sections, src, 1)} onClick={() => commit(moveSlide(deck.sections, src, 1))}>↓</button>
                          <button type="button" className={btn} disabled={!idle} onClick={() => commit(duplicateSlide(deck.sections, src))}>複製</button>
                          <button type="button" className={btn} disabled={!idle || !canRemove(deck.sections)} onClick={() => setRemoving(src)}>削除</button>
                        </>
                      );
                    })()}
                  </>
                )}
              </div>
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
