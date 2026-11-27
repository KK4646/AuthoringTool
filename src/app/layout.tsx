import type { Metadata, Viewport } from "next";
import { Zen_Maru_Gothic, Quicksand, Noto_Sans_JP } from "next/font/google";
import { BottomTabBar } from "@/components/BottomTabBar";
import { getAuthUser } from "@/lib/supabase/server";
import { DEFAULT_ACCENT_COLOR } from "@/lib/colors";
import "./globals.css";

const zenMaruGothic = Zen_Maru_Gothic({
  variable: "--font-zen-maru-gothic",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const quicksand = Quicksand({
  variable: "--font-quicksand",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// スライドのプレビュー用（pptx と同じフォント。config/layout.json の fontFace）
const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "スライドメーカー",
  description: "テーマと中項目からWeb検索して、背景画像に合わせたpptxを作る",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getAuthUser();

  return (
    <html
      lang="ja"
      className={`${zenMaruGothic.variable} ${quicksand.variable} ${notoSansJp.variable} h-full antialiased`}
      // テーマカラーはブルーで固定（設定画面では選ばない。../CLAUDE.md の「既知の差異」）
      style={{ "--accent": DEFAULT_ACCENT_COLOR } as React.CSSProperties}
    >
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        <div
          className={
            user
              ? "flex flex-1 flex-col md:w-full md:flex-row md:items-start"
              : "flex flex-1 flex-col"
          }
        >
          {user && (
            <BottomTabBar
              footer={
                <form action="/auth/signout" method="post">
                  <button className="w-full px-8 py-4 text-left text-xl transition-colors duration-150 hover:bg-[var(--accent)]/25 hover:text-[var(--accent)] active:scale-[0.98]">
                    ログアウト
                  </button>
                </form>
              }
            />
          )}
          <div
            className={
              user
                ? "flex min-w-0 flex-1 flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-12 md:pr-20"
                : "flex flex-1 flex-col"
            }
          >
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
