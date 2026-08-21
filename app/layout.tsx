import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "DOM Filter",
  description: "DOM 정보를 활용한 LLM 생성 테스트 케이스 품질 향상 연구 도구",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="font-sans min-h-screen bg-base-bg text-base-text">
        <header className="border-b border-base-border bg-base-panel/60 backdrop-blur sticky top-0 z-10">
          <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
            <Link href="/" className="font-mono text-lg font-semibold tracking-tight">
              <span className="text-accent-teal">DOM</span>
              <span className="text-base-text">Filter</span>
            </Link>
            <nav className="flex gap-6 font-mono text-sm text-base-muted">
              <Link href="/" className="hover:text-base-text transition-colors">
                새 실행
              </Link>
              <Link href="/runs" className="hover:text-base-text transition-colors">
                실행 기록
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
