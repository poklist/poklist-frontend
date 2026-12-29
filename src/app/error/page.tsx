'use client';

import { TileBackground } from '@/app/user/_components/TileBackground';
import Header from '@/components/Header';
import { LanguageProvider } from '@/components/Language';
import { ErrorPageReason } from '@/constants/routes';
import { Trans } from '@lingui/macro';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

// 文案依 `?reason=` 決定。這頁是靜態頁，page 的 searchParams prop 在 build 時就固定為空，
// 所以改在 client 讀 useSearchParams（需包 Suspense，預渲染時先顯示空白）
const ErrorMessage = () => {
  const reason = useSearchParams()?.get('reason');
  return reason === ErrorPageReason.DELETED_USER ? (
    <Trans>此個人檔案可能已不存在或連結有誤</Trans>
  ) : (
    <Trans>哎呀！網頁又在耍脾氣啦！</Trans>
  );
};

export default function ErrorPage() {
  return (
    <LanguageProvider>
      <TileBackground />
      <div className="relative z-10 flex min-h-[var(--frame-height,100vh)] flex-col">
        {/* Header */}
        <Header bgColor="transparent" />

        {/* 內容 */}
        <div className="flex flex-1 flex-col items-center justify-start pt-28">
          <div className="flex flex-col items-center gap-6">
            <Image
              src="/images/mascot/mascot-error.svg"
              alt="Error Mascot"
              width={101}
              height={125}
              priority
            />
            <h2 className="text-center text-h2 font-bold text-black-text-01">
              <Suspense fallback={null}>
                <ErrorMessage />
              </Suspense>
            </h2>
          </div>
        </div>
      </div>
    </LanguageProvider>
  );
}
