import { DiagramRenderTarget } from "@/components/DiagramRenderTarget";

// サーバーのブラウザ（puppeteer）が開いて図を描き、画像にするためのページ（B案の試作）。
// 図のデータは URL の # の後ろで受け取るので、サーバーには届かず、何も保存しない
export default function RenderDiagramPage() {
  return <DiagramRenderTarget />;
}
