"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveFreeSlidesAction } from "@/app/decks/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FreeCanvas } from "@/components/FreeCanvas";
import { OriginalDropdown } from "@/components/OriginalDropdown";
import { colorSelection, readLines } from "@/lib/slides/editDom";
import { contentFreeSlide, type FreeSlide } from "@/lib/slides/elements";
import type { Layout } from "@/lib/slides/layout";
import { SLIDE_LAYOUT_LABELS, SLIDE_LAYOUTS, type SlideLayout, type Subsection } from "@/lib/slides/types";
import { downloadFreePptx } from "@/lib/slides/download";
import { EMPHASIS_COLORS, type EmphasisKey } from "@/lib/slides/emphasis";
import {
  addElement,
  duplicate,
  duplicateSlideAt,
  insertSlide,
  moveSlideBy,
  newSlideId,
  placeRect,
  removeElement,
  removeSlideAt,
  reorder,
  replaceSlide,
  setContent,
  setShape,
  setStyle,
} from "@/lib/slides/freeOps";
import { checkImage, IMAGE_BUCKET, imagePath, type IMAGE_TYPES } from "@/lib/slides/images";
import { createClient } from "@/lib/supabase/client";

// 元に戻せる回数。画面を開いている間だけ持つ
const MAX_HISTORY = 100;
// 変更してから保存するまでの待ち（続けて動かしている間に何度も保存しないため）
const SAVE_DELAY_MS = 700;

// 文字・塗りに選べる色（暗い背景の上で読める明るい色と、明るい塗りの上で読める濃い色）
const SWATCHES = ["FFFFFF", "FFD966", "FF8A80", "A5F3A5", "8EC9FF", "DCE8FA", "1F2A44", "24365A"];

const btn =
  "shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--foreground)] transition-transform active:scale-95 disabled:opacity-40";
const btnOn = "border-[var(--accent)] bg-[var(--accent)]/15";

// スライドの目印にする短い文字（最初の文字の要素から）
function slideLabel(slide: FreeSlide, index: number): string {
  const first = slide.elements.find((el) => el.type === "text" && el.text.trim());
  const text = first && first.type === "text" ? first.text.replace(/\[\[\w+\|([^\]]*)\]\]/g, "$1") : "";
  return `${index + 1} ${text.slice(0, 6)}`;
}

/**
 * パワポ風の自由編集。スライドを要素の一覧で持ち、枠をドラッグで動かし・大きさを変え、書式パネルで文字の見た目を変える。
 * 変更はすぐ画面に反映し、少し待ってからまとめて保存する。「元に戻す」「やり直す」は画面を開いている間だけ（最大100回）
 */
export function FreeEditor({
  id,
  title,
  initialSlides,
  layout,
}: {
  id: string;
  title: string;
  initialSlides: FreeSlide[];
  layout: Layout;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [past, setPast] = useState<FreeSlide[][]>([]);
  const [future, setFuture] = useState<FreeSlide[][]>([]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removingSlide, setRemovingSlide] = useState(false);
  const [regenerating, setRegenerating] = useState(false); // 調べ直しの確認を出している
  const [busyRegenerate, setBusyRegenerate] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const editRoot = useRef<HTMLDivElement>(null);

  const slide = slides[slideIndex];
  const selected = slide.elements.find((el) => el.id === selectedId) ?? null;

  // ---- 保存（変更のあと少し待ってまとめて。前の保存が終わってから次を始め、順番が入れ替わらないようにする） ----
  const latest = useRef(slides);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));

  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    if (!dirty.current) return chain.current;
    dirty.current = false;
    const snapshot = latest.current;
    setSaveState("saving");
    chain.current = chain.current.then(async () => {
      const result = await saveFreeSlidesAction(id, snapshot);
      if (result.error) {
        dirty.current = true; // 次の変更・ダウンロードでやり直す
        setError(result.error);
        setSaveState("error");
        return false;
      }
      setError("");
      setSaveState(dirty.current ? "dirty" : "saved");
      return true;
    });
    return chain.current;
  }, [id]);

  // 画面を離れるときに、待っていた保存を済ませる
  useEffect(() => () => void flush(), [flush]);

  function replace(next: FreeSlide[]) {
    setSlides(next);
    latest.current = next;
    dirty.current = true;
    setSaveState("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }

  // 変更を確定する（元に戻せるよう、変更前を履歴に積む）
  function commit(next: FreeSlide[]) {
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), slides]);
    setFuture([]);
    replace(next);
  }

  function undo() {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture((f) => [slides, ...f]);
    setEditingId(null);
    replace(previous);
  }

  function redo() {
    const [next, ...rest] = future;
    if (!next) return;
    setFuture(rest);
    setPast((p) => [...p, slides]);
    setEditingId(null);
    replace(next);
  }

  // ---- 要素の操作 ----
  function update(change: (s: FreeSlide[]) => FreeSlide[]) {
    commit(change(slides));
  }

  function addText() {
    const { slides: next, id: newId } = addElement(slides, slideIndex, (elementId) => ({
      id: elementId,
      type: "text",
      role: "free",
      x: 4,
      y: 3,
      w: 5,
      h: 1,
      text: "テキスト",
      style: { fontSize: 28, color: "FFFFFF", bold: false, align: "left", valign: "top" },
    }));
    commit(next);
    setSelectedId(newId);
    setEditingId(newId);
  }

  // 図形を足す。四角・丸は淡い青の塗り、線・矢印は白い横線で、足したあとに動かして整える
  function addShape(shape: "rect" | "ellipse" | "line" | "arrow") {
    const isLine = shape === "line" || shape === "arrow";
    const { slides: next, id: newId } = addElement(slides, slideIndex, (elementId) => ({
      id: elementId,
      type: "shape",
      shape,
      x: 4,
      y: isLine ? 3.5 : 2.5,
      w: isLine ? 4 : 3,
      h: isLine ? 0.3 : 2,
      ...(isLine ? { line: "FFFFFF", lineWidth: 3 } : { fill: "DCE8FA" }),
    }));
    commit(next);
    setSelectedId(newId);
  }

  // 画像を取り込む。Storage に保存してから、縦横比を保った大きさで要素として足す
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  async function addImage(file: File) {
    const problem = checkImage(file);
    if (problem) {
      setError(problem);
      return;
    }
    setUploading(true);
    setError("");
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("ログインしてください。");
      const path = imagePath(data.user.id, crypto.randomUUID(), file.type as keyof typeof IMAGE_TYPES);
      const bitmap = await createImageBitmap(file);
      const aspect = bitmap.width / bitmap.height;
      bitmap.close();
      const { error: uploadError } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type });
      if (uploadError) throw new Error("画像の保存に失敗しました。");
      // 幅6インチ・高さ5インチに収まる大きさで、スライドの中央あたりに置く
      const w = Math.min(6, 5 * aspect);
      const h = w / aspect;
      const { slides: next, id: newId } = addElement(latest.current, slideIndex, (elementId) => ({
        id: elementId,
        type: "image",
        path,
        alt: file.name,
        aspect,
        x: Math.round(((13.333 - w) / 2) * 20) / 20,
        y: Math.round(((7.5 - h) / 2) * 20) / 20,
        w: Math.round(w * 100) / 100,
        h: Math.round(h * 100) / 100,
      }));
      commit(next);
      setSelectedId(newId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  }

  // ---- スライドの操作（元に戻す・やり直すの対象） ----
  function goTo(index: number) {
    setSlideIndex(index);
    setSelectedId(null);
  }

  // 置き方の雛形からスライドを足す（"" は空白）。今のスライドの直後に入れる
  function addSlide(kind: string) {
    const newId = newSlideId(slides);
    const fresh: FreeSlide =
      kind === ""
        ? { id: newId, background: slide.background, backgroundColor: slide.backgroundColor, elements: [] }
        : contentFreeSlide(layout, { heading: "見出し", bullets: ["ここに項目を書きます"], sources: [], layout: kind as SlideLayout }, newId);
    commit(insertSlide(slides, slideIndex, fresh));
    goTo(slideIndex + 1);
  }

  function duplicateSlide() {
    const { slides: next, index } = duplicateSlideAt(slides, slideIndex);
    commit(next);
    goTo(index);
  }

  function removeSlide() {
    commit(removeSlideAt(slides, slideIndex));
    goTo(Math.min(slideIndex, slides.length - 2));
  }

  function moveSlide(dir: -1 | 1) {
    commit(moveSlideBy(slides, slideIndex, dir));
    setSlideIndex(slideIndex + dir);
  }

  // 見出しの要素の文字（色の印を除く）。調べ直しはこの見出しの話題で行う
  const headingText = (() => {
    const el = slide.elements.find((e) => e.type === "text" && e.role === "heading");
    return el && el.type === "text" ? el.text.replace(/\[\[\w+\|([^\]]*)\]\]/g, "$1").trim() : "";
  })();

  // 見出しの話題で1枚だけ調べ直し、置き方の雛形に並べ直して差し替える（手で動かした位置・足した要素はこのスライドでは消える）
  async function regenerate() {
    setBusyRegenerate(true);
    setError("");
    try {
      const res = await fetch("/api/research/slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, heading: headingText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "調べ直しに失敗しました。");
      const content: Subsection = { heading: headingText, sources: [], ...data.body };
      commit(replaceSlide(latest.current, slideIndex, contentFreeSlide(layout, content, slide.id)));
      setSelectedId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyRegenerate(false);
    }
  }

  function duplicateSelected() {
    if (!selected) return;
    const { slides: next, id: copyId } = duplicate(slides, slideIndex, selected.id);
    commit(next);
    setSelectedId(copyId);
  }

  function removeSelected() {
    if (!selected) return;
    commit(removeElement(slides, slideIndex, selected.id));
    setSelectedId(null);
    setEditingId(null);
  }

  // 文字を直し終える。中身が変わっていたら確定する（キャンセルは変えずに戻る）
  function finishEditing(apply: boolean) {
    const el = slide.elements.find((e) => e.id === editingId);
    setEditingId(null);
    if (!apply || !el || !editRoot.current) return;
    const field = editRoot.current.querySelector<HTMLElement>("[data-key]");
    if (!field) return;
    const lines = readLines(field);
    if (el.type === "text") {
      const text = lines.join("\n");
      if (text !== el.text) update((s) => setContent(s, slideIndex, el.id, text));
    } else if (el.type === "list" && JSON.stringify(lines) !== JSON.stringify(el.lines)) {
      update((s) => setContent(s, slideIndex, el.id, lines));
    }
  }

  // ---- キーボード ----
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (e) => {
      const target = e.target as HTMLElement | null;
      const typing = target?.isContentEditable || target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";
      const mod = e.ctrlKey || e.metaKey;
      if (editingId) {
        if (e.key === "Escape") finishEditing(false);
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === "d" && selected) {
        e.preventDefault();
        duplicateSelected();
      } else if (selected && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        setRemoving(true);
      } else if (selected && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 0.05;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        update((s) => placeRect(s, slideIndex, selected.id, { x: selected.x + dx, y: selected.y + dy, w: selected.w, h: selected.h }));
      } else if (e.key === "Escape") {
        setSelectedId(null);
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function download() {
    setDownloading(true);
    setError("");
    try {
      if (!(await flush())) return;
      await downloadFreePptx(title, latest.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDownloading(false);
    }
  }

  const styled = selected && (selected.type === "text" || selected.type === "list") ? selected : null;
  const style = (change: Parameters<typeof setStyle>[3]) => styled && update((s) => setStyle(s, slideIndex, styled.id, change));
  const keepSelection = (e: React.MouseEvent) => e.preventDefault(); // 文字の選択が消えないように
  const colorText = (key?: EmphasisKey) => editRoot.current && colorSelection(editRoot.current, key);

  return (
    <div className="flex flex-col gap-3">
      {/* 上に固定する操作欄 */}
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 border-b border-[var(--border)] bg-[var(--background)] px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={download}
            disabled={downloading || editingId !== null}
            className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
          >
            {downloading ? "作成中…" : "保存してダウンロード"}
          </button>
          <button type="button" onClick={undo} disabled={past.length === 0 || editingId !== null} className={btn}>
            元に戻す
          </button>
          <button type="button" onClick={redo} disabled={future.length === 0 || editingId !== null} className={btn}>
            やり直す
          </button>
          <span className="text-xs text-[var(--muted)]" aria-live="polite">
            {{ saved: "保存しました", dirty: "変更あり", saving: "保存中…", error: "保存に失敗しました" }[saveState]}
          </span>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <nav className="flex gap-1.5 overflow-x-auto pb-1" aria-label="スライドを選ぶ">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              disabled={editingId !== null}
              onClick={() => goTo(i)}
              className={`shrink-0 rounded-md border px-2 py-1 text-xs transition-transform active:scale-95 disabled:opacity-40 ${i === slideIndex ? "border-[var(--accent)] bg-[var(--accent)]/15" : "border-[var(--border)]"}`}
            >
              {slideLabel(s, i)}
            </button>
          ))}
        </nav>
      </div>

      {/* スライドの操作 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="w-44">
          <OriginalDropdown value="" onChange={addSlide} placeholder="＋ スライドを足す" options={[{ value: "", label: "空白" }, ...SLIDE_LAYOUTS.map((value) => ({ value, label: SLIDE_LAYOUT_LABELS[value] }))]} />
        </div>
        <button type="button" className={btn} disabled={editingId !== null || slideIndex === 0} onClick={() => moveSlide(-1)}>← 前へ</button>
        <button type="button" className={btn} disabled={editingId !== null || slideIndex === slides.length - 1} onClick={() => moveSlide(1)}>後ろへ →</button>
        <button type="button" className={btn} disabled={editingId !== null} onClick={duplicateSlide}>スライドを複製</button>
        <button type="button" className={btn} disabled={editingId !== null || !headingText || busyRegenerate} onClick={() => setRegenerating(true)}>
          {busyRegenerate ? "作成中…" : "調べ直す"}
        </button>
        <button type="button" className={`${btn} border-red-600 text-red-600`} disabled={editingId !== null || slides.length <= 1} onClick={() => setRemovingSlide(true)}>スライドを削除</button>
      </div>

      <FreeCanvas
        slide={slide}
        selectedId={selectedId}
        editingId={editingId}
        editRootRef={editRoot}
        onSelect={(next) => {
          if (editingId) finishEditing(true);
          setSelectedId(next);
        }}
        onEditStart={(elementId) => setEditingId(elementId)}
        onChangeRect={(elementId, rect) => update((s) => placeRect(s, slideIndex, elementId, rect))}
      />

      {/* 道具の欄 */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] p-3">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={btn} onClick={addText} disabled={editingId !== null}>
            ＋ 文字
          </button>
          {(["rect", "ellipse", "line", "arrow"] as const).map((shape) => (
            <button key={shape} type="button" className={btn} onClick={() => addShape(shape)} disabled={editingId !== null}>
              ＋ {{ rect: "四角", ellipse: "丸", line: "線", arrow: "矢印" }[shape]}
            </button>
          ))}
          <button type="button" className={btn} onClick={() => fileInput.current?.click()} disabled={editingId !== null || uploading}>
            {uploading ? "取り込み中…" : "＋ 画像"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // 同じ画像をもう一度選べるように
              if (file) void addImage(file);
            }}
          />
        </div>

        {editingId && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-[var(--muted)]">文字を直しています。文字を選んで色を付けられます。</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {EMPHASIS_COLORS.map((c) => (
                <button key={c.key} type="button" onMouseDown={keepSelection} onClick={() => colorText(c.key)} className={`${btn} rounded-full`}>
                  <span className="mr-1 inline-block h-3 w-3 rounded-full border border-black/20 align-middle" style={{ background: `#${c.hex}` }} />
                  {c.label}
                </button>
              ))}
              <button type="button" onMouseDown={keepSelection} onClick={() => colorText()} className={`${btn} rounded-full`}>
                色を外す
              </button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => finishEditing(true)} className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95">
                完了
              </button>
              <button type="button" onClick={() => finishEditing(false)} className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95">
                キャンセル
              </button>
            </div>
          </div>
        )}

        {!editingId && !selected && (
          <p className="text-xs text-[var(--muted)]">
            枠を押して選ぶと、ドラッグで動かし、角や辺で大きさを変えられます。ダブルクリックで文字を直します。矢印キーで少しずつ動かせます。
          </p>
        )}

        {!editingId && selected && (
          <div className="flex flex-col gap-3">
            {styled && (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--muted)]">大きさ</span>
                  <button type="button" className={btn} onClick={() => style({ fontSize: Math.max(8, styled.style.fontSize - 1) })}>－</button>
                  <span className="w-8 text-center text-sm">{Math.round(styled.style.fontSize)}</span>
                  <button type="button" className={btn} onClick={() => style({ fontSize: Math.min(96, styled.style.fontSize + 1) })}>＋</button>
                  <button type="button" className={`${btn} font-bold ${styled.style.bold ? btnOn : ""}`} onClick={() => style({ bold: !styled.style.bold })}>B</button>
                  <button type="button" className={`${btn} italic ${styled.style.italic ? btnOn : ""}`} onClick={() => style({ italic: !styled.style.italic })}>I</button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--muted)]">揃え</span>
                  {(["left", "center", "right"] as const).map((a) => (
                    <button key={a} type="button" className={`${btn} ${styled.style.align === a ? btnOn : ""}`} onClick={() => style({ align: a })}>
                      {{ left: "左", center: "中", right: "右" }[a]}
                    </button>
                  ))}
                  {(["top", "middle", "bottom"] as const).map((v) => (
                    <button key={v} type="button" className={`${btn} ${styled.style.valign === v ? btnOn : ""}`} onClick={() => style({ valign: v })}>
                      {{ top: "上", middle: "中央", bottom: "下" }[v]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--muted)]">文字色</span>
                  {SWATCHES.map((hex) => (
                    <button key={hex} type="button" aria-label={`文字色 ${hex}`} onClick={() => style({ color: hex })} className={`h-6 w-6 rounded-full border transition-transform active:scale-90 ${styled.style.color === hex ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-black/30"}`} style={{ background: `#${hex}` }} />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--muted)]">塗り</span>
                  <button type="button" className={`${btn} ${styled.style.fill ? "" : btnOn}`} onClick={() => style({ fill: undefined })}>なし</button>
                  {SWATCHES.map((hex) => (
                    <button key={hex} type="button" aria-label={`塗り ${hex}`} onClick={() => style({ fill: hex })} className={`h-6 w-6 rounded-md border transition-transform active:scale-90 ${styled.style.fill === hex ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-black/30"}`} style={{ background: `#${hex}` }} />
                  ))}
                </div>
              </>
            )}
            {selected.type === "shape" && (
              <>
                {(selected.shape === "rect" || selected.shape === "ellipse") && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[var(--muted)]">塗り</span>
                    <button type="button" className={`${btn} ${selected.fill ? "" : btnOn}`} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: undefined, line: selected.line, lineWidth: selected.lineWidth }))}>なし</button>
                    {SWATCHES.map((hex) => (
                      <button key={hex} type="button" aria-label={`塗り ${hex}`} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: hex, line: selected.line, lineWidth: selected.lineWidth }))} className={`h-6 w-6 rounded-md border transition-transform active:scale-90 ${selected.fill === hex ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-black/30"}`} style={{ background: `#${hex}` }} />
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--muted)]">{selected.shape === "line" || selected.shape === "arrow" ? "色" : "枠線"}</span>
                  {(selected.shape === "rect" || selected.shape === "ellipse") && (
                    <button type="button" className={`${btn} ${selected.line ? "" : btnOn}`} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: selected.fill, line: undefined, lineWidth: selected.lineWidth }))}>なし</button>
                  )}
                  {SWATCHES.map((hex) => (
                    <button key={hex} type="button" aria-label={`線の色 ${hex}`} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: selected.fill, line: hex, lineWidth: selected.lineWidth ?? 3 }))} className={`h-6 w-6 rounded-full border transition-transform active:scale-90 ${selected.line === hex ? "border-[var(--accent)] ring-2 ring-[var(--accent)]" : "border-black/30"}`} style={{ background: `#${hex}` }} />
                  ))}
                  <span className="ml-1 text-xs text-[var(--muted)]">太さ</span>
                  <button type="button" className={btn} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: selected.fill, line: selected.line ?? "FFFFFF", lineWidth: Math.max(1, (selected.lineWidth ?? 2) - 1) }))}>－</button>
                  <span className="w-6 text-center text-sm">{selected.lineWidth ?? 2}</span>
                  <button type="button" className={btn} onClick={() => update((s) => setShape(s, slideIndex, selected.id, { fill: selected.fill, line: selected.line ?? "FFFFFF", lineWidth: Math.min(20, (selected.lineWidth ?? 2) + 1) }))}>＋</button>
                </div>
              </>
            )}
            {selected.type === "image" && selected.aspect && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  className={btn}
                  onClick={() => update((s) => placeRect(s, slideIndex, selected.id, { x: selected.x, y: selected.y, w: selected.w, h: selected.w / selected.aspect! }))}
                >
                  縦横比をもとに戻す
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--muted)]">重ね順</span>
              <button type="button" className={btn} onClick={() => update((s) => reorder(s, slideIndex, selected.id, "front"))}>最前面</button>
              <button type="button" className={btn} onClick={() => update((s) => reorder(s, slideIndex, selected.id, "forward"))}>前へ</button>
              <button type="button" className={btn} onClick={() => update((s) => reorder(s, slideIndex, selected.id, "backward"))}>後ろへ</button>
              <button type="button" className={btn} onClick={() => update((s) => reorder(s, slideIndex, selected.id, "back"))}>最背面</button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(selected.type === "text" || selected.type === "list") && (
                <button type="button" className={btn} onClick={() => setEditingId(selected.id)}>文字を直す</button>
              )}
              <button type="button" className={btn} onClick={duplicateSelected}>複製</button>
              <button type="button" className={`${btn} border-red-600 text-red-600`} onClick={() => setRemoving(true)}>削除</button>
            </div>
          </div>
        )}
      </div>

      {removingSlide && (
        <ConfirmDialog
          message="このスライドを削除しますか？（「元に戻す」で戻せます）"
          onConfirm={() => {
            setRemovingSlide(false);
            removeSlide();
          }}
          onCancel={() => setRemovingSlide(false)}
        />
      )}
      {regenerating && (
        <ConfirmDialog
          message={`見出し「${headingText}」の話題で調べ直し、このスライドを作り直します。手で動かした位置や足した要素はこのスライドでは消えます。Web検索とAIの料金がかかり、1〜2分かかります。「元に戻す」で戻せます。`}
          confirmLabel="調べ直す"
          onConfirm={() => {
            setRegenerating(false);
            void regenerate();
          }}
          onCancel={() => setRegenerating(false)}
        />
      )}
      {removing && selected && (
        <ConfirmDialog
          message="この要素を削除しますか？（「元に戻す」で戻せます）"
          onConfirm={() => {
            setRemoving(false);
            removeSelected();
          }}
          onCancel={() => setRemoving(false)}
        />
      )}
    </div>
  );
}
