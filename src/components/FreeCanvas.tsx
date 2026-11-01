"use client";

import { useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Box, SlidePreview } from "@/components/SlidePreview";
import { toRenderedSlides, type FreeSlide, type SlideElement } from "@/lib/slides/elements";
import { fitRect, GRID, HANDLES, resizeRect, snapRect, SLIDE_H, SLIDE_W, type Handle } from "@/lib/slides/freeOps";

type Rect = { x: number; y: number; w: number; h: number };
type Drag = { id: string; mode: "move" | Handle; startX: number; startY: number; r0: Rect; rect: Rect };

const rectOf = (el: SlideElement): Rect => ({ x: el.x, y: el.y, w: el.w, h: el.h });

// 位置・大きさをスライドに対する % にする（文字の大きさは cqw なので、どの幅で出しても見た目は同じ）
const percent = (r: Rect) => ({
  left: `${(r.x / SLIDE_W) * 100}%`,
  top: `${(r.y / SLIDE_H) * 100}%`,
  width: `${(r.w / SLIDE_W) * 100}%`,
  height: `${(r.h / SLIDE_H) * 100}%`,
});

// 大きさを変える角・辺の位置と、マウスの形
const HANDLE_POS: Record<Handle, { left: string; top: string; cursor: string }> = {
  nw: { left: "0%", top: "0%", cursor: "nwse-resize" },
  n: { left: "50%", top: "0%", cursor: "ns-resize" },
  ne: { left: "100%", top: "0%", cursor: "nesw-resize" },
  e: { left: "100%", top: "50%", cursor: "ew-resize" },
  se: { left: "100%", top: "100%", cursor: "nwse-resize" },
  s: { left: "50%", top: "100%", cursor: "ns-resize" },
  sw: { left: "0%", top: "100%", cursor: "nesw-resize" },
  w: { left: "0%", top: "50%", cursor: "ew-resize" },
};

/**
 * 自由編集のスライド1枚。下にプレビュー（SlidePreview）、その上に要素ごとの当たり判定の枠を重ねる。
 * 枠をドラッグで動かし、角・辺をドラッグで大きさを変える（離したときに onChangeRect で1回だけ確定する）。
 * ダブルクリックで文字を直す。直している要素と動かしている要素は、下のプレビューから外して上の層で描く
 * （図解は動かしている間は描き直さず、枠だけ動かす）。
 */
export function FreeCanvas({
  slide,
  selectedId,
  editingId,
  editRootRef,
  onSelect,
  onEditStart,
  onChangeRect,
}: {
  slide: FreeSlide;
  selectedId: string | null;
  editingId: string | null;
  editRootRef: RefObject<HTMLDivElement | null>;
  onSelect: (id: string | null) => void;
  onEditStart: (id: string) => void;
  onChangeRect: (id: string, rect: Rect) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const base = useMemo(
    () =>
      toRenderedSlides([
        { ...slide, elements: slide.elements.filter((el) => el.id !== editingId && el.id !== drag?.id) },
      ])[0],
    [slide, editingId, drag?.id],
  );

  // 動かしている・直している要素を、上の層で描くための項目
  const floating = slide.elements.filter((el) => el.id === editingId || el.id === drag?.id);
  const floatingItems = floating.flatMap((el) => {
    const draft = el.id === drag?.id ? { ...el, ...drag.rect } : el;
    return toRenderedSlides([{ ...slide, elements: [draft] }])[0].items;
  });

  function begin(e: PointerEvent, el: SlideElement, mode: Drag["mode"]) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(el.id);
    setDrag({ id: el.id, mode, startX: e.clientX, startY: e.clientY, r0: rectOf(el), rect: rectOf(el) });
  }

  function move(e: PointerEvent) {
    if (!drag || !wrap.current) return;
    const scale = wrap.current.getBoundingClientRect().width / SLIDE_W; // 1インチあたりの画面上の大きさ
    const dx = (e.clientX - drag.startX) / scale;
    const dy = (e.clientY - drag.startY) / scale;
    // 動かすときは大きさを変えず、位置だけ刻みに合わせる（元の大きさが刻みの倍数でなくても変わらないように）
    const next =
      drag.mode === "move"
        ? fitRect({
            x: Math.round((drag.r0.x + dx) / GRID) * GRID,
            y: Math.round((drag.r0.y + dy) / GRID) * GRID,
            w: drag.r0.w,
            h: drag.r0.h,
          })
        : snapRect(resizeRect(drag.r0, drag.mode, dx, dy));
    setDrag({ ...drag, rect: next });
  }

  function end() {
    if (!drag) return;
    const { id, r0, rect } = drag;
    setDrag(null);
    if (rect.x !== r0.x || rect.y !== r0.y || rect.w !== r0.w || rect.h !== r0.h) onChangeRect(id, rect);
  }

  return (
    <div
      ref={wrap}
      className="relative w-full touch-none select-none [container-type:size]"
      style={{ aspectRatio: "16 / 9" }}
      onPointerDown={() => onSelect(null)}
    >
      <SlidePreview slide={base} />

      {/* 動かしている・直している要素 */}
      <div ref={editRootRef} className={`absolute inset-0 overflow-hidden ${editingId ? "" : "pointer-events-none"}`}>
        {floatingItems.map((item) => (
          <Box
            key={item.key}
            item={item.key === "diagram" && !editingId ? { ...item, kind: "text", text: "図" } : item}
            editing={floating.some((el) => el.id === editingId)}
          />
        ))}
      </div>

      {/* 当たり判定の枠 */}
      {slide.elements.map((el) => {
        if (el.id === editingId) return null;
        const rect = el.id === drag?.id ? drag.rect : rectOf(el);
        const selected = el.id === selectedId;
        return (
          <div
            key={el.id}
            className={`absolute cursor-move ${selected ? "outline outline-2 outline-[var(--accent)]" : "hover:outline hover:outline-1 hover:outline-white/50"}`}
            style={percent(rect)}
            onPointerDown={(e) => begin(e, el, "move")}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onDoubleClick={() => (el.type === "text" || el.type === "list") && onEditStart(el.id)}
          >
            {selected &&
              HANDLES.map((h) => (
                <span
                  key={h}
                  className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--accent)] bg-white"
                  style={{ left: HANDLE_POS[h].left, top: HANDLE_POS[h].top, cursor: HANDLE_POS[h].cursor }}
                  onPointerDown={(e) => begin(e, el, h)}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerCancel={end}
                />
              ))}
          </div>
        );
      })}
    </div>
  );
}
