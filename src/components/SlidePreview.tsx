"use client";

import { breaksOf, splitRunsAt } from "@/lib/slides/wrap";
import { hasNesting, isSub, lineText, paragraphGap, subFontSize } from "@/lib/slides/nesting";
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { DiagramBox } from "@/components/DiagramBox";
import { codeLines, CODE_COLORS } from "@/lib/slides/codeHighlight";
import type { TextBox } from "@/lib/slides/layout";
import type { Frame, RenderedSlide, SlideItem } from "@/lib/slides/render";
import { createClient } from "@/lib/supabase/client";
import { IMAGE_BUCKET } from "@/lib/slides/images";

// スライドの大きさ（インチ）。config/layout.json の座標はこの比率で % に直す
const SLIDE_W = 13.333;
const SLIDE_H = 7.5;

// pt の文字サイズを、スライドの幅に対する割合（cqw）にする。1pt = 1/72 インチ
const fontSize = (pt: number) => `${((pt / 72 / SLIDE_W) * 100).toFixed(3)}cqw`;

const VALIGN: Record<TextBox["valign"], CSSProperties["justifyContent"]> = {
  top: "flex-start",
  middle: "center",
  bottom: "flex-end",
};

export function boxStyle(box: TextBox): CSSProperties {
  return {
    position: "absolute",
    left: `${(box.x / SLIDE_W) * 100}%`,
    top: `${(box.y / SLIDE_H) * 100}%`,
    width: `${(box.w / SLIDE_W) * 100}%`,
    height: `${(box.h / SLIDE_H) * 100}%`,
    fontSize: fontSize(box.fontSize),
    color: `#${box.color}`,
    fontWeight: box.bold ? 700 : 400,
    ...(box.italic ? { fontStyle: "italic" } : {}),
    textAlign: box.align,
    display: "flex",
    flexDirection: "column",
    justifyContent: VALIGN[box.valign],
    lineHeight: 1.25,
    // pptx の既定の内側の余白（0.1インチ・0.05インチ）に合わせる
    padding: box.inset
      ? `${(box.inset / SLIDE_H) * 100}cqh ${(box.inset / SLIDE_W) * 100}cqw`
      : `${(0.05 / SLIDE_H) * 100}cqh ${(0.1 / SLIDE_W) * 100}cqw`,
    overflow: "hidden",
    ...(box.fill ? { backgroundColor: `#${box.fill}` } : {}),
    ...(box.fontFace ? { fontFamily: `"${box.fontFace}", ui-monospace, monospace`, whiteSpace: "pre" } : {}),
  };
}

// [[色|語]] の印を色に変えて出す。編集中は span に data-color を持たせ、保存時に読み戻す
export function Runs({ text, breaks = [] }: { text: string; breaks?: number[] }) {
  return (
    <>
      {splitRunsAt(text, breaks).map((run, i) => {
        const key = run.color ? run.key : undefined;
        return (
          <Fragment key={i}>
            {run.br && <br />}
            {key ? (
              <span data-color={key} style={{ color: `#${run.color}` }}>
                {run.text}
              </span>
            ) : (
              <span>{run.text}</span>
            )}
          </Fragment>
        );
      })}
    </>
  );
}

/**
 * スライド1枚のプレビュー。背景画像の上に、config/layout.json の位置に文字を置く。
 * 文字の大きさは幅に比例させるので、どの幅で出しても見た目は同じ。
 * editing のときは文字枠が contentEditable になり、rootRef から中身を読み戻せる（editDom.ts）。
 * pptx の「あふれたら縮小」は再現しないので、あふれた分は切れて見える。
 * 切れている枠があるときは、スライドの角に印を出す。
 */
export function SlidePreview({
  slide,
  editing = false,
  rootRef,
}: {
  slide: RenderedSlide;
  editing?: boolean;
  rootRef?: RefObject<HTMLDivElement | null>;
}) {
  const root = useRef<HTMLDivElement | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  // 親が読み戻しに使う rootRef にも同じ要素を渡す
  const setRoot = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      if (rootRef) rootRef.current = el;
    },
    [rootRef],
  );

  // 文字枠の中身が枠の高さを超えていたら印を出す。幅が変わると折り返しも変わるので、大きさの変化でも測り直す
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      const over = Array.from(el.querySelectorAll<HTMLElement>("[data-box]")).some((box) => {
        if (box.scrollHeight > box.clientHeight + 1) return true;
        // 中身が枠の中央・下寄せのとき、上にはみ出した分は scrollHeight に入らないので中身の高さでも見る
        const inner = box.firstElementChild;
        return !!inner && inner.getBoundingClientRect().height > box.getBoundingClientRect().height + 1;
      });
      setOverflowing(over);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [slide, editing]);

  return (
    <div
      ref={setRoot}
      className="relative w-full select-text overflow-hidden rounded-md shadow-[var(--shadow-card)] [container-type:size]"
      style={{
        aspectRatio: "16 / 9",
        backgroundColor: `#${slide.backgroundColor}`,
        backgroundImage: `url(/${slide.background})`,
        backgroundSize: "cover",
        fontFamily: "var(--font-noto-sans-jp), sans-serif",
      }}
    >
      {slide.items.map((item) => (
        <Box key={item.key} item={item} editing={editing} />
      ))}
      {overflowing && (
        <span className="absolute right-[1.5cqw] top-[1.5cqh] rounded-full bg-red-600 px-[1.2cqw] py-[0.4cqh] text-[1.6cqw] text-white shadow">
          文字が枠からあふれています
        </span>
      )}
    </div>
  );
}

// 位置・大きさをスライドに対する % にする
function frameStyle(box: Frame): CSSProperties {
  return {
    position: "absolute",
    left: `${(box.x / SLIDE_W) * 100}%`,
    top: `${(box.y / SLIDE_H) * 100}%`,
    width: `${(box.w / SLIDE_W) * 100}%`,
    height: `${(box.h / SLIDE_H) * 100}%`,
  };
}

// pt の太さを、スライドの幅に対する割合（cqw）の数値にする
const cqw = (pt: number) => (pt / 72 / SLIDE_W) * 100;

// 図形。四角・丸は塗りと枠線、線・矢印は長い方向の中央を通る線（矢印は終わりに三角）
function ShapeBox({ item }: { item: Extract<SlideItem, { kind: "shape" }> }) {
  const { box, shape, fill, line, lineWidth = 2 } = item;
  if (shape === "rect" || shape === "ellipse") {
    return (
      <div
        style={{
          ...frameStyle(box),
          borderRadius: shape === "ellipse" ? "50%" : 0,
          ...(fill ? { backgroundColor: `#${fill}` } : {}),
          ...(line ? { border: `${cqw(lineWidth)}cqw solid #${line}` } : {}),
          boxSizing: "border-box",
        }}
      />
    );
  }
  const color = `#${line ?? "FFFFFF"}`;
  const t = `${cqw(lineWidth)}cqw`;
  const head = `${cqw(lineWidth) * 4}cqw`;
  const horizontal = box.w >= box.h;
  const arrow = shape === "arrow";
  return (
    <div style={frameStyle(box)}>
      <div
        style={{
          position: "absolute",
          backgroundColor: color,
          ...(horizontal
            ? { left: 0, right: arrow ? head : 0, top: "50%", height: t, transform: "translateY(-50%)" }
            : { top: 0, bottom: arrow ? head : 0, left: "50%", width: t, transform: "translateX(-50%)" }),
        }}
      />
      {arrow && (
        <div
          style={{
            position: "absolute",
            backgroundColor: color,
            width: head,
            height: head,
            clipPath: horizontal ? "polygon(0 0, 100% 50%, 0 100%)" : "polygon(0 0, 100% 0, 50% 100%)",
            ...(horizontal
              ? { right: 0, top: "50%", transform: "translateY(-50%)" }
              : { bottom: 0, left: "50%", transform: "translateX(-50%)" }),
          }}
        />
      )}
    </div>
  );
}

// 画像。非公開のバケットにあるので、読めるリンク（1時間有効）を作ってから出す
function ImageBox({ item }: { item: Extract<SlideItem, { kind: "image" }> }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    createClient()
      .storage.from(IMAGE_BUCKET)
      .createSignedUrl(item.path, 3600)
      .then(({ data }) => !cancelled && setUrl(data?.signedUrl ?? ""));
    return () => {
      cancelled = true;
    };
  }, [item.path]);
  return (
    <div style={frameStyle(item.box)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={item.alt ?? ""} draggable={false} className="h-full w-full object-fill" />}
    </div>
  );
}

export function Box({ item, editing }: { item: SlideItem; editing: boolean }) {
  if (item.kind === "shape") return <ShapeBox item={item} />;
  if (item.kind === "image") return <ImageBox item={item} />;
  // 箇条書き＋コード＋図解の黒い下地。中身は無い（編集もしない）
  if (item.kind === "text" && item.key === "panel") return <div style={boxStyle(item.box)} />;
  const editable = editing
    ? {
        contentEditable: true,
        suppressContentEditableWarning: true,
        "data-key": item.key,
        className: "outline-dashed outline-1 outline-white/60 focus:outline-white",
      }
    : {};
  // 図解の図。編集中は記法を文字のまま直せるようにする
  if (item.kind === "text" && item.key === "diagram" && !editing) {
    return <DiagramBox code={item.text} box={item.box} style={boxStyle(item.box)} />;
  }
  // コード。行番号を付けてエディタ風に色分けする。編集中は文字のまま直せるようにする
  if (item.kind === "text" && item.key === "code" && !editing) {
    return (
      <div data-box style={boxStyle(item.box)}>
        {codeLines(item.text).map((line, i) => (
          <div key={i}>
            <span style={{ color: `#${CODE_COLORS.lineNumber}` }}>{line.number}  </span>
            {line.runs.map((run, j) => (
              <span key={j} style={{ color: `#${run.color}` }}>
                {run.text}
              </span>
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (item.kind === "text") {
    return (
      <div data-box style={boxStyle(item.box)}>
        <div {...editable} style={{ whiteSpace: "pre-wrap", minHeight: "1em" }}>
          <Runs text={item.text} breaks={editing ? [] : breaksOf(item.text, item.box.w - 0.3, item.box.fontSize)} />
        </div>
      </div>
    );
  }
  // 箇条書き。1項目を1つの div にし、点は疑似要素で描く（編集で読み戻すとき文字に混ざらないように）
  // 中身が空の枠は、書き込めるよう空の1行を置く。点は付けない（箇条書きがあるように見えて紛らわしいため）
  const placeholder = editing && item.lines.length === 0;
  const lines = placeholder ? [""] : item.lines;
  return (
    <div data-box style={boxStyle(item.box)}>
      <div {...editable} style={{ minHeight: "1em" }}>
        {lines.map((line, i) => {
          // 入れ子（見出し行＋説明行）は、見出し行を太字、説明行を一段下げて少し小さくする
          const nested = hasNesting(lines);
          const sub = isSub(line);
          return (
            <div
              key={i}
              data-level={sub ? 1 : 0}
              className={item.bullet && !placeholder ? "relative pl-[1.1em] before:absolute before:left-[0.2em] before:content-['•']" : ""}
              style={{
                marginBottom: fontSize(nested ? paragraphGap(lines, i) : item.bullet ? 8 : 4),
                whiteSpace: "pre-wrap",
                ...(sub ? { marginLeft: "1.3em", fontSize: fontSize(subFontSize(item.box.fontSize)) } : {}),
                ...(nested && !sub ? { fontWeight: 700 } : {}),
              }}
            >
              <Runs
                text={lineText(line)}
                breaks={editing || !item.bullet ? [] : breaksOf(lineText(line), item.box.w - 0.8 - (sub ? 0.4 : 0), sub ? subFontSize(item.box.fontSize) : item.box.fontSize)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
